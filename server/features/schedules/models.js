// A2 Schedules: what is saved in the database. Owner: Sadat.
import { Decimal, Id, Mixed, defineModel } from "../../core/define-model.js";

// When one medicine is taken. The times are in its current version.
defineModel(
  "Schedule",
  "schedules",
  {
    patientId: Id,
    cabinetItemId: Id,
    prescriptionInstructionId: Id,
    currentVersionId: Id,
    status: String,
    pausedAt: Date,
    pauseReason: String,
    pauseEffectiveFromUTC: Date,
  },
  [
    [{ patientId: 1, prescriptionInstructionId: 1 }, { unique: true }],
    [{ patientId: 1, createdAt: -1, _id: -1 }, {}],
  ],
);

// The confirmed times. `sourceSnapshot` is the prescription line used.
defineModel(
  "ScheduleVersion",
  "scheduleVersions",
  {
    patientId: Id,
    scheduleId: Id,
    versionNumber: Number,
    prescriptionInstructionId: Id,
    confirmedByUserId: Id,
    confirmedAt: Date,
    effectiveFromUTC: Date,
    endAtUTC: Date,
    timezone: String,
    timingMode: String,
    localTimes: [String],
    intervalMinutes: Number,
    anchorAtUTC: Date,
    doseQuantity: Decimal,
    doseUnit: String,
    sourceSnapshot: Mixed,
    occurrenceCount: Number,
  },
  [[{ scheduleId: 1, versionNumber: 1 }, { unique: true }]],
);

// A plan that is not confirmed yet. MongoDB deletes it after `expiresAt`.
defineModel(
  "SchedulePreview",
  "schedulePreviews",
  {
    patientId: Id,
    actorUserId: Id,
    tokenHash: String,
    expiresAt: Date,
    consumedAt: Date,
    payload: Mixed,
  },
  [
    [{ tokenHash: 1 }, { unique: true }],
    [{ expiresAt: 1 }, { expireAfterSeconds: 0 }],
  ],
);
