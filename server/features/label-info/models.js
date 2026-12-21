// B2 Label information: what is saved in the database. Owner: Faraaz.
import { Id, Mixed, defineModel } from "../../core/define-model.js";

// The label that was chosen for a medicine, and the private note.
defineModel(
  "MedicineCard",
  "medicineCards",
  {
    patientId: Id,
    cabinetItemId: Id,
    sourceRecordId: Id,
    availability: String,
    reason: String,
    selectedPassages: [Mixed],
    personalNote: String,
    itemSnapshot: Mixed,
    applicabilityConfirmedBy: Id,
    applicabilityConfirmedAt: Date,
    revisedAt: Date,
  },
  [[{ patientId: 1, cabinetItemId: 1 }, { unique: true }]],
);
