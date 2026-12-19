// A1 Prescriptions: what is saved in the database. Owner: Sadat.
import { Decimal, Id, Mixed, defineModel } from "../../core/define-model.js";

// A prescription. Its details are in versions, so old ones are kept.
defineModel(
  "Prescription",
  "prescriptions",
  {
    scheduleFence: { type: Number, select: false },
    patientId: Id,
    title: String,
    status: String,
    currentVersionId: Id,
    draftVersionId: Id,
  },
  [[{ patientId: 1, createdAt: -1, _id: -1 }, {}]],
);

// One version: a draft, or confirmed. A confirmed version never changes.
defineModel(
  "PrescriptionVersion",
  "prescriptionVersions",
  {
    patientId: Id,
    prescriptionId: Id,
    versionNumber: Number,
    status: String,
    previousVersionId: Id,
    confirmedAt: Date,
    confirmedByUserId: Id,
    reviewCorrections: String,
    reviewedLineNumbers: [Number],
    source: Mixed,
  },
  [[{ prescriptionId: 1, versionNumber: 1 }, { unique: true }]],
);

// One medicine on a version, as written on the prescription.
defineModel(
  "PrescriptionInstruction",
  "prescriptionInstructions",
  {
    patientId: Id,
    prescriptionVersionId: Id,
    lineNumber: Number,
    medicineText: String,
    cabinetItemId: Id,
    instructionsText: String,
    strengthText: String,
    doseQuantity: Decimal,
    doseUnit: String,
    frequencyText: String,
    durationText: String,
    clarificationRequired: Boolean,
  },
  [[{ prescriptionVersionId: 1, lineNumber: 1 }, { unique: true }]],
);
