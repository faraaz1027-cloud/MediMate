// A3: finds a medicine and its stock. The stock page and the refill lists both
// use this. Owner: Sadat.
import { createRequestChecks } from "../../core/request-checks.js";

export function createStockFinder({ db, parseId, stopWithError }) {
  const { readPageSize } = createRequestChecks(stopWithError);

  async function findMedicine(req, medicineId, dbSession) {
    const medicine = await db.findOne(
      "CabinetItem",
      { _id: parseId(medicineId), patientId: req.patient._id },
      dbSession,
    );
    if (!medicine) {
      stopWithError(404, "NOT_FOUND", "Cabinet item not found.");
    }
    return medicine;
  }

  async function findActiveMedicine(req, medicineId, dbSession) {
    const medicine = await findMedicine(req, medicineId, dbSession);
    if (medicine.status !== "active") {
      stopWithError(
        409,
        "ITEM_INACTIVE",
        "Archived items retain their stock history.",
      );
    }
    return medicine;
  }

  // The "account" of a medicine is its count, its unit and its warning. It does
  // not exist until someone has counted the medicine.
  async function findAccount(medicine, dbSession) {
    const key = { patientId: medicine.patientId, cabinetItemId: medicine._id };
    return db.findOne("InventorySettings", key, dbSession);
  }

  // A page of a list, newest first. An ID in MongoDB starts with the time, so
  // sorting by ID is sorting by time. The last ID of a page is the cursor.
  async function findPage(req, model, filter) {
    const limit = readPageSize(req);
    const { cursor } = req.query;
    const found = await db.findMany(
      model,
      { ...filter, ...(cursor && { _id: { $lt: parseId(cursor) } }) },
      limit + 1, // one more than a page, to know whether the list goes on
      undefined,
      { _id: -1 },
    );
    const rows = found.slice(0, limit);
    const nextCursor = found.length > limit ? String(rows.at(-1)._id) : null;
    return { rows, meta: { nextCursor } };
  }

  return { findMedicine, findActiveMedicine, findAccount, findPage };
}
