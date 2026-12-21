// A4 Nearby pharmacies: search, save a favourite, and ask someone to collect a
// refill. Owner: Sadat.
//
// Other files: rules.js (limits), overpass.js (asks OpenStreetMap), and
// selection-code.js (the code that goes with every result).
import { createRequestChecks } from "../../core/request-checks.js";
import {
  LISTING_KEPT_MS,
  RADIUS_MAX,
  RADIUS_MIN,
  SELECTION_KEPT_MS,
  isArea,
} from "./rules.js";
import { createSelectionCodes } from "./selection-code.js";

// `tasks` has two functions of B3, because collecting a refill is a task.
export function installPharmacies(patient, core, overpass, tasks) {
  const { db, now, csrf, requirePermission, saveOnce, stopWithError } = core;
  const { parseId, checkAllowedFields, toPublic, sendData } = core;
  const { stopWithFieldError, checkRevision, checkQuery } =
    createRequestChecks(stopWithError);
  const { writeCode, readCode } = createSelectionCodes();

  function stopBecauseChanged() {
    stopWithError(
      409,
      "REVISION_CONFLICT",
      "Refresh the checklist or saved pharmacy and retry.",
    );
  }

  // `record` is a search result or a saved pharmacy.
  function isOutdated(record) {
    const age = now().getTime() - new Date(record.retrievedAt).getTime();
    return age >= LISTING_KEPT_MS;
  }

  // --- Search ----------------------------------------------------------------

  patient.get(
    "/pharmacies",
    requirePermission("stock.read"),
    async (req, res) => {
      const { latitude, longitude, radiusMeters } = readArea(req);
      const { listings, ...source } = await searchOrStop(
        latitude,
        longitude,
        radiusMeters,
      );
      sendData(req, res, {
        ...source,
        listings: listings.map((listing) => ({
          ...listing,
          selectionToken: makeSelection(req, listing, source),
        })),
      });
    },
  );

  function readArea(req) {
    checkQuery(req, ["latitude", "longitude", "radiusMeters"]);
    const { latitude, longitude, radiusMeters } = req.query;
    const isCoordinate = (text) => /^-?\d{1,3}(\.\d{1,8})?$/.test(text);
    const area = {
      latitude: Number(latitude),
      longitude: Number(longitude),
      radiusMeters: Number(radiusMeters),
    };
    const isGood =
      isCoordinate(latitude) &&
      isCoordinate(longitude) &&
      /^\d{1,4}$/.test(radiusMeters) &&
      isArea(area);
    if (!isGood) {
      stopWithError(
        400,
        "INVALID_QUERY",
        `Enter a latitude, longitude and a radius of ${RADIUS_MIN}–${RADIUS_MAX} meters.`,
      );
    }
    return area;
  }

  async function searchOrStop(latitude, longitude, radiusMeters) {
    try {
      return await overpass.search(latitude, longitude, radiusMeters);
    } catch {
      return stopWithError(
        503,
        "OVERPASS_UNAVAILABLE",
        "Pharmacy lookup is unavailable. Retry shortly. Saved preferences are retained.",
      );
    }
  }

  // The code works only for this person and this patient, and for a short time.
  function makeSelection(req, listing, source) {
    // The distance belongs to this search, not to the pharmacy.
    const { distanceMeters: _distance, ...snapshot } = listing;
    return writeCode({
      patient: String(req.patient._id),
      actor: String(req.actorId),
      expiresAt: now().getTime() + SELECTION_KEPT_MS,
      snapshot,
      sourceUrl: source.sourceUrl,
      retrievedAt: source.retrievedAt,
      dataTimestamp: source.dataTimestamp,
    });
  }

  function readSelection(req, { selectionToken, externalPlaceKey }) {
    const selection = readCode(selectionToken);
    const isValid =
      selection &&
      selection.actor === String(req.actorId) &&
      selection.patient === String(req.patient._id) &&
      selection.expiresAt > now().getTime() &&
      selection.snapshot.externalPlaceKey === externalPlaceKey &&
      !isOutdated(selection);
    if (!isValid) {
      stopWithError(
        409,
        "PHARMACY_SELECTION_EXPIRED",
        "Search again and select a current pharmacy listing.",
      );
    }
    return selection;
  }

  // --- The saved pharmacy ----------------------------------------------------

  const describePharmacy = (saved) =>
    saved ? { ...saved, stale: isOutdated(saved) } : null;

  patient.get(
    "/pharmacy-preferences",
    requirePermission("stock.read"),
    async (req, res) => {
      const ofThisPatient = { patientId: req.patient._id };
      const saved = await db.findOne("PharmacyPreference", ofThisPatient);
      sendData(req, res, describePharmacy(toPublic(saved)));
    },
  );

  patient.post(
    "/pharmacy-preferences",
    csrf,
    requirePermission("stock.write"),
    async (req, res) => {
      const names = ["externalPlaceKey", "selectionToken", "expectedRevision"];
      const body = checkAllowedFields(req.body, names, names);
      const isPlaceKey =
        typeof body.externalPlaceKey === "string" &&
        /^(node|way|relation)\/[1-9]\d{0,15}$/.test(body.externalPlaceKey);
      if (!isPlaceKey) {
        stopWithFieldError("externalPlaceKey", "Choose a returned pharmacy.");
      }
      checkRevision(body.expectedRevision, "expectedRevision", true);
      await saveOnce(
        req,
        res,
        "stock.write",
        (dbSession) => savePharmacy(req, body, dbSession),
        201,
        undefined,
        // When the same save is sent again later, the pharmacy may be outdated
        // by then. So this is decided at the moment of answering.
        describePharmacy,
      );
    },
  );

  // Every patient has one saved pharmacy. A new one replaces it.
  async function savePharmacy(req, body, dbSession) {
    const selection = readSelection(req, body);
    const ofThisPatient = { patientId: req.patient._id };
    const old = await db.findOne(
      "PharmacyPreference",
      ofThisPatient,
      dbSession,
    );
    if (body.expectedRevision !== (old?.revision ?? null)) {
      stopBecauseChanged();
    }
    const values = {
      externalPlaceKey: body.externalPlaceKey,
      listingSnapshot: selection.snapshot,
      retrievedAt: selection.retrievedAt,
      dataTimestamp: selection.dataTimestamp,
      sourceUrl: selection.sourceUrl,
      savedByUserId: req.actorId,
    };
    const saved = old
      ? await db.update(
          "PharmacyPreference",
          { ...ofThisPatient, revision: old.revision },
          values,
          dbSession,
        )
      : await db.insert(
          "PharmacyPreference",
          { ...ofThisPatient, ...values },
          dbSession,
        );
    if (!saved) stopBecauseChanged();
    return toPublic(saved);
  }

  // --- Ask someone to collect ------------------------------------------------

  const collectPermissions = ["stock.write", "task.write"];

  patient.post(
    "/refill-lists/:listId/collection-task",
    csrf,
    requirePermission(collectPermissions),
    async (req, res) => {
      const names = ["expectedRevision", "assigneeUserId"];
      const allowed = [
        ...names,
        "pharmacyPreferenceId",
        "expectedPharmacyRevision",
        "dueAtUTC",
      ];
      const body = checkAllowedFields(req.body, allowed, names);
      checkRevision(body.expectedRevision);
      const request = {
        listId: parseId(req.params.listId),
        assigneeUserId: parseId(body.assigneeUserId),
        pharmacyId: readPharmacyId(body),
        dueAtUTC:
          body.dueAtUTC === undefined
            ? undefined
            : tasks.readDueDate(body.dueAtUTC),
      };
      await saveOnce(req, res, collectPermissions, (dbSession) =>
        createCollectionTask(req, request, dbSession),
      );
    },
  );

  // A pharmacy is optional, but it always comes with its revision.
  function readPharmacyId({ pharmacyPreferenceId, expectedPharmacyRevision }) {
    if (pharmacyPreferenceId === undefined) {
      if (expectedPharmacyRevision !== undefined) {
        stopWithFieldError("pharmacyPreferenceId", "Choose a saved pharmacy.");
      }
      return null;
    }
    checkRevision(expectedPharmacyRevision, "expectedPharmacyRevision");
    return parseId(pharmacyPreferenceId);
  }

  async function createCollectionTask(req, request, dbSession) {
    const listKey = { _id: request.listId, patientId: req.patient._id };
    const list = await db.findOne("RefillList", listKey, dbSession);
    checkList(list, req.body.expectedRevision);

    const place = request.pharmacyId
      ? await findPickupPlace(req, request.pharmacyId, dbSession)
      : {};
    const task = await tasks.createTask(
      req,
      {
        assigneeUserId: request.assigneeUserId,
        dueAtUTC: request.dueAtUTC,
        type: "refill",
        title: "Collect a refill",
        description:
          "Coordinate the linked refill checklist with the patient owner. Confirm pickup details directly.",
        refillListId: list._id,
        ...place,
      },
      undefined,
      dbSession,
    );
    const changed = await db.update(
      "RefillList",
      { ...listKey, revision: list.revision },
      { collectionTaskId: parseId(task.id) },
      dbSession,
    );
    if (!changed) stopBecauseChanged();
    return {
      task,
      refillListId: String(changed._id),
      refillListRevision: changed.revision,
    };
  }

  function checkList(list, expectedRevision) {
    if (!list) {
      stopWithError(404, "NOT_FOUND", "Refill checklist not found.");
    }
    if (list.collectionTaskId) {
      stopWithError(
        409,
        "COLLECTION_TASK_EXISTS",
        "This checklist already has a collection task.",
      );
    }
    if (list.status !== "open") {
      stopWithError(409, "REFILL_LIST_CLOSED", "Choose an open checklist.");
    }
    if (list.revision !== expectedRevision) stopBecauseChanged();
  }

  // The task gets a copy of the pharmacy. The person who collects may not have
  // the right to open the stock page.
  async function findPickupPlace(req, pharmacyId, dbSession) {
    const saved = await db.findOne(
      "PharmacyPreference",
      { _id: pharmacyId, patientId: req.patient._id },
      dbSession,
    );
    if (!saved) stopWithError(404, "NOT_FOUND", "Saved pharmacy not found.");
    if (saved.revision !== req.body.expectedPharmacyRevision) {
      stopBecauseChanged();
    }
    if (isOutdated(saved)) {
      stopWithError(
        409,
        "PHARMACY_LISTING_STALE",
        "Search again and save a fresh listing before assigning collection.",
      );
    }
    return {
      pharmacyPreferenceId: saved._id,
      pharmacySnapshot: {
        ...saved.listingSnapshot,
        sourceUrl: saved.sourceUrl,
        retrievedAt: saved.retrievedAt,
        dataTimestamp: saved.dataTimestamp,
      },
    };
  }
}
