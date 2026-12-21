// C3 Missed doses: what is saved in the database. Owner: Sahir.
import { Id, defineModel } from "../../core/define-model.js";

// Who checks missed doses, and how many minutes to wait.
defineModel(
  "FollowupSettings",
  "followupSettings",
  {
    scheduleFence: { type: Number, select: false },
    patientId: Id,
    ownerUserId: Id,
    caregiverUserId: Id,
    enabled: Boolean,
    delayMinutes: Number,
  },
  [[{ patientId: 1 }, { unique: true }]],
);

// A dose that nobody recorded in time. Each dose has at most one.
defineModel(
  "DoseFollowup",
  "doseFollowups",
  {
    patientId: Id,
    occurrenceId: Id,
    caregiverUserId: Id,
    taskId: Id,
    status: String,
    dueAtUTC: Date,
    overdueAt: Date,
    acknowledgedAt: Date,
    acknowledgedBy: Id,
    resolvedAt: Date,
    resolvedBy: Id,
    outcome: String,
    note: String,
  },
  [
    [{ occurrenceId: 1 }, { unique: true }],
    [{ patientId: 1, status: 1, _id: -1 }, {}],
  ],
);
