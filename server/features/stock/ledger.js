// A3: the sums behind the stock. Owner: Sadat.
//
// A computer cannot store 0.1 exactly, so 0.1 + 0.2 is not 0.3. For medicine that
// is not good enough. So every amount is counted in whole millionths ("micros"),
// the way money is counted in cents.
//
// The count itself is never just overwritten. Every change is a new line in a
// list, as in a bank account. So everyone can see why the count is what it is.

const MICROS = 1_000_000n; // the n makes it a BigInt: a whole number of any size

// --- Amounts -------------------------------------------------------------------

// "1.5" becomes 1500000n. Returns null when the text is not an amount.
export function toMicros(text) {
  if (typeof text !== "string" || !/^-?\d{1,12}(\.\d{1,6})?$/.test(text)) {
    return null;
  }
  const [whole, fraction = ""] = text.replace("-", "").split(".");
  const amount = BigInt(whole) * MICROS + BigInt(fraction.padEnd(6, "0"));
  return text.startsWith("-") ? -amount : amount;
}

// 1500000n becomes "1.5".
export function fromMicros(micros) {
  const amount = BigInt(String(micros));
  const size = amount < 0n ? -amount : amount;
  const sign = amount < 0n ? "-" : "";
  const fraction = String(size % MICROS)
    .padStart(6, "0")
    .replace(/0+$/, "");
  return `${sign}${size / MICROS}${fraction && `.${fraction}`}`;
}

// The database gives its own kind of number back.
export const readMicros = (saved) => BigInt(String(saved));

// --- Change the count ----------------------------------------------------------

// Finds the stock that belongs to a dose, a schedule or another record.
export function getStockKey({ patientId, cabinetItemId }) {
  return { patientId, cabinetItemId };
}

// Changes the count, and adds a line that says why. `change` is in millionths,
// and is negative when medicine was used. Always call this in a transaction.
export async function appendStock(db, account, change, entry, dbSession) {
  const balance = readMicros(account.balanceMicros) + change;
  const changed = await db.update(
    "InventorySettings",
    { _id: account._id, revision: account.revision },
    { balanceMicros: String(balance), opened: true },
    dbSession,
  );
  if (!changed) throw new Error("Inventory changed inside a transaction.");
  const transaction = await db.insert(
    "StockTransaction",
    {
      ...getStockKey(account),
      ...entry,
      unit: account.stockUnit,
      deltaMicros: String(change),
    },
    dbSession,
  );
  return { account: changed, transaction };
}

// --- Doses change the count ----------------------------------------------------

// What a dose remembers about the stock when nothing was subtracted.
const NOTHING_SUBTRACTED = {
  stockSyncStatus: "not_applicable",
  stockIssue: null,
  stockDeductionId: null,
  stockActionId: null,
};

// The person says that the count already includes this dose.
export const ALREADY_COUNTED = {
  ...NOTHING_SUBTRACTED,
  stockSyncStatus: "already_counted",
};

// Called after someone records a dose (C2). Returns what the dose has to remember.
export async function syncDoseStock(db, dose, state, entry, dbSession) {
  if (state === "taken") return subtractDose(db, dose, entry, dbSession);
  // "Taken" was corrected to "skipped", so the medicine is still there.
  if (dose.stockDeductionId) await putBackDose(db, dose, entry, dbSession);
  return { ...NOTHING_SUBTRACTED };
}

// When subtracting is not possible, the dose is still recorded as taken. It then
// gets the mark "needs_review", and the stock page asks a person to look at it.
async function subtractDose(db, dose, entry, dbSession) {
  const key = getStockKey(dose);
  const askPerson = (stockIssue) => ({
    ...NOTHING_SUBTRACTED,
    stockSyncStatus: "needs_review",
    stockIssue,
    stockActionId: entry.sourceDoseActionId,
  });

  const activeMedicine = { _id: dose.cabinetItemId, status: "active" };
  const medicine = await db.findOne(
    "CabinetItem",
    { ...activeMedicine, patientId: dose.patientId },
    dbSession,
  );
  if (!medicine) return askPerson("ITEM_INACTIVE");
  // Someone may archive this medicine at the same moment. Then one has to wait.
  await db.fence("CabinetItem", activeMedicine, dbSession);

  const account = await db.findOne("InventorySettings", key, dbSession);
  if (!account?.opened) return askPerson("OPENING_REQUIRED");

  const amount = toMicros(String(dose.doseQuantitySnapshot));
  const isSameUnit = account.stockUnit === dose.doseUnitSnapshot;
  if (!isSameUnit || amount === null || amount <= 0n) {
    return askPerson("UNIT_OR_QUANTITY_UNAVAILABLE");
  }
  if (readMicros(account.balanceMicros) < amount) {
    return askPerson("INSUFFICIENT_STOCK");
  }

  const { transaction } = await appendStock(
    db,
    account,
    -amount,
    {
      ...entry,
      reason: "dose_deduction",
      operationKey: `dose:${entry.sourceDoseActionId}`,
    },
    dbSession,
  );
  return {
    ...NOTHING_SUBTRACTED,
    stockSyncStatus: "applied",
    stockDeductionId: transaction._id,
    stockActionId: entry.sourceDoseActionId,
  };
}

// Nothing is deleted from the list. A second line cancels the first one.
async function putBackDose(db, dose, entry, dbSession) {
  const key = getStockKey(dose);
  const used = await db.findOne(
    "StockTransaction",
    { ...key, _id: dose.stockDeductionId, reason: "dose_deduction" },
    dbSession,
  );
  const account = await db.findOne("InventorySettings", key, dbSession);
  if (!used || !account || account.stockUnit !== used.unit) {
    throw new Error("The stock of a subtracted dose is missing.");
  }
  await appendStock(
    db,
    account,
    -readMicros(used.deltaMicros),
    {
      ...entry,
      reason: "dose_reversal",
      operationKey: `reversal:${used._id}`,
      reversesTransactionId: used._id,
    },
    dbSession,
  );
}
