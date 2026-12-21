// B3 Ingredient check: confirm the ingredients of each medicine, compare
// medicines, and keep the results. Owner: Faraaz.
import { createHash } from "node:crypto";
import { createRequestChecks } from "../../core/request-checks.js";
import { RxNormError } from "../cabinet/rxnorm.js";
import { createMedicineFacts } from "./medicine-facts.js";
import {
  CHECKS_PER_PAGE,
  MEDICINES_MAX,
  MEDICINES_MIN,
  NOTE_MAX_LENGTH,
  RECENT_CHECKS,
  RESULTS,
  decideResult,
  findSharedIngredients,
  keepNewestPerGroup,
} from "./rules.js";

const MEBIBYTE = 1024 * 1024;

export function installIngredientCheck(patient, core, rxnorm) {
  const { db, csrf, now, requirePermission, saveOnce, stopWithError } = core;
  const { parseId, checkAllowedFields, toPublic, sendData } = core;
  const { stopWithFieldError, checkRevision, checkQuery } =
    createRequestChecks(stopWithError);
  const { findProductId, collectFacts } = createMedicineFacts(db);

  // --- Helpers -------------------------------------------------------------

  function stopBecauseChanged() {
    stopWithError(
      409,
      "REVISION_CONFLICT",
      "The medicine or its ingredients changed. Check again.",
    );
  }

  async function findMedicine(req, medicineId, dbSession) {
    const medicine = await db.findOne(
      "CabinetItem",
      { _id: parseId(medicineId), patientId: req.patient._id },
      dbSession,
    );
    if (!medicine) stopWithError(404, "NOT_FOUND", "Medicine not found.");
    return medicine;
  }

  function confirmationFilter(req) {
    return {
      patientId: req.patient._id,
      cabinetItemId: parseId(req.params.itemId),
    };
  }

  async function askRxNorm(productId) {
    try {
      const product = await rxnorm.resolve(productId);
      const found = await rxnorm.ingredients(productId);
      return { product, found };
    } catch (error) {
      if (error instanceof RxNormError) {
        stopWithError(error.status, error.code, error.message);
      }
      throw error;
    }
  }

  // Asks RxNorm which ingredients a medicine has.
  async function loadIngredients(req) {
    const medicine = await findMedicine(req, req.params.itemId);
    const productId = await findProductId(medicine);
    if (medicine.status !== "active" || !productId) {
      stopWithError(
        422,
        "INGREDIENTS_UNAVAILABLE",
        "This medicine has no ingredient list. It was not chosen from RxNorm.",
      );
    }
    const { product, found } = await askRxNorm(productId);
    if (found.ingredients.length === 0) {
      stopWithError(
        422,
        "INGREDIENTS_UNAVAILABLE",
        "RxNorm does not list the ingredients of this medicine.",
      );
    }
    const contentHash = createHash("sha256")
      .update(
        JSON.stringify({
          productId,
          ingredients: found.ingredients,
          productName: product.displayName,
        }),
      )
      .digest("hex");
    const saved = await db.findOne(
      "IngredientConfirmation",
      confirmationFilter(req),
    );
    return {
      cabinetItem: toPublic(medicine),
      product,
      ...found,
      contentHash,
      confirmationRevision: saved?.revision ?? null,
    };
  }

  // --- Medicines that can be checked ---------------------------------------

  // Active medicines, with what is known about each one. Also used by B4 Ask.
  patient.get(
    "/medicine-facts",
    requirePermission("cabinet.read"),
    async (req, res) => {
      checkQuery(req);
      const medicines = await db.findMany(
        "CabinetItem",
        { patientId: req.patient._id, status: "active" },
        100,
      );
      const facts = await Promise.all(
        medicines.map((medicine) => collectFacts(medicine)),
      );
      const answer = facts.map(({ medicine, productId, ...known }) => ({
        id: String(medicine._id),
        displayName: medicine.displayName,
        strengthText: medicine.strengthText || "",
        form: medicine.form || "",
        hasIngredientSource: Boolean(productId),
        ingredients:
          known.ingredients?.confirmation.ingredients.map(
            (ingredient) => ingredient.displayName,
          ) || null,
        hasLabel: Boolean(known.label && !known.label.isSourceMissing),
      }));
      sendData(req, res, answer);
    },
  );

  // --- Confirm ingredients -------------------------------------------------

  patient.get(
    "/cabinet-items/:itemId/ingredient-candidates",
    requirePermission("cabinet.read"),
    async (req, res) => sendData(req, res, await loadIngredients(req)),
  );

  patient.get(
    "/cabinet-items/:itemId/ingredient-confirmation",
    requirePermission("cabinet.read"),
    async (req, res) => {
      const medicine = await findMedicine(req, req.params.itemId);
      const saved = await db.findOne(
        "IngredientConfirmation",
        confirmationFilter(req),
      );
      const isChanged = saved && saved.cabinetRevision !== medicine.revision;
      sendData(req, res, {
        confirmation: toPublic(saved),
        itemChanged: Boolean(isChanged),
      });
    },
  );

  patient.put(
    "/cabinet-items/:itemId/ingredient-confirmation",
    csrf,
    requirePermission("cabinet.write"),
    async (req, res) => {
      const fields = [
        "expectedRevision",
        "expectedCabinetRevision",
        "expectedContentHash",
        "reviewed",
      ];
      const input = checkAllowedFields(req.body, fields, fields);
      checkRevision(input.expectedRevision, "expectedRevision", true);
      checkRevision(input.expectedCabinetRevision, "expectedCabinetRevision");
      const hasHash = /^[a-f0-9]{64}$/.test(input.expectedContentHash);
      if (input.reviewed !== true || !hasHash) {
        stopWithFieldError(
          "reviewed",
          "Check the ingredients against your package first.",
        );
      }

      // RxNorm is asked again, to be sure nothing changed since the person
      // looked at the list.
      let loaded = null;
      async function loadBeforeSaving() {
        loaded = await loadIngredients(req);
        const isSame =
          loaded.contentHash === input.expectedContentHash &&
          loaded.cabinetItem.revision === input.expectedCabinetRevision;
        if (!isSame) stopBecauseChanged();
      }

      await saveOnce(
        req,
        res,
        "cabinet.write",
        (dbSession) => saveConfirmation(req, input, loaded, dbSession),
        200,
        loadBeforeSaving,
      );
    },
  );

  async function saveConfirmation(req, input, loaded, dbSession) {
    const medicine = await findMedicine(req, req.params.itemId, dbSession);
    const filter = confirmationFilter(req);
    const old = await db.findOne("IngredientConfirmation", filter, dbSession);
    const isSame =
      medicine.status === "active" &&
      medicine.revision === input.expectedCabinetRevision &&
      (old?.revision ?? null) === input.expectedRevision &&
      String(medicine.sourceRecordId) === loaded.cabinetItem.sourceRecordId;
    if (!isSame) stopBecauseChanged();

    await db.fence(
      "CabinetItem",
      {
        _id: medicine._id,
        patientId: req.patient._id,
        revision: medicine.revision,
      },
      dbSession,
    );
    const source = await db.insert(
      "SourceRecord",
      {
        provider: loaded.provider,
        externalId: loaded.externalId,
        sourceUrl: loaded.sourceUrl,
        retrievedAt: loaded.retrievedAt,
        contentHash: loaded.contentHash,
        snapshot: { product: loaded.product, ingredients: loaded.ingredients },
        matchStatus: "confirmed",
      },
      dbSession,
    );
    const values = {
      ...filter,
      cabinetRevision: medicine.revision,
      productId: loaded.externalId,
      sourceRecordId: source._id,
      ingredients: loaded.ingredients,
      confirmedBy: req.actorId,
      confirmedAt: now(),
    };
    const saved = old
      ? await db.update(
          "IngredientConfirmation",
          { _id: old._id, revision: old.revision },
          values,
          dbSession,
        )
      : await db.insert("IngredientConfirmation", values, dbSession);
    return toPublic(saved);
  }

  // --- Compare medicines ---------------------------------------------------

  patient.post(
    "/ingredient-reviews",
    csrf,
    requirePermission("cabinet.write"),
    async (req, res) => {
      const { cabinetItemIds } = checkAllowedFields(
        req.body,
        ["cabinetItemIds"],
        ["cabinetItemIds"],
      );
      const isValid =
        Array.isArray(cabinetItemIds) &&
        cabinetItemIds.length >= MEDICINES_MIN &&
        cabinetItemIds.length <= MEDICINES_MAX &&
        new Set(cabinetItemIds).size === cabinetItemIds.length;
      if (!isValid) {
        stopWithFieldError(
          "cabinetItemIds",
          `Choose ${MEDICINES_MIN}–${MEDICINES_MAX} different medicines.`,
        );
      }
      cabinetItemIds.forEach(parseId);

      await saveOnce(req, res, "cabinet.write", async (dbSession) => {
        const snapshots = [];
        const evidence = [];
        for (const medicineId of cabinetItemIds) {
          const checked = await checkOneMedicine(req, medicineId, dbSession);
          snapshots.push(checked.snapshot);
          evidence.push(...checked.evidence);
        }
        if (Buffer.byteLength(JSON.stringify(evidence)) > MEBIBYTE) {
          stopWithFieldError(
            "cabinetItemIds",
            "These labels are too long together. Compare fewer medicines.",
          );
        }
        const overlaps = findSharedIngredients(snapshots);
        const check = await db.insert(
          "IngredientReview",
          {
            patientId: req.patient._id,
            cabinetItemIds: cabinetItemIds.map(parseId),
            ingredientSnapshots: snapshots,
            evidenceRefs: evidence,
            overlaps,
            result: decideResult(snapshots, overlaps),
          },
          dbSession,
        );
        return toPublic(check);
      });
    },
  );

  // Copies what is known about one medicine, so an old check never changes.
  async function checkOneMedicine(req, medicineId, dbSession) {
    const medicine = await findMedicine(req, medicineId, dbSession);
    await db.fence(
      "CabinetItem",
      { _id: medicine._id, patientId: req.patient._id },
      dbSession,
    );
    const { ingredients, label } = await collectFacts(medicine, dbSession);

    const snapshot = {
      cabinetItemId: String(medicine._id),
      revision: medicine.revision,
      displayName: medicine.displayName,
      strengthText: medicine.strengthText || "",
      form: medicine.form || "",
      ingredients: ingredients?.confirmation.ingredients || [],
      reason: ingredients
        ? null
        : "ingredient_confirmation_missing_or_outdated",
    };

    const evidence = [];
    if (ingredients) {
      const { confirmation, source } = ingredients;
      await db.fence(
        "IngredientConfirmation",
        { _id: confirmation._id, revision: confirmation.revision },
        dbSession,
      );
      evidence.push({
        cabinetItemId: medicineId,
        kind: "ingredient_identity",
        source: toPublic(source),
        confirmedBy: String(confirmation.confirmedBy),
        confirmedAt: confirmation.confirmedAt,
      });
    }
    evidence.push(describeLabel(medicineId, label));
    return { snapshot, evidence };
  }

  function describeLabel(medicineId, label) {
    if (!label || label.isSourceMissing) {
      return {
        cabinetItemId: medicineId,
        kind: "label_unavailable",
        reason: "No matching label is saved for this medicine.",
      };
    }
    const { card, source } = label;
    return {
      cabinetItemId: medicineId,
      kind: "label_passages",
      source: {
        id: String(source._id),
        provider: source.provider,
        externalId: source.externalId,
        setId: source.snapshot?.setId,
        sourceUrl: source.sourceUrl,
        retrievedAt: source.retrievedAt,
        contentHash: source.contentHash,
        sourceVersion: source.sourceVersion,
      },
      passages: card.selectedPassages,
      applicabilityConfirmedAt: card.applicabilityConfirmedAt,
    };
  }

  // --- Read saved checks ---------------------------------------------------

  // A list only needs a few facts. The full evidence loads when one is opened.
  function summarize(check) {
    return {
      id: String(check._id),
      result: check.result,
      medicineNames: check.ingredientSnapshots.map((item) => item.displayName),
      createdAt: check.createdAt,
      acknowledgedAt: check.acknowledgedAt || null,
    };
  }

  // Newest first. One extra record shows whether there is another page.
  function listChecks(filter, limit) {
    return db.findMany("IngredientReview", filter, limit, undefined, {
      _id: -1,
    });
  }

  // view=recent gives the newest check of each group of medicines.
  // Without it, the full history is sent, 20 at a time.
  patient.get(
    "/ingredient-reviews",
    requirePermission("cabinet.read"),
    async (req, res) => {
      checkQuery(req, ["view", "result", "before", "cursor"]);
      const { view, result, cursor } = req.query;
      const before = req.query.before || cursor;
      const filter = { patientId: req.patient._id };

      if (view === "recent") {
        const recent = keepNewestPerGroup(
          await listChecks(filter, 50),
          RECENT_CHECKS,
        );
        sendData(req, res, { reviews: recent.map(summarize), next: null });
        return;
      }
      if (view !== undefined) {
        stopWithError(400, "INVALID_QUERY", "Unknown view.");
      }

      if (result) {
        if (!Object.values(RESULTS).includes(result)) {
          stopWithError(400, "INVALID_QUERY", "Unknown result.");
        }
        filter.result = result;
      }
      if (before) filter._id = { $lt: parseId(before) };
      const checks = await listChecks(filter, CHECKS_PER_PAGE + 1);
      const page = checks.slice(0, CHECKS_PER_PAGE);
      const hasMore = checks.length > CHECKS_PER_PAGE;
      const next = hasMore ? String(page.at(-1)._id) : null;
      const answer = { reviews: page.map(summarize), next };
      sendData(req, res, answer, 200, { nextCursor: next });
    },
  );

  patient.get(
    "/ingredient-reviews/:reviewId",
    requirePermission("cabinet.read"),
    async (req, res) => {
      const check = await findCheck(req);
      const changes = await Promise.all(
        check.ingredientSnapshots.map((snapshot) => hasChanged(req, snapshot)),
      );
      sendData(req, res, {
        ...toPublic(check),
        itemsChanged: changes.some(Boolean),
      });
    },
  );

  async function hasChanged(req, snapshot) {
    const medicine = await db.findOne("CabinetItem", {
      _id: parseId(snapshot.cabinetItemId),
      patientId: req.patient._id,
    });
    return (
      medicine?.status !== "active" || medicine.revision !== snapshot.revision
    );
  }

  async function findCheck(req, dbSession) {
    const check = await db.findOne(
      "IngredientReview",
      { _id: parseId(req.params.reviewId), patientId: req.patient._id },
      dbSession,
    );
    if (!check) stopWithError(404, "NOT_FOUND", "Check not found.");
    return check;
  }

  patient.post(
    "/ingredient-reviews/:reviewId/acknowledge",
    csrf,
    requirePermission("cabinet.write"),
    async (req, res) => {
      const { expectedRevision, note = "" } = checkAllowedFields(
        req.body,
        ["expectedRevision", "note"],
        ["expectedRevision"],
      );
      checkRevision(expectedRevision);
      if (typeof note !== "string" || note.length > NOTE_MAX_LENGTH) {
        stopWithFieldError(
          "note",
          `Use at most ${NOTE_MAX_LENGTH} characters.`,
        );
      }
      await saveOnce(
        req,
        res,
        "cabinet.write",
        async (dbSession) => {
          const check = await findCheck(req, dbSession);
          if (check.revision !== expectedRevision || check.acknowledgedAt) {
            stopBecauseChanged();
          }
          const reviewed = await db.update(
            "IngredientReview",
            { _id: check._id, revision: check.revision },
            {
              acknowledgedAt: now(),
              acknowledgedBy: req.actorId,
              note: note.trim(),
            },
            dbSession,
          );
          return toPublic(reviewed);
        },
        200,
      );
    },
  );
}
