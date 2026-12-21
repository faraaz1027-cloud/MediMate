// B1 My cabinet: what is saved in the database. Owner: Faraaz.
import { Id, Mixed, defineModel } from "../../core/define-model.js";

// A medicine in the cabinet.
defineModel(
  "CabinetItem",
  "cabinetItems",
  {
    scheduleFence: { type: Number, select: false },
    patientId: Id,
    displayName: String,
    usageStatus: String,
    entryType: String,
    status: String,
    strengthText: String,
    form: String,
    sourceRecordId: Id,
  },
  [[{ patientId: 1, createdAt: -1, _id: -1 }, {}]],
);

// How a medicine looked after each change.
defineModel(
  "CabinetRevision",
  "cabinetRevisions",
  {
    patientId: Id,
    cabinetItemId: Id,
    revisionNumber: Number,
    actorUserId: Id,
    snapshot: Mixed,
    reason: String,
    legacyBaseline: Boolean,
  },
  [
    [{ cabinetItemId: 1, revisionNumber: 1 }, { unique: true }],
    [{ patientId: 1, cabinetItemId: 1, createdAt: -1, _id: -1 }, {}],
  ],
);

// What an outside service answered, such as RxNorm or openFDA.
defineModel("SourceRecord", "sourceRecords", {
  sourceVersion: String,
  provider: String,
  externalId: String,
  sourceUrl: String,
  retrievedAt: Date,
  contentHash: String,
  snapshot: Mixed,
  matchStatus: String,
});
