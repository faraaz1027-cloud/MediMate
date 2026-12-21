// B2 Label information: find an FDA label, save the one that matches, and keep
// a private note beside it. Owner: Faraaz.
import {
  createRequestChecks,
  readCursor,
  writeCursor,
} from "../../core/request-checks.js";
import { OpenFDAError, labelIdValid } from "./openfda.js";

const NOTE_MAX_LENGTH = 2000;
const LABELS_PER_PAGE = 5; // openFDA is asked for five labels at a time.
const LAST_LABEL_START = 100;

export function installLabelInfo(patient, core, openfda) {
  const { db, csrf, now, requirePermission, saveOnce, stopWithError } = core;
  const { parseId, checkAllowedFields, toPublic, sendData } = core;
  const { stopWithFieldError, checkRevision, checkQuery } =
    createRequestChecks(stopWithError);

  // --- Helpers -------------------------------------------------------------

  async function askOpenFda(request) {
    try {
      return await request();
    } catch (error) {
      if (error instanceof OpenFDAError) {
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

  async function findActiveMedicine(req, dbSession) {
    const medicine = await findMedicine(req, dbSession);
    if (medicine.status !== "active") {
      stopWithError(409, "INVALID_STATE", "Archived medicines are read-only.");
    }
    return medicine;
  }

  // The RxNorm number of a medicine, or null when the person typed it.
  async function findProductId(medicine, dbSession) {
    if (medicine.entryType !== "external") return null;
    const source = await db.findOne(
      "SourceRecord",
      {
        _id: medicine.sourceRecordId,
        provider: "rxnorm",
        matchStatus: "selected",
      },
      dbSession,
    );
    const isValid = /^\d{1,12}$/.test(source?.externalId || "");
    return isValid ? source.externalId : null;
  }

  // Remembers what the medicine looked like when the label was chosen.
  function describeMedicine(medicine, productId) {
    return {
      cabinetItemId: String(medicine._id),
      displayName: medicine.displayName,
      strengthText: medicine.strengthText || "",
      form: medicine.form || "",
      revision: medicine.revision,
      rxcui: productId,
    };
  }

  function cardFilter(req) {
    return {
      patientId: req.patient._id,
      cabinetItemId: parseId(req.params.itemId),
    };
  }

  // The saved card as the browser sees it.
  async function showCard(card, medicine, dbSession) {
    if (!card) {
      return {
        availability: "unavailable",
        reason: "not_selected",
        revision: null,
        personalNote: "",
        selectedPassages: [],
        evidenceRefs: [],
        source: null,
        itemChanged: false,
      };
    }
    const source = card.sourceRecordId
      ? await db.findOne(
          "SourceRecord",
          { _id: card.sourceRecordId, provider: "openfda" },
          dbSession,
        )
      : null;
    if (card.availability === "available" && !source) {
      stopWithError(
        503,
        "SOURCE_RECORD_UNAVAILABLE",
        "The source of this label is missing, so its text is hidden.",
      );
    }
    return {
      ...toPublic(card),
      itemChanged: card.itemSnapshot?.revision !== medicine.revision,
      source: toPublic(source),
      evidenceRefs: card.selectedPassages.map((passage) => ({
        sourceRecordId: String(card.sourceRecordId),
        passageKey: passage.key,
        index: passage.index,
        text: passage.text,
      })),
    };
  }

  // Creates the card, or changes it when it exists already.
  async function saveCard(req, oldCard, changes, firstValues, dbSession) {
    const card = oldCard
      ? await db.update(
          "MedicineCard",
          { _id: oldCard._id, revision: oldCard.revision },
          changes,
          dbSession,
        )
      : await db.insert(
          "MedicineCard",
          { ...cardFilter(req), ...firstValues, ...changes },
          dbSession,
        );
    if (!card) stopBecauseCardChanged();
    return card;
  }

  function stopBecauseCardChanged() {
    stopWithError(
      409,
      "REVISION_CONFLICT",
      "This label page changed. Reload it and try again.",
    );
  }

  async function findCard(req, expectedRevision, dbSession) {
    const card = await db.findOne("MedicineCard", cardFilter(req), dbSession);
    if ((card?.revision ?? null) !== expectedRevision) stopBecauseCardChanged();
    return card;
  }

  // --- Find labels ---------------------------------------------------------

  patient.get(
    "/cabinet-items/:itemId/label-candidates",
    requirePermission("cabinet.read"),
    async (req, res) => {
      checkQuery(req, ["cursor", "refresh"]);
      const { cursor, refresh } = req.query;
      if (refresh !== undefined && refresh !== "true") {
        stopWithError(400, "INVALID_QUERY", "Use refresh=true or omit it.");
      }
      const medicine = await findActiveMedicine(req);
      const productId = await findProductId(medicine);
      const start = cursor ? readLabelStart(cursor, medicine, productId) : 0;

      // A name alone is not enough to pick a label safely.
      if (!productId) {
        const answer = {
          availability: "unavailable",
          reason: "unverified_identity",
          itemRevision: medicine.revision,
          candidates: [],
        };
        sendData(req, res, answer, 200, { nextCursor: null });
        return;
      }

      const found = await askOpenFda(() =>
        openfda.search(productId, start, refresh === "true"),
      );
      const hasLabels = found.candidates.length > 0;
      const nextCursor =
        found.nextOffset === null
          ? null
          : writeCursor({
              rxcui: productId,
              revision: medicine.revision,
              offset: found.nextOffset,
            });
      const answer = {
        availability: hasLabels ? "candidates" : "unavailable",
        reason: hasLabels ? null : "no_matching_label",
        itemRevision: medicine.revision,
        rxcui: productId,
        ...found,
      };
      sendData(req, res, answer, 200, { nextCursor });
    },
  );

  function readLabelStart(text, medicine, productId) {
    try {
      const cursor = readCursor(text);
      const isSameMedicine =
        cursor.rxcui === productId && cursor.revision === medicine.revision;
      const isValidStart =
        Number.isInteger(cursor.offset) &&
        cursor.offset >= LABELS_PER_PAGE &&
        cursor.offset <= LAST_LABEL_START &&
        cursor.offset % LABELS_PER_PAGE === 0;
      if (isSameMedicine && isValidStart) return cursor.offset;
    } catch {
      // An unreadable cursor is handled below.
    }
    return stopWithError(400, "INVALID_CURSOR", "Load the labels again.");
  }

  // --- Saved label ---------------------------------------------------------

  patient.get(
    "/cabinet-items/:itemId/information-card",
    requirePermission("cabinet.read"),
    async (req, res) => {
      checkQuery(req);
      const medicine = await findMedicine(req);
      const card = await db.findOne("MedicineCard", cardFilter(req));
      sendData(req, res, await showCard(card, medicine));
    },
  );

  // Saves the chosen label. A selectedLabelId of null removes it.
  patient.put(
    "/cabinet-items/:itemId/information-card",
    csrf,
    requirePermission("cabinet.write"),
    async (req, res) => {
      const input = checkAllowedFields(
        req.body,
        [
          "selectedLabelId",
          "expectedRevision",
          "expectedCabinetRevision",
          "applicabilityConfirmed",
          "expectedContentHash",
        ],
        ["selectedLabelId", "expectedRevision", "expectedCabinetRevision"],
      );
      checkRevision(input.expectedRevision, "expectedRevision", true);
      checkRevision(input.expectedCabinetRevision, "expectedCabinetRevision");
      const isSaving = input.selectedLabelId !== null;
      if (isSaving) checkChosenLabel(input);

      let label = null;
      let checkedProductId = null;
      async function loadLabelBeforeSaving() {
        const medicine = await findActiveMedicine(req);
        checkedProductId = await findProductId(medicine);
        label = await loadChosenLabel(input, medicine, checkedProductId);
      }

      await saveOnce(
        req,
        res,
        "cabinet.write",
        async (dbSession) => {
          // Never treat a label that did not load as "remove the label".
          if (isSaving && !label) stopBecauseSourceChanged();
          const medicine = await findActiveMedicine(req, dbSession);
          const productId = await findProductId(medicine, dbSession);
          const isSameMedicine =
            medicine.revision === input.expectedCabinetRevision &&
            (!label || productId === checkedProductId);
          if (!isSameMedicine) stopBecauseSourceChanged();

          await db.fence("CabinetItem", { _id: medicine._id }, dbSession);
          const oldCard = await findCard(
            req,
            input.expectedRevision,
            dbSession,
          );
          const source = label ? await saveSource(label, dbSession) : null;
          const changes = {
            availability: label ? "available" : "unavailable",
            reason: label ? "" : "not_selected",
            sourceRecordId: source?._id || null,
            selectedPassages: label?.passages || [],
            itemSnapshot: describeMedicine(medicine, productId),
            applicabilityConfirmedBy: label ? req.actorId : null,
            applicabilityConfirmedAt: label ? now() : null,
            revisedAt: now(),
          };
          const card = await saveCard(
            req,
            oldCard,
            changes,
            { personalNote: "" },
            dbSession,
          );
          return showCard(card, medicine, dbSession);
        },
        200,
        isSaving ? loadLabelBeforeSaving : undefined,
      );
    },
  );

  function stopBecauseSourceChanged() {
    stopWithError(
      409,
      "SOURCE_CHANGED",
      "The medicine or label changed. Check the label again before saving.",
    );
  }

  function checkChosenLabel(input) {
    if (!labelIdValid(input.selectedLabelId)) {
      stopWithFieldError("selectedLabelId", "Choose a label from the list.");
    }
    if (input.applicabilityConfirmed !== true) {
      stopWithFieldError(
        "applicabilityConfirmed",
        "Check the label against your package first.",
      );
    }
    const hash = input.expectedContentHash;
    if (typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash)) {
      stopWithFieldError("expectedContentHash", "Open the label first.");
    }
  }

  // Loads the label again, to be sure it is the one the person looked at.
  async function loadChosenLabel(input, medicine, productId) {
    if (!productId) {
      stopWithFieldError(
        "selectedLabelId",
        "Labels need a medicine chosen from the search list.",
      );
    }
    if (medicine.revision !== input.expectedCabinetRevision) {
      stopBecauseSourceChanged();
    }
    const label = await askOpenFda(() =>
      openfda.resolve(input.selectedLabelId, productId),
    );
    if (!label) {
      stopWithFieldError(
        "selectedLabelId",
        "This label does not match the medicine. Choose another one.",
      );
    }
    if (label.contentHash !== input.expectedContentHash) {
      stopBecauseSourceChanged();
    }
    return label;
  }

  function saveSource(label, dbSession) {
    return db.insert(
      "SourceRecord",
      {
        provider: "openfda",
        externalId: label.labelId,
        sourceUrl: label.sourceUrl,
        sourceVersion: label.version,
        retrievedAt: label.retrievedAt,
        contentHash: label.contentHash,
        snapshot: label,
        matchStatus: "selected",
      },
      dbSession,
    );
  }

  // --- Personal note -------------------------------------------------------

  patient.patch(
    "/cabinet-items/:itemId/information-card/note",
    csrf,
    requirePermission("cabinet.write"),
    async (req, res) => {
      const input = checkAllowedFields(
        req.body,
        ["expectedRevision", "personalNote"],
        ["expectedRevision", "personalNote"],
      );
      checkRevision(input.expectedRevision, "expectedRevision", true);
      const note = input.personalNote;
      if (typeof note !== "string" || note.length > NOTE_MAX_LENGTH) {
        stopWithFieldError(
          "personalNote",
          `Use at most ${NOTE_MAX_LENGTH} characters.`,
        );
      }

      await saveOnce(
        req,
        res,
        "cabinet.write",
        async (dbSession) => {
          const medicine = await findActiveMedicine(req, dbSession);
          await db.fence("CabinetItem", { _id: medicine._id }, dbSession);
          const oldCard = await findCard(
            req,
            input.expectedRevision,
            dbSession,
          );
          const productId = await findProductId(medicine, dbSession);
          const firstValues = {
            availability: "unavailable",
            reason: "not_selected",
            selectedPassages: [],
            itemSnapshot: describeMedicine(medicine, productId),
          };
          const changes = { personalNote: note, revisedAt: now() };
          const card = await saveCard(
            req,
            oldCard,
            changes,
            firstValues,
            dbSession,
          );
          return showCard(card, medicine, dbSession);
        },
        200,
      );
    },
  );
}
