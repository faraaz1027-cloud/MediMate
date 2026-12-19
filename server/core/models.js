// Records that the whole server uses, not one feature.
import { Id, Mixed, defineModel } from "./define-model.js";

// A change that was saved, with its answer. See save-once.js.
defineModel(
  "Operation",
  "operations",
  {
    patientId: Id,
    actorUserId: Id,
    key: String,
    route: String,
    requestHash: String,
    status: Number,
    response: Mixed,
  },
  [
    [{ patientId: 1, actorUserId: 1, key: 1, route: 1 }, { unique: true }],
    [{ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 3600 }],
  ],
);

// Who changed something, and when. It has no medical details.
defineModel("AuditEvent", "auditEvents", {
  patientId: Id,
  actorUserId: Id,
  entityId: Id,
  action: String,
  requestId: String,
});

// Where a background worker stopped, and when it last ran.
defineModel(
  "WorkerState",
  "workerState",
  { name: String, offset: Number, cursor: Id, lastActiveAt: Date },
  [[{ name: 1 }, { unique: true }]],
);
