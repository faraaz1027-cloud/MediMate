// C2: reminds the owner on Telegram when a dose is due. Owner: Sahir.
// A worker calls queueDue to save the reminders that are due, and deliverOne to
// send them.
import { createMessageSender } from "../../core/message-queue.js";
import { getWorkerState } from "../../core/worker-state.js";
import { REMINDER_WINDOW_MS } from "./rules.js";

const PATIENTS_PER_ROUND = 100;
const DOSES_PER_PATIENT = 50;
const MONGO_DUPLICATE = 11000;

export function createDoseWorker({ db, telegram, now = () => new Date() }) {
  // --- Find what is due ------------------------------------------------------

  // Saves one reminder for every dose that is due. Returns how many.
  async function queueDue() {
    const state = await getWorkerState(db, "dose-reminders", {
      cursor: null,
      lastActiveAt: now(),
    });
    // Every round does a part of the patients, so that all get their turn.
    const settings = await db.findMany(
      "DoseReminderSettings",
      { enabled: true, ...(state.cursor && { _id: { $gt: state.cursor } }) },
      PATIENTS_PER_ROUND,
      undefined,
      { _id: 1 },
    );

    let queued = 0;
    for (const setting of settings) {
      for (const dose of await findDueDoses(setting.patientId)) {
        if (await queueReminder(setting, dose)) queued += 1;
      }
    }

    const isRoundFull = settings.length === PATIENTS_PER_ROUND;
    await db.update(
      "WorkerState",
      { _id: state._id, revision: state.revision },
      {
        lastActiveAt: now(),
        cursor: isRoundFull ? settings.at(-1)._id : null,
      },
    );
    return queued;
  }

  async function findDueDoses(patientId) {
    // Each recorded change of a dose raises its actionRevision. A reminder is
    // needed once for each of those numbers.
    const hasNoReminderYet = {
      $expr: {
        $ne: [{ $ifNull: ["$reminderQueuedRevision", -1] }, "$actionRevision"],
      },
    };
    return db.findMany(
      "DoseOccurrence",
      {
        patientId,
        state: "pending",
        reminderDueAtUTC: { $lte: now() },
        ...hasNoReminderYet,
      },
      DOSES_PER_PATIENT,
      undefined,
      { reminderDueAtUTC: 1, _id: 1 },
    );
  }

  async function queueReminder(setting, dose) {
    try {
      return await db.transaction((dbSession) =>
        saveReminder(setting, dose, dbSession),
      );
    } catch (error) {
      // Another worker saved the same reminder first.
      if (error.code === MONGO_DUPLICATE) return false;
      throw error;
    }
  }

  // Reads everything again inside the transaction, because it may have changed.
  async function saveReminder(setting, dueDose, dbSession) {
    const settings = await db.findOne(
      "DoseReminderSettings",
      { _id: setting._id, enabled: true },
      dbSession,
    );
    const dose = await db.findOne(
      "DoseOccurrence",
      {
        _id: dueDose._id,
        state: "pending",
        reminderDueAtUTC: { $lte: now() },
      },
      dbSession,
    );
    if (!settings || !dose) return false;
    if (dose.reminderQueuedRevision === dose.actionRevision) return false;

    const patient = await db.findOne(
      "Patient",
      { _id: dose.patientId, status: "active" },
      dbSession,
    );
    // The owner agreed to reminders. A new owner must agree again.
    const isSameOwner =
      patient && String(patient.ownerUserId) === String(settings.ownerUserId);
    if (!isSameOwner) return false;

    const link = await db.findOne(
      "ChannelLink",
      { userId: patient.ownerUserId, revokedAt: null },
      dbSession,
    );
    const expiresAtUTC = new Date(
      dose.reminderDueAtUTC.getTime() + REMINDER_WINDOW_MS,
    );
    await db.insert(
      "DoseReminderJob",
      {
        patientId: dose.patientId,
        occurrenceId: dose._id,
        recipientId: patient.ownerUserId,
        actionRevision: dose.actionRevision,
        settingsRevision: settings.revision,
        channelLinkId: link?._id,
        channelRevision: link?.revision,
        status: "pending",
        errorCode: null,
        ...getEnding({ expiresAtUTC }),
        attemptCount: 0,
        runAtUTC: dose.reminderDueAtUTC,
        expiresAtUTC,
      },
      dbSession,
    );
    const marked = await db.update(
      "DoseOccurrence",
      {
        _id: dose._id,
        revision: dose.revision,
        state: "pending",
        actionRevision: dose.actionRevision,
      },
      { reminderQueuedRevision: dose.actionRevision },
      dbSession,
    );
    // Undoes the whole transaction. The next round tries again.
    if (!marked) throw new Error("The dose changed while it was queued.");
    return true;
  }

  // A reminder that cannot be sent ends at once. Returns null when it can.
  function getEnding({ expiresAtUTC }) {
    if (expiresAtUTC <= now()) {
      return { status: "expired", errorCode: "WINDOW_EXPIRED" };
    }
    if (!telegram.enabled) {
      return { status: "disabled", errorCode: "NOT_CONFIGURED" };
    }
    return null;
  }

  // --- Send ------------------------------------------------------------------

  // Looks again just before sending, because a lot can change in an hour.
  async function checkJob(job) {
    const { patientId } = job;
    if (job.expiresAtUTC <= now()) {
      return { status: "expired", error: "WINDOW_EXPIRED" };
    }

    const dose = await db.findOne("DoseOccurrence", {
      _id: job.occurrenceId,
      patientId,
    });
    const isSameDose =
      dose?.state === "pending" &&
      dose.actionRevision === job.actionRevision &&
      dose.reminderDueAtUTC.getTime() === job.runAtUTC.getTime();
    if (!isSameDose) return { error: "DOSE_CHANGED" };

    const patient = await db.findOne("Patient", {
      _id: patientId,
      ownerUserId: job.recipientId,
      status: "active",
    });
    const medicine = await db.findOne("CabinetItem", {
      _id: dose.cabinetItemId,
      patientId,
      status: "active",
    });
    // A schedule that pauses only after this dose still counts.
    const afterThisDose = new Date(Math.max(now(), dose.dueAtUTC));
    const schedule = await db.findOne("Schedule", {
      _id: dose.scheduleId,
      patientId,
      $or: [
        { status: "active" },
        { status: "paused", pauseEffectiveFromUTC: { $gt: afterThisDose } },
      ],
    });
    if (!patient || !medicine || !schedule) return { error: "RECORD_INACTIVE" };

    const settings = await db.findOne("DoseReminderSettings", {
      patientId,
      ownerUserId: job.recipientId,
      enabled: true,
    });
    if (settings?.revision !== job.settingsRevision) {
      return { error: "CONSENT_CHANGED" };
    }
    const link = await db.findOne("ChannelLink", {
      _id: job.channelLinkId || null,
      userId: job.recipientId,
      revokedAt: null,
    });
    const isSameLink = link && link.revision === job.channelRevision;
    return isSameLink ? { link } : { error: "NOT_LINKED" };
  }

  const deliverOne = createMessageSender({
    db,
    now,
    jobModel: "DoseReminderJob",
    attemptModel: "DoseReminderAttempt",
    checkJob,
    send: telegram.sendDoseNotice,
    settle: getEnding,
  });

  return { queueDue, deliverOne };
}
