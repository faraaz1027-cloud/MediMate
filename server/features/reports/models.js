// C4 Reports: what is saved in the database. Owner: Sahir.
import { Id, Mixed, defineModel } from "../../core/define-model.js";

// A note about how the patient feels.
defineModel(
  "HealthNote",
  "healthNotes",
  {
    patientId: Id,
    text: String,
    recordedAt: Date,
    authorUserId: Id,
    editedAt: Date,
  },
  [[{ patientId: 1, recordedAt: -1, _id: -1 }, {}]],
);

// Every version of a note.
defineModel(
  "HealthNoteRevision",
  "healthNoteRevisions",
  {
    patientId: Id,
    noteId: Id,
    revisionNumber: Number,
    text: String,
    reason: String,
    actorUserId: Id,
    recordedAt: Date,
  },
  [[{ noteId: 1, revisionNumber: 1 }, { unique: true }]],
);

// A finished PDF, with the facts it was made from.
defineModel(
  "ReportExport",
  "reportExports",
  {
    patientId: Id,
    createdBy: Id,
    status: String,
    snapshot: Mixed,
    pdfBytes: Buffer,
    generatedAt: Date,
    expiresAt: Date,
  },
  [[{ patientId: 1, _id: -1 }, {}]],
);
