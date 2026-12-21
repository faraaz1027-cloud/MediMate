// Sends saved messages, one at a time. Used for task messages (C1) and for
// reminders (C2).
//
// The important rule: never send a message twice. Each message is claimed before
// it is sent. If the program crashes after that, nobody can know whether the
// message arrived, so its status becomes "unknown" and it is not sent again.
const CLAIM_MS = 60000;
const MONGO_OLDEST_FIRST = { runAtUTC: 1, _id: 1 };

const knownErrors = [
  "RATE_LIMITED",
  "RECIPIENT_BLOCKED",
  "PROVIDER_REJECTED",
  "NOT_CONFIGURED",
  "OUTCOME_UNKNOWN",
  "RESPONSE_INVALID",
];

// `jobModel`      the messages, such as "NotificationJob"
// `attemptModel`  each try to send one, such as "NotificationAttempt"
// `checkJob`      looks at the last moment whether the message is still right.
//                 Returns { link } with the Telegram account, or { error }.
// `send`          sends it to a chat, and returns { messageId }
// `settle`        may end a message without sending it: { status, errorCode }
export function createMessageSender(options) {
  const { db, now, jobModel, attemptModel, checkJob, send } = options;
  const { settle = () => null } = options;

  // Sends the next message that is due. Returns false when there is nothing.
  async function deliverOne() {
    const isRecovered = await closeInterrupted();

    const [next] = await db.findMany(
      jobModel,
      { status: "pending", runAtUTC: { $lte: now() } },
      1,
      undefined,
      MONGO_OLDEST_FIRST,
    );
    if (!next) return isRecovered;

    const ending = settle(next);
    if (ending) {
      const settled = await db.update(
        jobModel,
        { _id: next._id, revision: next.revision, status: "pending" },
        { ...ending, leaseUntil: null },
      );
      return Boolean(settled) || isRecovered;
    }

    const claim = await claimJob(next);
    // Another program was first.
    if (!claim) return isRecovered;
    const result = await trySending(claim);
    await saveResult(claim, result);
    return true;
  }

  // Finds one message that a crashed program left behind.
  async function closeInterrupted() {
    const [interrupted] = await db.findMany(
      jobModel,
      { status: "processing", leaseUntil: { $lte: now() } },
      1,
      undefined,
      { leaseUntil: 1, _id: 1 },
    );
    if (!interrupted) return false;

    const unknown = { status: "unknown", errorCode: "WORKER_INTERRUPTED" };
    return db.transaction(async (dbSession) => {
      const job = await db.update(
        jobModel,
        {
          _id: interrupted._id,
          revision: interrupted.revision,
          status: "processing",
        },
        { ...unknown, leaseUntil: null },
        dbSession,
      );
      if (!job) return false;
      await db.update(
        attemptModel,
        { jobId: job._id, attemptNumber: job.attemptCount },
        unknown,
        dbSession,
      );
      return true;
    });
  }

  // From now on this program owns the message, for one minute.
  async function claimJob(next) {
    return db.transaction(async (dbSession) => {
      const job = await db.update(
        jobModel,
        { _id: next._id, revision: next.revision, status: "pending" },
        {
          status: "processing",
          leaseUntil: new Date(now().getTime() + CLAIM_MS),
          attemptCount: next.attemptCount + 1,
        },
        dbSession,
      );
      if (!job) return null;
      const attempt = await db.insert(
        attemptModel,
        {
          patientId: job.patientId,
          jobId: job._id,
          attemptNumber: job.attemptCount,
          attemptedAt: now(),
          status: "attempted",
        },
        dbSession,
      );
      return { job, attempt };
    });
  }

  async function trySending({ job, attempt }) {
    const { link, error, status = "suppressed" } = await checkJob(job);
    if (error) return { status, errorCode: error };

    // Shows later whether Telegram was really asked.
    const asked = { providerCallAt: now() };
    await db.update(attemptModel, { _id: attempt._id }, asked);
    try {
      const { messageId } = await send(link.chatId);
      return { status: "sent", errorCode: null, messageId };
    } catch (problem) {
      const errorCode = knownErrors.includes(problem.code)
        ? problem.code
        : "OUTCOME_UNKNOWN";
      const isUncertain = problem.uncertain || errorCode === "OUTCOME_UNKNOWN";
      return { status: isUncertain ? "unknown" : "failed", errorCode };
    }
  }

  async function saveResult(
    { job, attempt },
    { status, errorCode, messageId },
  ) {
    await db.transaction(async (dbSession) => {
      const saved = await db.update(
        jobModel,
        { _id: job._id, revision: job.revision, status: "processing" },
        { status, errorCode, leaseUntil: null },
        dbSession,
      );
      if (!saved) return;
      await db.update(
        attemptModel,
        { _id: attempt._id },
        {
          // Telegram took the message. That does not prove that anyone read it.
          status: status === "sent" ? "accepted_by_channel" : status,
          errorCode,
          ...(messageId && { externalMessageId: messageId }),
        },
        dbSession,
      );
    });
  }

  return deliverOne;
}
