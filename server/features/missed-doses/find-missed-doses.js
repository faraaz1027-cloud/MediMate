// C3: finds doses that nobody recorded in time, and asks the caregiver to check.
// Owner: Sahir. A worker calls queueDue again and again.
import { getWorkerState } from "../../core/worker-state.js";
import { createTaskWorker, queueTaskMessage } from "../tasks/messages.js";
import { OPEN_STATUSES } from "./rules.js";
import { mayCheckMissedDoses } from "./who-may-check.js";

const ROWS_PER_ROUND = 50;
const MINUTE_IN_MS = 60000;
const MONGO_DUPLICATE = 11000;

// Ends a check, together with its task and the messages that still wait.
export async function closeMissedDose(
  db,
  missedDose,
  result,
  dbSession,
  closedAt,
) {
  const { patientId, taskId } = missedDose;
  const closed = await db.update(
    "DoseFollowup",
    { _id: missedDose._id, revision: missedDose.revision },
    { ...result, status: "resolved", resolvedAt: closedAt },
    dbSession,
  );
  if (!closed) throw new Error("The missed dose changed in the meantime.");

  const task = await db.findOne("Task", { _id: taskId, patientId }, dbSession);
  if (task) {
    await db.update(
      "Task",
      { _id: task._id, revision: task.revision },
      { status: "completed" },
      dbSession,
    );
    await db.insert(
      "TaskEvent",
      {
        patientId,
        taskId: task._id,
        eventType: "followup_resolved",
        occurredAt: closedAt,
        fromStatus: task.status,
        toStatus: "completed",
        text: result.outcome,
      },
      dbSession,
    );
  }
  await db.updateMany(
    "NotificationJob",
    { taskId, status: "pending" },
    { status: "suppressed", errorCode: "FOLLOWUP_RESOLVED" },
    dbSession,
  );
  return closed;
}

