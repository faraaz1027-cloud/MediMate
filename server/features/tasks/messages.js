// C1: Telegram messages about tasks. Owner: Sahir.
// A route saves a message together with the task. A worker sends it later, so a
// slow Telegram never makes anyone wait.
import { createMessageSender } from "../../core/message-queue.js";
import { getWorkerState } from "../../core/worker-state.js";
import { isMissedDoseOpen } from "../missed-doses/who-may-check.js";
import { isActive } from "./rules.js";
import { handleTelegramUpdate } from "./telegram-links.js";

// Tasks are for the owner, and for caregivers who may see and change tasks.
export async function mayReceiveTasks(db, patientId, userId, dbSession) {
  const patient = await db.findOne(
    "Patient",
    { _id: patientId, status: "active" },
    dbSession,
  );
  if (!patient) return false;
  if (String(patient.ownerUserId) === String(userId)) return true;
  const grant = await db.findOne(
    "AccessGrant",
    { patientId, userId, revokedAt: null },
    dbSession,
  );
  const rights = grant?.permissions || [];
  return rights.includes("task.read") && rights.includes("task.write");
}

// Saves a message for the person who got the task.
export async function queueTaskMessage(
  db,
  task,
  event,
  telegram,
  dbSession,
  now,
) {
  const link = await db.findOne(
    "ChannelLink",
    { userId: task.assigneeUserId, revokedAt: null },
    dbSession,
  );
  await db.insert(
    "NotificationJob",
    {
      patientId: task.patientId,
      taskId: task._id,
      eventId: event._id,
      recipientId: task.assigneeUserId,
      generation: task.assignmentGeneration || 0,
      channelLinkId: link?._id,
      channelRevision: link?.revision,
      status: telegram.enabled ? "pending" : "disabled",
      errorCode: telegram.enabled ? null : "NOT_CONFIGURED",
      attemptCount: 0,
      runAtUTC: now(),
    },
    dbSession,
  );
}

export function createTaskWorker({ db, telegram, now = () => new Date() }) {
  // Looks again just before sending. The task may have changed, or the person
  // may have lost access or disconnected Telegram.
  async function checkJob(job) {
    const task = await db.findOne("Task", {
      _id: job.taskId,
      patientId: job.patientId,
    });
    const isSameRound =
      task &&
      isActive(task) &&
      String(task.assigneeUserId) === String(job.recipientId) &&
      (task.assignmentGeneration || 0) === job.generation;
    if (!isSameRound) return { error: "TASK_CHANGED" };
    if (task.acknowledgedAt) return { error: "ALREADY_ACKNOWLEDGED" };
    if (!(await isMissedDoseOpen(db, task))) {
      return { error: "FOLLOWUP_INACTIVE" };
    }
    if (!(await mayReceiveTasks(db, job.patientId, job.recipientId))) {
      return { error: "ACCESS_REVOKED" };
    }
    const link = await db.findOne("ChannelLink", {
      _id: job.channelLinkId || null,
      userId: job.recipientId,
      revokedAt: null,
    });
    const isSameLink = link && link.revision === job.channelRevision;
    return isSameLink ? { link } : { error: "NOT_LINKED" };
  }

  const sendNext = createMessageSender({
    db,
    now,
    jobModel: "NotificationJob",
    attemptModel: "NotificationAttempt",
    checkJob,
    send: telegram.sendTaskNotice,
  });

  // Asks Telegram who wrote to the bot, so that people can connect an account.
  async function pollOnce() {
    if (!telegram.enabled) return 0;
    const state = await getWorkerState(db, "telegram", { offset: 0 });
    const updates = await telegram.updates(state.offset);
    let offset = state.offset;
    for (const update of updates) {
      const number = update?.update_id;
      if (!Number.isSafeInteger(number) || number < 0) continue;
      await handleTelegramUpdate(db, update, now);
      offset = Math.max(offset, number + 1);
    }
    await db.update(
      "WorkerState",
      { _id: state._id, revision: state.revision },
      { offset, lastActiveAt: now() },
    );
    return updates.length;
  }

  return {
    pollOnce,
    // Without Telegram, messages wait until it is set up.
    deliverOne: async () => (telegram.enabled ? sendNext() : false),
  };
}
