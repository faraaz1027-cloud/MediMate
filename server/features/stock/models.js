// A3 Stock and refill lists: what is saved in the database. Owner: Sadat.
// Amounts are saved in millionths, so that 0.1 + 0.2 is exactly 0.3.
import { Decimal, Id, defineModel } from "../../core/define-model.js";

// The count and the low stock warning of one medicine.
defineModel(
  "InventorySettings",
  "inventorySettings",
  {
    patientId: Id,
    cabinetItemId: Id,
    stockUnit: String,
    opened: Boolean,
    balanceMicros: Decimal,
    thresholdMicros: Decimal,
  },
  [[{ patientId: 1, cabinetItemId: 1 }, { unique: true }]],
);

// One change of the count. `operationKey` stops the same change twice.
defineModel(
  "StockTransaction",
  "stockTransactions",
  {
    patientId: Id,
    cabinetItemId: Id,
    deltaMicros: Decimal,
    unit: String,
    reason: String,
    operationKey: String,
    actorUserId: Id,
    sourceDoseActionId: Id,
    reversesTransactionId: Id,
    note: String,
    recordedAt: Date,
  },
  [
    [{ patientId: 1, operationKey: 1 }, { unique: true }],
    [{ patientId: 1, cabinetItemId: 1, _id: -1 }, {}],
  ],
);

// Medicines to buy.
defineModel(
  "RefillList",
  "refillLists",
  {
    patientId: Id,
    status: String,
    createdByUserId: Id,
    completedAt: Date,
    collectionTaskId: Id,
    items: [
      {
        cabinetItemId: Id,
        medicineText: String,
        requestedQuantity: String,
        unit: String,
        state: String,
        collectedAt: Date,
      },
    ],
  },
  [[{ patientId: 1, _id: -1 }, {}]],
);
