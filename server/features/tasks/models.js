// C1 Tasks: what is saved in the database. Owner: Sahir.
import { Id, Mixed, defineModel } from "../../core/define-model.js";

// Something to do for a patient. `followupId` marks an automatic task.
defineModel(
  "Task",
  "careTasks",
  {
    patientId: Id,
    createdByUserId: Id,
    assigneeUserId: Id,
    title: String,
    description: String,
    type: String,
    status: String,
    dueAtUTC: Date,
    assignmentGeneration: Number,
    acknowledgedAt: Date,
    acknowledgedByUserId: Id,
    refillListId: Id,
    pharmacyPreferenceId: Id,
    pharmacySnapshot: Mixed,
    followupId: Id,
  },
  [[{ patientId: 1, createdAt: -1, _id: -1 }, {}]],
);

// One line of the history of a task.
defineModel("TaskEvent", "taskEvents", {
  patientId: Id,
  taskId: Id,
  actorUserId: Id,
  eventType: String,
  text: String,
  occurredAt: Date,
  fromStatus: String,
  toStatus: String,
  snapshot: Mixed,
  noteId: Id,
  previousText: String,
});

// A handover note. A deleted note keeps its record.
defineModel(
  "TaskNote",
  "taskNotes",
  {
    patientId: Id,
    taskId: Id,
    authorUserId: Id,
    text: String,
    deletedAt: Date,
  },
  [[{ patientId: 1, taskId: 1, createdAt: -1, _id: -1 }, {}]],
);

// Who has seen a task, and when.
defineModel(
  "Acknowledgement",
  "acknowledgements",
  {
    patientId: Id,
    taskId: Id,
    generation: Number,
    userId: Id,
    acknowledgedAt: Date,
    mechanism: String,
  },
  [[{ taskId: 1, generation: 1, userId: 1 }, { unique: true }]],
);

// A Telegram message that must be sent once.
defineModel(
  "NotificationJob",
  "notificationJobs",
  {
    patientId: Id,
    taskId: Id,
    eventId: Id,
    recipientId: Id,
    generation: Number,
    channelLinkId: Id,
    channelRevision: Number,
    status: String,
    errorCode: String,
    attemptCount: Number,
    runAtUTC: Date,
    leaseUntil: Date,
  },
  [
    [{ eventId: 1, recipientId: 1 }, { unique: true }],
    [{ status: 1, runAtUTC: 1 }, {}],
    [{ patientId: 1, taskId: 1, createdAt: -1, _id: -1 }, {}],
  ],
);

// One try to send a message.
defineModel(
  "NotificationAttempt",
  "notificationAttempts",
  {
    patientId: Id,
    jobId: Id,
    attemptNumber: Number,
    attemptedAt: Date,
    providerCallAt: Date, // when Telegram was really asked
    status: String,
    externalMessageId: String,
    errorCode: String,
  },
  [[{ jobId: 1, attemptNumber: 1 }, { unique: true }]],
);

// A person's own Telegram account.
defineModel(
  "ChannelLink",
  "channelLinks",
  {
    userId: Id,
    telegramUserId: String,
    chatId: String,
    consentedAt: Date,
    revokedAt: Date,
  },
  [
    [{ userId: 1 }, { unique: true }],
    [
      { telegramUserId: 1 },
      { unique: true, partialFilterExpression: { revokedAt: null } },
    ],
  ],
);

// A code that proves that a Telegram account belongs to a person.
defineModel(
  "ChannelChallenge",
  "channelChallenges",
  {
    userId: Id,
    tokenHash: String,
    expiresAt: Date,
    status: String,
    telegramUserId: String,
    chatId: String,
  },
  [
    [{ tokenHash: 1 }, { unique: true }],
    [{ expiresAt: 1 }, { expireAfterSeconds: 0 }],
  ],
);

// Updates from Telegram that were already handled.
defineModel("TelegramReceipt", "telegramReceipts", { updateId: Number }, [
  [{ updateId: 1 }, { unique: true }],
  [{ createdAt: 1 }, { expireAfterSeconds: 604800 }],
]);
