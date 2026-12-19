// A3 Refill lists: which medicines to buy, and which ones are collected.
// Owner: Sadat. The stock itself only changes on the stock page.
import mongoose from "mongoose";
import { createRequestChecks } from "../../core/request-checks.js";
import { createStockFinder } from "./find-stock.js";
import { fromMicros } from "./ledger.js";
import {
  ITEM_STATES,
  LIST_ITEMS_MAX,
  LIST_STATUSES,
  createStockChecks,
  isMoreThanZero,
} from "./rules.js";

export function installRefillLists(patient, core) {
  const { db, now, csrf, requirePermission, saveOnce, stopWithError } = core;
  const { parseId, checkAllowedFields, toPublic, sendData } = core;
  const { checkRevision, checkQuery } = createRequestChecks(stopWithError);
  const { findActiveMedicine, findAccount, findPage } = createStockFinder(core);
  const { stopWithFieldError, stopBecauseChanged, readAmount, checkUnchanged } =
    createStockChecks(stopWithError);

  // --- Read lists ------------------------------------------------------------

  const describeList = (list) => ({
    ...toPublic(list),
    items: list.items.map(({ _id, ...item }) => ({ ...item, id: String(_id) })),
  });

  patient.get(
    "/refill-lists",
    requirePermission("stock.read"),
    async (req, res) => {
      checkQuery(req, ["cursor", "limit", "status"]);
      const { status } = req.query;
      if (status !== undefined && !LIST_STATUSES.includes(status)) {
        stopWithError(400, "INVALID_QUERY", "Choose open or completed status.");
      }
      const { rows, meta } = await findPage(req, "RefillList", {
        patientId: req.patient._id,
        ...(status && { status }),
      });
      sendData(req, res, rows.map(describeList), 200, meta);
    },
  );

  // --- Make a list -----------------------------------------------------------

  // The person chooses the medicines, or the app takes all that are low.
  patient.post(
    "/refill-lists",
    csrf,
    requirePermission("stock.write"),
    async (req, res) => {
      const body = checkAllowedFields(req.body, ["items", "fromLowStock"]);
      const { items: chosen, fromLowStock } = body;
      const isFromLowStock = fromLowStock === true && chosen === undefined;
      const isChosen =
        fromLowStock === undefined &&
        Array.isArray(chosen) &&
        chosen.length > 0 &&
        chosen.length <= LIST_ITEMS_MAX;
      if (!isFromLowStock && !isChosen) {
        stopWithFieldError(
          "items",
          `Choose 1–${LIST_ITEMS_MAX} items or generate a checklist from low stock.`,
        );
      }
      await saveOnce(req, res, "stock.write", async (dbSession) => {
        const items = isFromLowStock
          ? await findLowItems(req, dbSession)
          : await readChosenItems(req, chosen, dbSession);
        const list = await db.insert(
          "RefillList",
          {
            patientId: req.patient._id,
            createdByUserId: req.actorId,
            status: "open",
            items: items.map((item) => ({
              ...item,
              _id: new mongoose.Types.ObjectId(),
              state: "needed",
            })),
          },
          dbSession,
        );
        return describeList(list);
      });
    },
  );

  async function findLowItems(req, dbSession) {
    const low = await db.lowStock(
      req.patient._id,
      LIST_ITEMS_MAX + 1,
      dbSession,
    );
    if (low.length === 0 || low.length > LIST_ITEMS_MAX) {
      stopWithError(
        409,
        "LOW_STOCK_LIST_UNAVAILABLE",
        `A generated checklist needs 1–${LIST_ITEMS_MAX} active low-stock items.`,
      );
    }
    return low.map((account) => ({
      cabinetItemId: account.cabinetItemId,
      medicineText: account.cabinet.displayName,
      unit: account.stockUnit,
    }));
  }

  async function readChosenItems(req, chosen, dbSession) {
    const items = [];
    const usedIds = new Set();
    for (const entry of chosen) {
      const names = ["cabinetItemId", "unit"];
      checkAllowedFields(entry, [...names, "requestedQuantity"], names);
      const medicine = await findActiveMedicine(
        req,
        entry.cabinetItemId,
        dbSession,
      );
      if (usedIds.has(String(medicine._id))) {
        stopWithFieldError("items", "Include each cabinet item once.");
      }
      usedIds.add(String(medicine._id));

      const account = await findAccount(medicine, dbSession);
      if (!account?.opened || entry.unit !== account.stockUnit) {
        stopWithFieldError(
          "unit",
          "Choose an item with an opening count and its matching stock unit.",
        );
      }
      const { requestedQuantity } = entry;
      items.push({
        cabinetItemId: medicine._id,
        medicineText: medicine.displayName,
        // How many to buy. This may stay empty.
        requestedQuantity:
          requestedQuantity === undefined
            ? null
            : readQuantity(requestedQuantity),
        unit: account.stockUnit,
      });
    }
    return items;
  }

  function readQuantity(value) {
    return fromMicros(readAmount(value, "requestedQuantity", isMoreThanZero));
  }

  // --- Collect and complete --------------------------------------------------

  patient.patch(
    "/refill-lists/:listId/items/:entryId",
    csrf,
    requirePermission("stock.write"),
    async (req, res) => {
      const names = ["expectedRevision", "state"];
      const allowed = [...names, "requestedQuantity"];
      const body = checkAllowedFields(req.body, allowed, names);
      checkRevision(body.expectedRevision);
      if (!ITEM_STATES.includes(body.state)) {
        stopWithFieldError("state", "Choose needed or collected.");
      }
      const entryId = String(parseId(req.params.entryId));

      await changeList(req, res, (list) => {
        const item = list.items.find(({ _id }) => String(_id) === entryId);
        if (!item) {
          stopWithError(404, "NOT_FOUND", "Checklist item not found.");
        }
        const isCollected = body.state === "collected";
        const changed = {
          ...item,
          state: body.state,
          collectedAt: isCollected ? (item.collectedAt ?? now()) : null,
        };
        const { requestedQuantity } = body;
        if (requestedQuantity !== undefined) {
          changed.requestedQuantity =
            requestedQuantity === null ? null : readQuantity(requestedQuantity);
        }
        const items = list.items.map((one) => (one === item ? changed : one));
        return { items };
      });
    },
  );

  patient.post(
    "/refill-lists/:listId/complete",
    csrf,
    requirePermission("stock.write"),
    async (req, res) => {
      const names = ["expectedRevision"];
      const body = checkAllowedFields(req.body, names, names);
      checkRevision(body.expectedRevision);
      await changeList(req, res, (list) => {
        if (list.items.some((item) => item.state !== "collected")) {
          stopWithError(
            409,
            "REFILL_ITEMS_NEEDED",
            "Mark each item collected before completing the checklist.",
          );
        }
        return { status: "completed", completedAt: now() };
      });
    },
  );

  // Both changes above need the same checks first. `getChanges` gets the list,
  // and returns the fields to save.
  async function changeList(req, res, getChanges) {
    await saveOnce(
      req,
      res,
      "stock.write",
      async (dbSession) => {
        const list = await db.findOne(
          "RefillList",
          { _id: parseId(req.params.listId), patientId: req.patient._id },
          dbSession,
        );
        if (!list) {
          stopWithError(404, "NOT_FOUND", "Refill checklist not found.");
        }
        checkUnchanged(req.body.expectedRevision, list);
        if (list.status !== "open") {
          stopWithError(
            409,
            "REFILL_LIST_CLOSED",
            "The checklist is already complete.",
          );
        }
        const changed = await db.update(
          "RefillList",
          { _id: list._id, revision: list.revision },
          getChanges(list),
          dbSession,
        );
        if (!changed) stopBecauseChanged();
        return describeList(changed);
      },
      200,
    );
  }
}
