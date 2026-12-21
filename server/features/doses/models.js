// C2 Doses: what is saved in the database. Owner: Sahir.
import { Decimal, Id, defineModel } from "../../core/define-model.js";

// One planned dose. A2 creates them, and C2 records what happened.
defineModel(
  "DoseOccurrence",
  "doseOccurrences",
  {
    followupId: Id,
    patientId: Id,
    scheduleId: Id,
    scheduleVersionId: Id,
    cabinetItemId: Id,
    dueAtUTC: Date,
    doseQuantitySnapshot: Decimal,
    doseUnitSnapshot: String,
    timezoneSnapshot: String,
    state: { type: String, enum: ["pending", "taken", "skipped", "cancelled"] },
    reminderDueAtUTC: Date,
    snoozeCount: Number,
    actionRevision: Number,
    stockSyncStatus: String,
    stockIssue: String,
    stockActionId: Id,
    stockDeductionId: Id,
    reminderQueuedRevision: Number,
    cancelledAt: Date,
    cancellationReason: String,
  },
  [
    [{ scheduleVersionId: 1, dueAtUTC: 1 }, { unique: true }],
    [{ patientId: 1, scheduleId: 1, dueAtUTC: 1, _id: 1 }, {}],
    [{ patientId: 1, dueAtUTC: 1, _id: 1 }, {}],
    [{ patientId: 1, state: 1, reminderDueAtUTC: 1 }, {}],
    [{ patientId: 1, cabinetItemId: 1, state: 1, dueAtUTC: 1, _id: 1 }, {}],
    [
      { patientId: 1, cabinetItemId: 1, state: 1, stockSyncStatus: 1, _id: -1 },
      {},
    ],
  ],
);

// Everything that was recorded for a dose. Never changed or deleted.
defineModel(
  "DoseAction",
  "doseActions",
  {
    patientId: Id,
    occurrenceId: Id,
    revisionNumber: Number,
    action: String,
    previousState: String,
    newState: String,
    actorUserId: Id,
    recordedAt: Date,
    effectiveAt: Date,
    reason: String,
    isCorrection: Boolean,
    clientRequestId: String,
    reminderDueAtUTC: Date,
    stockSyncStatus: String,
  },
  [
    [{ occurrenceId: 1, revisionNumber: 1 }, { unique: true }],
    [{ patientId: 1, clientRequestId: 1 }, { unique: true }],
    [{ patientId: 1, occurrenceId: 1, createdAt: -1, _id: -1 }, {}],
  ],
);

// Whether the owner wants reminders.
defineModel(
  "DoseReminderSettings",
  "doseReminderSettings",
  {
    patientId: Id,
    ownerUserId: Id,
    enabled: Boolean,
    consentedAt: Date,
  },
  [
    [{ patientId: 1 }, { unique: true }],
    [{ enabled: 1, _id: 1 }, {}],
  ],
);

// A reminder that must be sent once.
defineModel(
  "DoseReminderJob",
  "doseReminderJobs",
  {
    patientId: Id,
    occurrenceId: Id,
    recipientId: Id,
    actionRevision: Number,
    settingsRevision: Number,
    channelLinkId: Id,
    channelRevision: Number,
    status: String,
    errorCode: String,
    attemptCount: Number,
    runAtUTC: Date,
    expiresAtUTC: Date,
    leaseUntil: Date,
  },
  [
    [{ occurrenceId: 1, actionRevision: 1, recipientId: 1 }, { unique: true }],
    [{ status: 1, runAtUTC: 1 }, {}],
    [{ patientId: 1, occurrenceId: 1, createdAt: -1, _id: -1 }, {}],
    [{ status: 1, leaseUntil: 1, _id: 1 }, {}],
  ],
);

// One try to send a reminder.
defineModel(
  "DoseReminderAttempt",
  "doseReminderAttempts",
  {
    patientId: Id,
    jobId: Id,
    attemptNumber: Number,
    attemptedAt: Date,
    providerCallAt: Date,
    status: String,
    externalMessageId: String,
    errorCode: String,
  },
  [[{ jobId: 1, attemptNumber: 1 }, { unique: true }]],
);
