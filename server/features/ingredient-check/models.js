// B3 Ingredient check: what is saved in the database. Owner: Faraaz.
import { Id, Mixed, defineModel } from "../../core/define-model.js";

// The ingredient list that a person compared with the package.
defineModel(
  "IngredientConfirmation",
  "ingredientConfirmations",
  {
    scheduleFence: { type: Number, select: false },
    patientId: Id,
    cabinetItemId: Id,
    sourceRecordId: Id,
    cabinetRevision: Number,
    productId: String,
    ingredients: [Mixed],
    confirmedBy: Id,
    confirmedAt: Date,
  },
  [[{ patientId: 1, cabinetItemId: 1 }, { unique: true }]],
);

// One check of several medicines, with its result.
defineModel("IngredientReview", "ingredientReviews", {
  patientId: Id,
  cabinetItemIds: [Id],
  ingredientSnapshots: [Mixed],
  evidenceRefs: [Mixed],
  overlaps: [Mixed],
  result: String,
  acknowledgedAt: Date,
  acknowledgedBy: Id,
  note: String,
});
