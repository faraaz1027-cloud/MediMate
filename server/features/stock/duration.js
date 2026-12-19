// A3: how long does the stock last? Owner: Sadat.
//
// The app takes the count and subtracts the planned doses (A2) one by one, until
// there is not enough left. It never guesses from an average.
import { fromMicros, getStockKey, readMicros, toMicros } from "./ledger.js";
import { PLANNED_DOSES_MAX, SCHEDULES_MAX } from "./rules.js";

const DAY_IN_MS = 86400000;

const UNKNOWN = {
  coverageStatus: "unavailable",
  coverageDays: null,
  firstUncoveredAtUTC: null,
  coverageCalculation: null,
};

// `account` is the saved count, or null when the count is not certain.
export async function findDuration(db, medicine, account, time, dbSession) {
  if (!account?.opened || medicine.status !== "active") return UNKNOWN;
  const doses = await findPlannedDoses(db, account, time, dbSession);
  if (!doses) return UNKNOWN;

  const amounts = doses.map((dose) =>
    dose.doseUnitSnapshot === account.stockUnit
      ? toMicros(String(dose.doseQuantitySnapshot))
      : null,
  );
  // One dose in another unit is enough to make the answer wrong.
  if (amounts.some((amount) => amount === null || amount <= 0n)) return UNKNOWN;

  const balance = readMicros(account.balanceMicros);
  const total = amounts.reduce((sum, amount) => sum + amount, 0n);
  // The numbers behind the answer, so that the page can show the sum.
  const describeSum = (coveredDoses) => ({
    balance: fromMicros(balance),
    scheduledDoses: doses.length,
    scheduledQuantity: fromMicros(total),
    coveredDoses,
    unit: account.stockUnit,
  });

  let left = balance;
  for (const [index, amount] of amounts.entries()) {
    left -= amount;
    if (left >= 0n) continue;
    const firstMissingDose = doses[index].dueAtUTC;
    const days = (firstMissingDose - time) / DAY_IN_MS;
    return {
      coverageStatus: "first_uncovered",
      coverageDays: Math.floor(days * 100) / 100,
      firstUncoveredAtUTC: firstMissingDose,
      coverageCalculation: describeSum(index),
    };
  }
  return {
    ...UNKNOWN,
    coverageStatus: "covers_remaining_course",
    coverageCalculation: describeSum(doses.length),
  };
}

// Returns null when there are none, or too many to add up safely.
async function findPlannedDoses(db, account, time, dbSession) {
  const key = getStockKey(account);
  const schedules = await db.findMany(
    "Schedule",
    {
      ...key,
      $or: [
        { status: "active" },
        // This one pauses later, so its next doses still count.
        { status: "paused", pauseEffectiveFromUTC: { $gt: time } },
      ],
    },
    SCHEDULES_MAX + 1,
    dbSession,
  );
  if (schedules.length === 0 || schedules.length > SCHEDULES_MAX) return null;

  const doses = await db.findMany(
    "DoseOccurrence",
    {
      ...key,
      scheduleId: { $in: schedules.map((schedule) => schedule._id) },
      state: "pending",
      dueAtUTC: { $gte: time },
    },
    PLANNED_DOSES_MAX + 1,
    dbSession,
    { dueAtUTC: 1, _id: 1 },
  );
  if (doses.length === 0 || doses.length > PLANNED_DOSES_MAX) return null;
  return doses;
}