export function createMissedDoseWorker({
  db,
  telegram,
  now = () => new Date(),
}) {
  // Returns how many missed doses were closed or found.
  async function queueDue() {
    const closed = await closeRecordedDoses();
    const found = await findNewMissedDoses();
    return closed + found;
  }

  // Loads the next part of a long list, and starts again after the last part.
  // Every record gets its turn this way, also when there are very many.
  async function findNextRows(workerName, model, filter) {
    const state = await getWorkerState(db, workerName, { cursor: null });
    const rows = await db.findMany(
      model,
      { ...filter, ...(state.cursor && { _id: { $gt: state.cursor } }) },
      ROWS_PER_ROUND,
      undefined,
      { _id: 1 },
    );
    const isRoundFull = rows.length === ROWS_PER_ROUND;
    await db.update(
      "WorkerState",
      { _id: state._id },
      { cursor: isRoundFull ? rows.at(-1)._id : null, lastActiveAt: now() },
    );
    return rows;
  }

  // --- 1. Close what is not missed any more ----------------------------------

  async function closeRecordedDoses() {
    const open = await findNextRows("followup-reconcile", "DoseFollowup", {
      status: { $in: OPEN_STATUSES },
    });
    let closed = 0;
    for (const { _id } of open) {
      const isClosed = await db.transaction((dbSession) =>
        closeIfRecorded(_id, dbSession),
      );
      if (isClosed) closed += 1;
    }
    return closed;
  }

  async function closeIfRecorded(missedDoseId, dbSession) {
    const missedDose = await db.findOne(
      "DoseFollowup",
      { _id: missedDoseId, status: { $ne: "resolved" } },
      dbSession,
    );
    if (!missedDose) return false;
    const dose = await db.findOne(
      "DoseOccurrence",
      { _id: missedDose.occurrenceId },
      dbSession,
    );
    if (dose?.state === "pending") return false;

    if (dose) {
      // Changes nothing, but stops another change of this dose at the same time.
      const sameDose = { _id: dose._id, revision: dose.revision };
      await db.update("DoseOccurrence", sameDose, {}, dbSession);
    }
    const outcome =
      dose?.state === "cancelled" ? "schedule_cancelled" : "dose_recorded";
    await closeMissedDose(db, missedDose, { outcome }, dbSession, now());
    return true;
  }

  // --- 2. Find new ones ------------------------------------------------------

  async function findNewMissedDoses() {
    const allSettings = await findNextRows(
      "followup-settings",
      "FollowupSettings",
      { enabled: true },
    );
    let found = 0;
    for (const settings of allSettings) {
      for (const dose of await findUnrecordedDoses(settings)) {
        if (await addMissedDose(settings, dose)) found += 1;
      }
    }
    return found;
  }

  async function findUnrecordedDoses({ patientId, delayMinutes }) {
    const latestDoseTime = now().getTime() - delayMinutes * MINUTE_IN_MS;
    return db.findMany(
      "DoseOccurrence",
      {
        patientId,
        state: "pending",
        followupId: null,
        dueAtUTC: { $lte: new Date(latestDoseTime) },
        // Someone who asked for a later reminder gets that time first.
        reminderDueAtUTC: { $lte: now() },
      },
      ROWS_PER_ROUND,
      undefined,
      { dueAtUTC: 1, _id: 1 },
    );
  }

  async function addMissedDose(settings, dose) {
    try {
      return await db.transaction((dbSession) =>
        saveMissedDose(settings, dose, dbSession),
      );
    } catch (error) {
      // Another worker found the same dose first. Each dose can have only one.
      if (error.code === MONGO_DUPLICATE) return false;
      throw error;
    }
  }

  // Reads everything again inside the transaction, because it may have changed.
  async function saveMissedDose(savedSettings, unrecorded, dbSession) {
    const settings = await db.findOne(
      "FollowupSettings",
      { _id: savedSettings._id, enabled: true },
      dbSession,
    );
    const patient = await db.findOne(
      "Patient",
      { _id: savedSettings.patientId, status: "active" },
      dbSession,
    );
    const isSameOwner =
      settings &&
      patient &&
      String(settings.ownerUserId) === String(patient.ownerUserId);
    if (!isSameOwner) return false;

    const { patientId, caregiverUserId } = settings;
    if (!(await mayCheckMissedDoses(db, patientId, caregiverUserId, dbSession)))
      return false;

    const dose = await db.findOne(
      "DoseOccurrence",
      { _id: unrecorded._id, state: "pending", followupId: null },
      dbSession,
    );
    if (!dose) return false;
    const waitUntil =
      dose.dueAtUTC.getTime() + settings.delayMinutes * MINUTE_IN_MS;
    if (waitUntil > now().getTime() || dose.reminderDueAtUTC > now()) {
      return false;
    }

    // If the owner turns this off right now, one of the two has to wait.
    await db.fence("FollowupSettings", { _id: settings._id }, dbSession);
    await saveWithTask(dose, caregiverUserId, patient.ownerUserId, dbSession);
    return true;
  }

  // Saves the missed dose, its task, and the message about it.
  async function saveWithTask(dose, caregiverUserId, ownerUserId, dbSession) {
    const { patientId } = dose;
    const missedDose = await db.insert(
      "DoseFollowup",
      {
        patientId,
        occurrenceId: dose._id,
        caregiverUserId,
        status: "overdue-unconfirmed",
        dueAtUTC: dose.dueAtUTC,
        overdueAt: now(),
      },
      dbSession,
    );
    const task = await db.insert(
      "Task",
      {
        patientId,
        createdByUserId: ownerUserId,
        assigneeUserId: caregiverUserId,
        // General on purpose. Someone who may see tasks but not doses must not
        // learn the medicine here. Others get its name from tasks/routes.js.
        title: "Follow up an unconfirmed dose",
        description:
          "No dose confirmation was recorded. Check with the patient; silence does not establish taken or skipped.",
        type: "general",
        status: "open",
        dueAtUTC: now(),
        assignmentGeneration: 0,
        followupId: missedDose._id,
      },
      dbSession,
    );
    const event = await db.insert(
      "TaskEvent",
      {
        patientId,
        taskId: task._id,
        eventType: "created",
        occurredAt: now(),
        toStatus: "open",
        text: "Overdue-unconfirmed follow-up created",
      },
      dbSession,
    );
    await db.update(
      "DoseFollowup",
      { _id: missedDose._id },
      { taskId: task._id },
      dbSession,
    );
    await db.update(
      "DoseOccurrence",
      { _id: dose._id, revision: dose.revision },
      { followupId: missedDose._id },
      dbSession,
    );
    await queueTaskMessage(db, task, event, telegram, dbSession, now);
  }

  // The message is an ordinary task message, so C1 sends it.
  const { deliverOne } = createTaskWorker({ db, telegram, now });
  return { queueDue, deliverOne };
}
