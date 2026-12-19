// A3 Stock: count a medicine, add a refill, correct a mistake, and see how long
// it lasts. Owner: Sadat.
//
// Other files: rules.js (limits), ledger.js (the sums), duration.js (how long it
// lasts), refill-lists.js (what to buy).
import { findNames } from "../../core/people.js";
import { createRequestChecks } from "../../core/request-checks.js";
import { findDuration } from "./duration.js";
import { createStockFinder } from "./find-stock.js";
import {
  ALREADY_COUNTED,
  appendStock,
  fromMicros,
  readMicros,
  syncDoseStock,
} from "./ledger.js";
import {
  NOTE_MAX_LENGTH,
  PENDING_DOSES_SHOWN,
  REASONS,
  createStockChecks,
  isMoreThanZero,
  isNotZero,
  isZeroOrMore,
} from "./rules.js";

// The first count may be 0, a refill adds something, and a correction can go up
// or down.
const ALLOWED_CHANGE = {
  opening: isZeroOrMore,
  refill: isMoreThanZero,
  correction: isNotZero,
};

export function installStock(patient, core) {
  const { db, now, csrf, requirePermission, saveOnce, stopWithError } = core;
  const { parseId, checkAllowedFields, readText, sendData } = core;
  const { checkRevision, checkQuery } = createRequestChecks(stopWithError);
  const { findMedicine, findActiveMedicine, findAccount, findPage } =
    createStockFinder(core);
  const {
    stopWithFieldError,
    stopBecauseChanged,
    readAmount,
    readUnit,
    checkUnchanged,
  } = createStockChecks(stopWithError);

  // --- What the browser gets -------------------------------------------------

  function describeStock(medicine, account) {
    const isCounted = Boolean(account?.opened);
    return {
      cabinetItemId: String(medicine._id),
      medicineText: medicine.displayName,
      itemStatus: medicine.status,
      revision: account?.revision ?? null,
      unit: account?.stockUnit ?? null,
      balance: isCounted ? fromMicros(account.balanceMicros) : null,
      lowStockThreshold: account ? fromMicros(account.thresholdMicros) : null,
      lowStock:
        isCounted &&
        readMicros(account.balanceMicros) <=
          readMicros(account.thresholdMicros),
    };
  }

  const toText = (id) => (id ? String(id) : null);

  const describeChange = (row) => ({
    id: String(row._id),
    delta: fromMicros(row.deltaMicros),
    unit: row.unit,
    reason: row.reason,
    actorUserId: String(row.actorUserId),
    recordedAt: row.recordedAt,
    note: row.note || "",
    sourceDoseActionId: toText(row.sourceDoseActionId),
    reversesTransactionId: toText(row.reversesTransactionId),
  });

  const describeDose = (dose) => ({
    id: String(dose._id),
    actionRevision: dose.actionRevision,
    dueAtUTC: dose.dueAtUTC,
    stockIssue: dose.stockIssue,
  });

  // Doses that were taken, but could not be subtracted. A person has to look.
  const getUnsubtractedFilter = (medicine) => ({
    patientId: medicine.patientId,
    cabinetItemId: medicine._id,
    state: "taken",
    stockSyncStatus: "needs_review",
  });

  // --- Read the stock --------------------------------------------------------

  patient.get(
    "/inventory-items",
    requirePermission("stock.read"),
    async (req, res) => {
      checkQuery(req, ["cursor", "limit"]);
      const { rows, meta } = await findPage(req, "CabinetItem", {
        patientId: req.patient._id,
        status: { $ne: "removed" },
      });
      const stocks = await Promise.all(
        rows.map(async (medicine) =>
          describeStock(medicine, await findAccount(medicine)),
        ),
      );
      sendData(req, res, stocks, 200, meta);
    },
  );

  patient.get(
    "/cabinet-items/:itemId/stock",
    requirePermission("stock.read"),
    async (req, res) => {
      const stock = await db.transaction((dbSession) =>
        loadStock(req, dbSession),
      );
      sendData(req, res, stock);
    },
  );

  async function loadStock(req, dbSession) {
    const medicine = await findMedicine(req, req.params.itemId, dbSession);
    const account = await findAccount(medicine, dbSession);
    const found = await db.findMany(
      "DoseOccurrence",
      getUnsubtractedFilter(medicine),
      PENDING_DOSES_SHOWN + 1,
      dbSession,
      { _id: -1 },
    );
    const doses = found.slice(0, PENDING_DOSES_SHOWN);
    const hasMore = found.length > PENDING_DOSES_SHOWN;
    // With doses that are not subtracted yet, the count is too high. Then it is
    // better to show no duration than a wrong one.
    const isCertain = doses.length === 0;
    const duration = await findDuration(
      db,
      medicine,
      isCertain ? account : null,
      now(),
      dbSession,
    );
    return {
      ...describeStock(medicine, account),
      ...duration,
      stockSyncStatus: isCertain ? "clear" : "needs_review",
      nextPendingCursor: hasMore ? String(doses.at(-1)._id) : null,
      pendingDeductions: doses.map(describeDose),
    };
  }

  patient.get(
    "/cabinet-items/:itemId/stock-transactions",
    requirePermission("stock.read"),
    async (req, res) => {
      checkQuery(req, ["cursor", "limit"]);
      const medicine = await findMedicine(req, req.params.itemId);
      const { rows, meta } = await findPage(req, "StockTransaction", {
        patientId: medicine.patientId,
        cabinetItemId: medicine._id,
      });
      const userIds = rows.map((row) => row.actorUserId);
      const nameOf = await findNames(db, userIds);
      const changes = rows.map((row) => ({
        ...describeChange(row),
        actorName: nameOf(row.actorUserId) || "Unknown user",
      }));
      sendData(req, res, changes, 200, meta);
    },
  );

  // --- Unit and warning ------------------------------------------------------

  patient.put(
    "/cabinet-items/:itemId/inventory-settings",
    csrf,
    requirePermission("stock.write"),
    async (req, res) => {
      const names = ["expectedRevision", "stockUnit", "lowStockThreshold"];
      const body = checkAllowedFields(req.body, names, names);
      checkRevision(body.expectedRevision, "expectedRevision", true);
      const stockUnit = readUnit(body.stockUnit);
      const threshold = readAmount(
        body.lowStockThreshold,
        "lowStockThreshold",
        isZeroOrMore,
      );
      const settings = { stockUnit, thresholdMicros: String(threshold) };
      await saveOnce(
        req,
        res,
        "stock.write",
        (dbSession) => saveSettings(req, settings, dbSession),
        200,
      );
    },
  );

  async function saveSettings(req, settings, dbSession) {
    const { medicine, account } = await openStock(req, dbSession);
    if (account?.opened && settings.stockUnit !== account.stockUnit) {
      stopWithError(
        409,
        "STOCK_UNIT_LOCKED",
        "The opening count locks the stock unit.",
      );
    }
    const saved = account
      ? await db.update(
          "InventorySettings",
          { _id: account._id, revision: account.revision },
          settings,
          dbSession,
        )
      : await db.insert(
          "InventorySettings",
          {
            patientId: medicine.patientId,
            cabinetItemId: medicine._id,
            ...settings,
            opened: false,
            balanceMicros: "0",
          },
          dbSession,
        );
    if (!saved) stopBecauseChanged();
    return describeStock(medicine, saved);
  }

  // Finds the medicine and its stock for a change, and checks that nobody else
  // changed it in the meantime.
  async function openStock(req, dbSession) {
    const { itemId } = req.params;
    const medicine = await findActiveMedicine(req, itemId, dbSession);
    const activeMedicine = { _id: medicine._id, status: "active" };
    await db.fence("CabinetItem", activeMedicine, dbSession);
    const account = await findAccount(medicine, dbSession);
    checkUnchanged(req.body.expectedRevision, account);
    return { medicine, account };
  }

  // --- First count, refill and correction ------------------------------------

  patient.post(
    "/cabinet-items/:itemId/stock-transactions",
    csrf,
    requirePermission("stock.write"),
    async (req, res) => {
      const names = ["expectedRevision", "delta", "unit", "reason"];
      const body = checkAllowedFields(req.body, [...names, "note"], names);
      checkRevision(body.expectedRevision, "expectedRevision", true);
      const { reason } = body;
      if (!REASONS.includes(reason)) {
        stopWithFieldError("reason", "Choose opening, refill or correction.");
      }
      const change = readAmount(body.delta, "delta", ALLOWED_CHANGE[reason]);
      // A correction always needs an explanation.
      const needsNote = reason === "correction";
      const hasNote = body.note !== undefined && body.note !== "";
      const note =
        needsNote || hasNote
          ? readText(body.note, "note", NOTE_MAX_LENGTH)
          : "";

      await saveOnce(req, res, "stock.write", async (dbSession) => {
        const { medicine, account } = await openStock(req, dbSession);
        checkChange(account, change, body);
        const result = await appendStock(
          db,
          account,
          change,
          {
            reason,
            note,
            actorUserId: req.actorId,
            recordedAt: now(),
            operationKey: `manual:${medicine._id}:${req.actorId}:${req.get("Idempotency-Key")}`,
          },
          dbSession,
        );
        return {
          stock: describeStock(medicine, result.account),
          transaction: describeChange(result.transaction),
        };
      });
    },
  );

  function checkChange(account, change, { unit, reason }) {
    if (!account || unit !== account.stockUnit) {
      stopWithError(
        409,
        "STOCK_UNIT_REQUIRED",
        "Save the stock unit and use it for every entry.",
      );
    }
    // The first count is recorded once. Everything else comes after it.
    const isFirstCount = reason === "opening";
    if (account.opened === isFirstCount) {
      stopWithError(
        409,
        "OPENING_STATE",
        "Record the opening count once, before refills or corrections.",
      );
    }
    if (readMicros(account.balanceMicros) + change < 0n) {
      stopWithError(
        409,
        "NEGATIVE_STOCK",
        "This correction would make stock negative.",
      );
    }
  }

  // --- Doses that are not subtracted yet -------------------------------------

  patient.get(
    "/cabinet-items/:itemId/stock-reconciliation",
    requirePermission("stock.read"),
    async (req, res) => {
      checkQuery(req, ["cursor", "limit"]);
      const medicine = await findMedicine(req, req.params.itemId);
      const { rows, meta } = await findPage(
        req,
        "DoseOccurrence",
        getUnsubtractedFilter(medicine),
      );
      sendData(req, res, rows.map(describeDose), 200, meta);
    },
  );

  // Someone presses "Subtract" for one of these doses.
  patient.post(
    "/cabinet-items/:itemId/stock-reconciliation/:doseId",
    csrf,
    requirePermission("stock.write"),
    async (req, res) => {
      const names = ["expectedActionRevision"];
      const body = checkAllowedFields(req.body, names, names);
      checkDoseRevision(body.expectedActionRevision, "expectedActionRevision");
      await saveOnce(
        req,
        res,
        "stock.write",
        (dbSession) => subtractNow(req, dbSession),
        200,
      );
    },
  );

  async function subtractNow(req, dbSession) {
    const { itemId, doseId } = req.params;
    const medicine = await findActiveMedicine(req, itemId, dbSession);
    const dose = await findUnsubtractedDose(
      medicine,
      doseId,
      req.body.expectedActionRevision,
      dbSession,
    );
    const stock = await syncDoseStock(
      db,
      dose,
      "taken",
      {
        sourceDoseActionId: dose.stockActionId,
        actorUserId: req.actorId,
        recordedAt: now(),
        note: "Reviewed by a stock editor",
      },
      dbSession,
    );
    await saveStockOfDose(dose, stock, dbSession);
    return {
      doseId: String(dose._id),
      stockSyncStatus: stock.stockSyncStatus,
      stockIssue: stock.stockIssue,
    };
  }

  // Someone presses "My count already includes these". The count stays the same.
  // The browser sends the doses that the person saw, so that a dose that was
  // recorded a moment later is not marked by accident.
  patient.post(
    "/cabinet-items/:itemId/stock-reconciliation",
    csrf,
    requirePermission("stock.write"),
    async (req, res) => {
      const { doses } = checkAllowedFields(req.body, ["doses"], ["doses"]);
      const isGoodList =
        Array.isArray(doses) &&
        doses.length > 0 &&
        doses.length <= PENDING_DOSES_SHOWN;
      if (!isGoodList) {
        stopWithFieldError("doses", `Choose 1–${PENDING_DOSES_SHOWN} doses.`);
      }
      for (const dose of doses) {
        const names = ["id", "actionRevision"];
        checkAllowedFields(dose, names, names);
        checkDoseRevision(dose.actionRevision, "doses");
      }
      await saveOnce(
        req,
        res,
        "stock.write",
        (dbSession) => markAsCounted(req, dbSession),
        200,
      );
    },
  );

  async function markAsCounted(req, dbSession) {
    const { itemId } = req.params;
    const medicine = await findActiveMedicine(req, itemId, dbSession);
    const account = await findAccount(medicine, dbSession);
    if (!account?.opened) {
      stopWithError(409, "OPENING_STATE", "Count this medicine first.");
    }
    for (const { id, actionRevision } of req.body.doses) {
      const dose = await findUnsubtractedDose(
        medicine,
        id,
        actionRevision,
        dbSession,
      );
      await saveStockOfDose(dose, ALREADY_COUNTED, dbSession);
    }
    return { markedDoses: req.body.doses.length };
  }

  // --- Used by both buttons --------------------------------------------------

  // A taken dose was recorded at least once, so its number is never 0.
  function checkDoseRevision(revision, path) {
    if (!Number.isInteger(revision) || revision < 1) {
      stopWithFieldError(path, "Use the current dose action revision.");
    }
  }

  // Stops when someone changed the dose, or handled it already.
  async function findUnsubtractedDose(
    medicine,
    doseId,
    actionRevision,
    dbSession,
  ) {
    const dose = await db.findOne(
      "DoseOccurrence",
      {
        _id: parseId(doseId),
        patientId: medicine.patientId,
        cabinetItemId: medicine._id,
      },
      dbSession,
    );
    if (!dose) {
      stopWithError(404, "NOT_FOUND", "Dose event not found for this item.");
    }
    const isWaiting =
      dose.actionRevision === actionRevision &&
      dose.state === "taken" &&
      dose.stockSyncStatus === "needs_review" &&
      dose.stockActionId;
    if (!isWaiting) stopBecauseChanged();
    return dose;
  }

  async function saveStockOfDose(dose, stock, dbSession) {
    const changed = await db.update(
      "DoseOccurrence",
      { _id: dose._id, revision: dose.revision },
      stock,
      dbSession,
    );
    if (!changed) stopBecauseChanged();
  }
}
