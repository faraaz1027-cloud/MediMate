// B1 My cabinet: search RxNorm, and save, edit, archive or remove medicines.
// Owner: Faraaz. Limits and filters are in rules.js.
import { createHash } from "node:crypto";
import {
  createRequestChecks,
  readCursor,
  writeCursor,
} from "../../core/request-checks.js";
import {
  FORM_MAX_LENGTH,
  LIST_STATUSES,
  NAME_MAX_LENGTH,
  REASON_MAX_LENGTH,
  SEARCH_MAX_LENGTH,
  SEARCH_MIN_LENGTH,
  SEARCH_PAGE_MAX,
  STRENGTH_MAX_LENGTH,
  USE_STATUSES,
  filterMedicines,
  isKnownFilter,
} from "./rules.js";
import { RxNormError } from "./rxnorm.js";

const maxLengths = {
  displayName: NAME_MAX_LENGTH,
  strengthText: STRENGTH_MAX_LENGTH,
  form: FORM_MAX_LENGTH,
};

export function installCabinet(patient, core, rxnorm) {
  const { db, csrf, requirePermission, saveOnce, stopWithError } = core;
  const { parseId, checkAllowedFields, readText, toPublic } = core;
  const { stopWithFieldError, checkRevision, checkQuery, readPageSize } =
    createRequestChecks(stopWithError);

  // --- Helpers -------------------------------------------------------------

  function checkProductId(value) {
    if (typeof value !== "string" || !/^\d{1,12}$/.test(value)) {
      stopWithFieldError("externalId", "Choose a medicine from the results.");
    }
    return value;
  }

  // Turns an RxNorm problem into a clear answer for the browser.
  async function askRxNorm(request) {
    try {
      return await request();
    } catch (error) {
      if (error instanceof RxNormError) {
        stopWithError(error.status, error.code, error.message);
      }
      throw error;
    }
  }

  async function findMedicine(req, dbSession) {
    const medicine = await db.findOne(
      "CabinetItem",
      { _id: parseId(req.params.itemId), patientId: req.patient._id },
      dbSession,
    );
    if (!medicine) stopWithError(404, "NOT_FOUND", "Medicine not found.");
    return medicine;
  }

  async function addHistory(req, medicine, reason, dbSession, isOldRecord) {
    await db.insert(
      "CabinetRevision",
      {
        patientId: req.patient._id,
        cabinetItemId: medicine._id,
        revisionNumber: medicine.revision,
        actorUserId: isOldRecord ? null : req.actorId,
        snapshot: toPublic(medicine),
        reason,
        legacyBaseline: Boolean(isOldRecord),
      },
      dbSession,
    );
  }

  // Changes a medicine and adds the change to its history.
  async function changeMedicine(req, medicine, changes, reason, dbSession) {
    // Medicines saved before history existed get their first entry now.
    const currentEntry = await db.findOne(
      "CabinetRevision",
      { cabinetItemId: medicine._id, revisionNumber: medicine.revision },
      dbSession,
    );
    if (!currentEntry) {
      const firstReason = "Baseline of item created before Step 22";
      await addHistory(req, medicine, firstReason, dbSession, true);
    }

    const changed = await db.update(
      "CabinetItem",
      {
        _id: medicine._id,
        patientId: req.patient._id,
        revision: medicine.revision,
      },
      changes,
      dbSession,
    );
    if (!changed) stopBecauseChanged();
    await addHistory(req, changed, reason, dbSession);
    return toPublic(changed);
  }

  function stopBecauseChanged() {
    stopWithError(
      409,
      "REVISION_CONFLICT",
      "Someone changed this medicine. Reload it and try again.",
    );
  }

  function checkCanChange(medicine, expectedRevision) {
    if (medicine.status !== "active") {
      stopWithError(
        409,
        "INVALID_TRANSITION",
        "Archived medicines cannot be changed.",
      );
    }
    if (medicine.revision !== expectedRevision) stopBecauseChanged();
  }

  // Sends one page of records, newest first.
  function sendPage(req, res, records, pageSize) {
    const page = records.slice(0, pageSize);
    const last = page.at(-1);
    const nextCursor =
      records.length > pageSize
        ? writeCursor({ id: String(last._id), createdAt: last.createdAt })
        : null;
    res.json({
      data: page.map(toPublic),
      meta: { requestId: req.requestId, limit: pageSize, nextCursor },
    });
  }

  // Continues a list after the last record of the previous page.
  function startAfterCursor(req, filter) {
    if (!req.query.cursor) return;
    try {
      const cursor = readCursor(req.query.cursor);
      const date = new Date(cursor.createdAt);
      if (!Number.isFinite(date.getTime())) throw Error("Invalid date");
      filter.$or = [
        { createdAt: { $lt: date } },
        { createdAt: date, _id: { $lt: parseId(cursor.id) } },
      ];
    } catch {
      stopWithError(400, "INVALID_CURSOR", "Reload the list and try again.");
    }
  }

  // --- Search RxNorm -------------------------------------------------------

  patient.get(
    "/medicine-search",
    requirePermission("cabinet.read"),
    async (req, res) => {
      checkQuery(req, ["q", "form", "type", "cursor", "limit"]);
      const searchText = (req.query.q || "").trim();
      if (
        searchText.length < SEARCH_MIN_LENGTH ||
        searchText.length > SEARCH_MAX_LENGTH
      ) {
        stopWithError(400, "INVALID_QUERY", "Enter 2–100 characters.");
      }
      const { form, type } = req.query;
      if (!isKnownFilter({ form, type })) {
        stopWithError(400, "INVALID_QUERY", "Choose a filter from the list.");
      }
      const pageSize = readPageSize(req, SEARCH_PAGE_MAX);
      const start = readSearchStart(req, { q: searchText, form, type });

      const found = await askRxNorm(() => rxnorm.search(searchText));
      const matches = filterMedicines(found.candidates, { form, type });
      const end = start + pageSize;
      const nextCursor =
        end < matches.length
          ? writeCursor({ q: searchText, form, type, offset: end })
          : null;

      res.json({
        data: { ...found, candidates: matches.slice(start, end) },
        meta: {
          requestId: req.requestId,
          limit: pageSize,
          total: matches.length,
          totalBeforeFilters: found.candidates.length,
          nextCursor,
        },
      });
    },
  );

  // A cursor only works for the search and filters it was made for.
  function readSearchStart(req, { q, form, type }) {
    if (!req.query.cursor) return 0;
    try {
      const cursor = readCursor(req.query.cursor);
      const isSameSearch =
        cursor.q === q && cursor.form === form && cursor.type === type;
      const isValidStart =
        Number.isInteger(cursor.offset) &&
        cursor.offset >= 0 &&
        cursor.offset <= 100000;
      if (isSameSearch && isValidStart) return cursor.offset;
    } catch {
      // An unreadable cursor is handled below.
    }
    return stopWithError(400, "INVALID_CURSOR", "Search again to continue.");
  }

  patient.get(
    "/medicine-search/:externalId",
    requirePermission("cabinet.read"),
    async (req, res) => {
      checkQuery(req);
      const productId = checkProductId(req.params.externalId);
      const medicine = await askRxNorm(() => rxnorm.resolve(productId));

      // The medicine can still be added when RxNorm has no details for it.
      let details = null;
      try {
        details = await rxnorm.details(productId);
      } catch (error) {
        if (!(error instanceof RxNormError)) throw error;
      }
      res.json({
        data: { ...medicine, details },
        meta: { requestId: req.requestId },
      });
    },
  );

  // --- Read the cabinet ----------------------------------------------------

  patient.get(
    "/cabinet-items",
    requirePermission("cabinet.read"),
    async (req, res) => {
      checkQuery(req, ["q", "entryType", "status", "cursor", "limit"]);
      const filter = { patientId: req.patient._id };
      addStatusFilter(filter, req.query.status);

      const { entryType, q } = req.query;
      if (entryType) {
        if (!["manual", "external"].includes(entryType)) {
          stopWithError(400, "INVALID_QUERY", "Unknown entry type.");
        }
        filter.entryType = entryType;
      }
      if (q !== undefined) {
        if (q.length > SEARCH_MAX_LENGTH) {
          stopWithError(400, "INVALID_QUERY", "The search is too long.");
        }
        // Escape special characters, so "(" is searched as a normal letter.
        const safeText = q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.displayName = { $regex: safeText, $options: "i" };
      }

      const pageSize = readPageSize(req);
      startAfterCursor(req, filter);
      const records = await db.findMany("CabinetItem", filter, pageSize + 1);
      sendPage(req, res, records, pageSize);
    },
  );

  function addStatusFilter(filter, status = "active") {
    if (status === "all") {
      filter.status = { $ne: "removed" };
      return;
    }
    if (!LIST_STATUSES.includes(status)) {
      stopWithError(400, "INVALID_QUERY", "Unknown status.");
    }
    if (status === "archived") {
      filter.status = "archived";
      return;
    }
    filter.status = "active";
    // Older medicines have no use status. They count as active.
    filter.usageStatus =
      status === "active" ? { $in: ["active", null] } : status;
  }

  patient.get(
    "/cabinet-items/:itemId",
    requirePermission("cabinet.read"),
    async (req, res) => {
      checkQuery(req);
      const medicine = await findMedicine(req);
      let source = null;
      if (medicine.sourceRecordId) {
        source = await db.findOne("SourceRecord", {
          _id: medicine.sourceRecordId,
        });
      }
      res.json({
        data: { ...toPublic(medicine), source: toPublic(source) },
        meta: { requestId: req.requestId },
      });
    },
  );

  patient.get(
    "/cabinet-items/:itemId/revisions",
    requirePermission("cabinet.read"),
    async (req, res) => {
      checkQuery(req, ["cursor", "limit"]);
      await findMedicine(req);
      const filter = {
        patientId: req.patient._id,
        cabinetItemId: parseId(req.params.itemId),
      };
      const pageSize = readPageSize(req);
      startAfterCursor(req, filter);
      const records = await db.findMany(
        "CabinetRevision",
        filter,
        pageSize + 1,
      );
      sendPage(req, res, records, pageSize);
    },
  );

  // --- Change the cabinet --------------------------------------------------

  patient.post(
    "/cabinet-items",
    csrf,
    requirePermission("cabinet.write"),
    async (req, res) => {
      const input = checkAllowedFields(
        req.body,
        [
          "entryType",
          "displayName",
          "strengthText",
          "form",
          "externalId",
          "reviewed",
        ],
        ["entryType"],
      );
      const fields = { entryType: input.entryType, status: "active" };
      for (const name of ["strengthText", "form"]) {
        if (input[name] !== undefined) {
          fields[name] = readText(input[name], name, maxLengths[name]);
        }
      }

      // "manual" was typed by the person. "external" was chosen from RxNorm.
      if (input.entryType === "manual") {
        checkManualEntry(input);
        fields.displayName = readText(
          input.displayName,
          "displayName",
          NAME_MAX_LENGTH,
        );
      } else if (input.entryType === "external") {
        checkRxNormEntry(input);
      } else {
        stopWithFieldError("entryType", "Choose manual or external.");
      }

      // RxNorm is asked again, so the saved name cannot be faked.
      let rxNormMedicine = null;
      const askBeforeSaving =
        input.entryType === "external"
          ? async () => {
              rxNormMedicine = await askRxNorm(() =>
                rxnorm.resolve(input.externalId),
              );
            }
          : undefined;

      await saveOnce(
        req,
        res,
        "cabinet.write",
        async (dbSession) => {
          if (rxNormMedicine) {
            const source = await saveSource(rxNormMedicine, dbSession);
            fields.displayName = rxNormMedicine.displayName;
            fields.sourceRecordId = source._id;
          }
          const medicine = await db.insert(
            "CabinetItem",
            { ...fields, patientId: req.patient._id },
            dbSession,
          );
          await addHistory(req, medicine, "Created", dbSession);
          return toPublic(medicine);
        },
        201,
        askBeforeSaving,
      );
    },
  );

  function checkManualEntry(input) {
    if (input.externalId !== undefined || input.reviewed !== undefined) {
      stopWithFieldError(
        "entryType",
        "A medicine you typed cannot claim to come from RxNorm.",
      );
    }
  }

  function checkRxNormEntry(input) {
    checkProductId(input.externalId);
    if (input.displayName !== undefined) {
      stopWithFieldError("displayName", "This name comes from RxNorm.");
    }
    if (input.reviewed !== true) {
      stopWithFieldError("reviewed", "Check it against your package first.");
    }
  }

  // Keeps a copy of what RxNorm said, as proof of where the name came from.
  function saveSource(medicine, dbSession) {
    const contentHash = createHash("sha256")
      .update(JSON.stringify(medicine))
      .digest("hex");
    return db.insert(
      "SourceRecord",
      {
        provider: "rxnorm",
        externalId: medicine.externalId,
        sourceUrl: medicine.sourceUrl,
        retrievedAt: new Date(medicine.retrievedAt),
        contentHash,
        snapshot: medicine,
        matchStatus: "selected",
      },
      dbSession,
    );
  }

  patient.patch(
    "/cabinet-items/:itemId",
    csrf,
    requirePermission("cabinet.write"),
    async (req, res) => {
      const editable = ["displayName", "strengthText", "form", "usageStatus"];
      const input = checkAllowedFields(
        req.body,
        ["expectedRevision", "reason", ...editable],
        ["expectedRevision", "reason"],
      );
      checkRevision(input.expectedRevision);
      const reason = readText(input.reason, "reason", REASON_MAX_LENGTH);
      if (editable.every((name) => input[name] === undefined)) {
        stopWithFieldError("displayName", "Change at least one field.");
      }
      const changes = readChanges(input);

      await saveOnce(
        req,
        res,
        "cabinet.write",
        async (dbSession) => {
          const medicine = await findMedicine(req, dbSession);
          const isNewName =
            input.displayName !== undefined &&
            input.displayName !== medicine.displayName;
          if (medicine.entryType === "external" && isNewName) {
            stopWithFieldError(
              "displayName",
              "This name comes from RxNorm. Add another medicine instead.",
            );
          }
          checkCanChange(medicine, input.expectedRevision);
          return changeMedicine(req, medicine, changes, reason, dbSession);
        },
        200,
      );
    },
  );

  function readChanges(input) {
    const changes = {};
    if (input.displayName !== undefined) {
      changes.displayName = readText(
        input.displayName,
        "displayName",
        NAME_MAX_LENGTH,
      );
    }
    for (const name of ["strengthText", "form"]) {
      if (input[name] === undefined) continue;
      // Strength and form may be emptied. The name may not.
      changes[name] =
        input[name] === "" ? "" : readText(input[name], name, maxLengths[name]);
    }
    if (input.usageStatus !== undefined) {
      if (!USE_STATUSES.includes(input.usageStatus)) {
        stopWithFieldError(
          "usageStatus",
          "Choose active, paused or completed.",
        );
      }
      changes.usageStatus = input.usageStatus;
    }
    return changes;
  }

  patient.post(
    "/cabinet-items/:itemId/archive",
    csrf,
    requirePermission("cabinet.write"),
    async (req, res) => {
      const { expectedRevision } = checkAllowedFields(
        req.body,
        ["expectedRevision"],
        ["expectedRevision"],
      );
      checkRevision(expectedRevision);
      await saveOnce(
        req,
        res,
        "cabinet.write",
        async (dbSession) => {
          const medicine = await findMedicine(req, dbSession);
          checkCanChange(medicine, expectedRevision);
          const changes = { status: "archived" };
          return changeMedicine(req, medicine, changes, "Archived", dbSession);
        },
        200,
      );
    },
  );

  // "Removed" medicines disappear from the cabinet, but their record stays,
  // because prescriptions and dose history still point to it.
  patient.delete(
    "/cabinet-items/:itemId",
    csrf,
    requirePermission("cabinet.write"),
    async (req, res) => {
      const { expectedRevision } = checkAllowedFields(
        req.body,
        ["expectedRevision"],
        ["expectedRevision"],
      );
      checkRevision(expectedRevision);
      await saveOnce(
        req,
        res,
        "cabinet.write",
        async (dbSession) => {
          const medicine = await findMedicine(req, dbSession);
          const isRemoved = medicine.status === "removed";
          if (isRemoved || medicine.revision !== expectedRevision) {
            stopBecauseChanged();
          }
          const reason = "Removed from cabinet";
          const changes = { status: "removed" };
          return changeMedicine(req, medicine, changes, reason, dbSession);
        },
        200,
      );
    },
  );
}
