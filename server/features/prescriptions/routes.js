// A1 Prescriptions: save a draft, check it, confirm it, and keep old versions.
// Owner: Sadat. Limits and the reading of the form are in rules.js.
//
// A prescription has versions. A draft can be changed. A confirmed version never
// changes, because schedules and reports point to it. Changing it later means a
// new draft, which replaces it after it is confirmed.
import mongoose from "mongoose";
import { createPageFinder } from "../../core/pages.js";
import { createRequestChecks } from "../../core/request-checks.js";
import {
  CORRECTIONS_MAX_LENGTH,
  LINE_FIELDS,
  LIST_STATUSES,
  MEDICINES_MAX,
  createPrescriptionReader,
} from "./rules.js";

export function installPrescriptions(patient, core) {
  const { db, now, csrf, requirePermission, saveOnce, stopWithError } = core;
  const { checkAccess, parseId, checkAllowedFields, toPublic, sendData } = core;
  const { stopWithFieldError, checkRevision, checkQuery } =
    createRequestChecks(stopWithError);
  const findPage = createPageFinder(core);
  const {
    readTitle,
    readLines,
    readImageDetails,
    checkComplete,
    checkAllTicked,
  } = createPrescriptionReader(core, stopWithFieldError);

  // --- Find ------------------------------------------------------------------

  async function findPrescription(req, dbSession) {
    const prescription = await db.findOne(
      "Prescription",
      { _id: parseId(req.params.prescriptionId), patientId: req.patient._id },
      dbSession,
    );
    if (!prescription) stopWithError(404, "NOT_FOUND", "Record not found.");
    return prescription;
  }

  async function findActivePrescription(req, dbSession) {
    const prescription = await findPrescription(req, dbSession);
    if (prescription.status !== "active") {
      stopBecauseNotPossible("Archived prescriptions cannot be changed.");
    }
    return prescription;
  }

  async function findVersion(req, versionId, dbSession) {
    const version = await db.findOne(
      "PrescriptionVersion",
      {
        _id: parseId(String(versionId)),
        prescriptionId: parseId(req.params.prescriptionId),
        patientId: req.patient._id,
      },
      dbSession,
    );
    if (!version) stopWithError(404, "NOT_FOUND", "Version not found.");
    return version;
  }

  // Finds the draft in the address, and checks that it is the open one.
  async function findOpenDraft(req, prescription, message, dbSession) {
    const version = await findVersion(req, req.params.versionId, dbSession);
    const isOpenDraft =
      version.status === "draft" &&
      String(prescription.draftVersionId) === String(version._id);
    if (!isOpenDraft) stopBecauseNotPossible(message);
    return version;
  }

  // A version together with its medicines, for the browser.
  async function describeVersion(version, dbSession) {
    const lines = await db.findMany(
      "PrescriptionInstruction",
      { patientId: version.patientId, prescriptionVersionId: version._id },
      MEDICINES_MAX + 1,
      dbSession,
    );
    lines.sort((first, second) => first.lineNumber - second.lineNumber);
    return { ...toPublic(version), instructions: lines.map(toPublic) };
  }

  function stopBecauseNotPossible(message) {
    stopWithError(409, "INVALID_TRANSITION", message);
  }

  function stopBecauseChanged(what) {
    stopWithError(409, "REVISION_CONFLICT", `Reload the ${what} and retry.`);
  }

  // --- Change ----------------------------------------------------------------

  async function changePrescription(prescription, changes, dbSession) {
    const changed = await db.update(
      "Prescription",
      {
        _id: prescription._id,
        patientId: prescription.patientId,
        revision: prescription.revision,
      },
      changes,
      dbSession,
    );
    if (!changed) stopBecauseChanged("prescription");
    return changed;
  }

  // `oldLines` are the medicines that this version had before.
  async function saveLines(req, versionId, lines, oldLines, dbSession) {
    await checkCabinetLinks(req, lines, { oldLines, dbSession });
    for (const line of lines) {
      await db.insert(
        "PrescriptionInstruction",
        {
          ...line,
          patientId: req.patient._id,
          prescriptionVersionId: versionId,
        },
        dbSession,
      );
    }
  }

  // A line can be linked to a medicine in the cabinet (B1). A new link needs an
  // active medicine, and the right to see the cabinet. An old link may stay, also
  // when that medicine was archived later.
  async function checkCabinetLinks(req, lines, { oldLines, dbSession }) {
    const linkedLines = lines.filter((line) => line.cabinetItemId);
    const oldLinks = new Set(
      oldLines.map((line) => String(line.cabinetItemId || "")),
    );
    const isOld = (line) => oldLinks.has(String(line.cabinetItemId));
    if (linkedLines.some((line) => !isOld(line))) {
      await checkAccess(req, "cabinet.read", dbSession);
    }
    await checkMedicines(req, lines, isOld, dbSession);
  }

  // Before confirming, every linked medicine must be active. The person who
  // confirms may not have the right to see the cabinet, so the message does not
  // tell anything about it.
  async function checkMedicinesAreActive(req, lines, dbSession) {
    await checkMedicines(req, lines, () => false, dbSession);
  }

  async function checkMedicines(req, lines, mayBeArchived, dbSession) {
    for (const [index, line] of lines.entries()) {
      if (!line.cabinetItemId) continue;
      const medicine = await db.findOne(
        "CabinetItem",
        {
          _id: parseId(String(line.cabinetItemId)),
          patientId: req.patient._id,
        },
        dbSession,
      );
      const isUsable =
        medicine && (medicine.status === "active" || mayBeArchived(line));
      if (!isUsable) {
        stopWithFieldError(
          `instructions.${index}.cabinetItemId`,
          "Choose an active saved medicine for this patient, or clear this reference.",
        );
      }
    }
  }

  // --- Add a prescription ----------------------------------------------------

  patient.post(
    "/prescriptions",
    csrf,
    requirePermission("prescription.write"),
    async (req, res) => {
      const names = ["title", "instructions", "source"];
      const body = checkAllowedFields(req.body, names, ["instructions"]);
      const lines = readLines(body.instructions);
      const source = readImageDetails(body.source);
      const title =
        body.title === undefined ? undefined : readTitle(body.title);

      await saveOnce(req, res, "prescription.write", async (dbSession) => {
        // The two records point to each other, so both IDs are made first.
        const prescriptionId = new mongoose.Types.ObjectId();
        const versionId = new mongoose.Types.ObjectId();
        const prescription = await db.insert(
          "Prescription",
          {
            _id: prescriptionId,
            patientId: req.patient._id,
            title,
            status: "active",
            draftVersionId: versionId,
          },
          dbSession,
        );
        const version = await db.insert(
          "PrescriptionVersion",
          {
            _id: versionId,
            patientId: req.patient._id,
            prescriptionId,
            versionNumber: 1,
            status: "draft",
            ...(source && { source }),
          },
          dbSession,
        );
        await saveLines(req, versionId, lines, [], dbSession);
        return {
          prescription: toPublic(prescription),
          draftVersion: await describeVersion(version, dbSession),
        };
      });
    },
  );

  // --- Read prescriptions ----------------------------------------------------

  patient.get(
    "/prescriptions",
    requirePermission("prescription.read"),
    async (req, res) => {
      checkQuery(req, ["limit", "cursor", "status"]);
      const { status } = req.query;
      if (status && !LIST_STATUSES.includes(status)) {
        stopWithError(400, "INVALID_QUERY", "Unknown status.");
      }
      const filters = status ? { status } : {};
      const { rows, meta } = await findPage(req, "Prescription", {
        patientId: req.patient._id,
        ...filters,
      });
      sendData(req, res, rows.map(toPublic), 200, { ...meta, filters });
    },
  );

  patient.get(
    "/prescriptions/:prescriptionId",
    requirePermission("prescription.read"),
    async (req, res) => {
      const prescription = await findPrescription(req);
      const loadVersion = async (versionId) =>
        versionId ? describeVersion(await findVersion(req, versionId)) : null;
      sendData(req, res, {
        prescription: toPublic(prescription),
        currentVersion: await loadVersion(prescription.currentVersionId),
        draftVersion: await loadVersion(prescription.draftVersionId),
      });
    },
  );

  patient.get(
    "/prescriptions/:prescriptionId/versions",
    requirePermission("prescription.read"),
    async (req, res) => {
      checkQuery(req, ["limit", "cursor"]);
      const prescription = await findPrescription(req);
      const { rows, meta } = await findPage(req, "PrescriptionVersion", {
        patientId: req.patient._id,
        prescriptionId: prescription._id,
      });
      const versions = await Promise.all(
        rows.map((version) => describeVersion(version)),
      );
      sendData(req, res, versions, 200, meta);
    },
  );

  // What changed between two versions.
  patient.get(
    "/prescriptions/:prescriptionId/comparison",
    requirePermission("prescription.read"),
    async (req, res) => {
      checkQuery(req, ["fromVersionId", "toVersionId"]);
      await findPrescription(req);
      const loadLines = async (versionId) => {
        const version = await findVersion(req, parseId(versionId));
        return (await describeVersion(version)).instructions;
      };
      const oldLines = await loadLines(req.query.fromVersionId);
      const newLines = await loadLines(req.query.toVersionId);
      sendData(req, res, compareLines(oldLines, newLines));
    },
  );

  // --- Change a draft --------------------------------------------------------

  // A new draft that will replace the confirmed version.
  patient.post(
    "/prescriptions/:prescriptionId/versions",
    csrf,
    requirePermission("prescription.write"),
    async (req, res) => {
      const names = ["expectedRevision", "previousVersionId", "instructions"];
      const body = checkAllowedFields(req.body, [...names, "source"], names);
      checkRevision(body.expectedRevision);
      const previousId = parseId(body.previousVersionId);
      const lines = readLines(body.instructions);
      const source = readImageDetails(body.source);

      await saveOnce(req, res, "prescription.write", async (dbSession) => {
        const prescription = await findActivePrescription(req, dbSession);
        if (prescription.revision !== body.expectedRevision) {
          stopBecauseChanged("prescription");
        }
        const previous = await findVersion(req, previousId, dbSession);
        const isCurrent =
          String(prescription.currentVersionId) === String(previousId);
        if (!isCurrent || prescription.draftVersionId) {
          stopBecauseNotPossible(
            "Replace the current confirmed version; finish the existing draft first.",
          );
        }
        const version = await db.insert(
          "PrescriptionVersion",
          {
            patientId: req.patient._id,
            prescriptionId: prescription._id,
            previousVersionId: previousId,
            versionNumber: previous.versionNumber + 1,
            status: "draft",
            ...(source && { source }),
          },
          dbSession,
        );
        const changed = await changePrescription(
          prescription,
          { draftVersionId: version._id },
          dbSession,
        );
        const { instructions } = await describeVersion(previous, dbSession);
        await saveLines(req, version._id, lines, instructions, dbSession);
        return {
          prescription: toPublic(changed),
          draftVersion: await describeVersion(version, dbSession),
        };
      });
    },
  );

  patient.patch(
    "/prescriptions/:prescriptionId/versions/:versionId",
    csrf,
    requirePermission("prescription.write"),
    async (req, res) => {
      const names = ["expectedRevision", "instructions"];
      const allowed = [...names, "reviewCorrections", "source"];
      const body = checkAllowedFields(req.body, allowed, names);
      checkRevision(body.expectedRevision);
      const lines = readLines(body.instructions);
      const changes = {};
      const source = readImageDetails(body.source);
      if (source) changes.source = source;
      if (body.reviewCorrections !== undefined) {
        changes.reviewCorrections = readCorrections(body.reviewCorrections);
      }
      await saveOnce(
        req,
        res,
        "prescription.write",
        (dbSession) => changeDraft(req, lines, changes, dbSession),
        200,
      );
    },
  );

  // These may be empty, so readText cannot be used.
  function readCorrections(value) {
    const isText = typeof value === "string";
    if (!isText || value.length > CORRECTIONS_MAX_LENGTH) {
      stopWithFieldError(
        "reviewCorrections",
        `Use at most ${CORRECTIONS_MAX_LENGTH} characters.`,
      );
    }
    return value.trim();
  }

  async function changeDraft(req, lines, changes, dbSession) {
    const prescription = await findActivePrescription(req, dbSession);
    const draft = await findOpenDraft(
      req,
      prescription,
      "Confirmed history is immutable. Create a replacement draft.",
      dbSession,
    );
    const changed = await db.update(
      "PrescriptionVersion",
      { _id: draft._id, status: "draft", revision: req.body.expectedRevision },
      changes,
      dbSession,
    );
    if (!changed) stopBecauseChanged("draft");
    const parent = await changePrescription(
      prescription,
      { draftVersionId: draft._id },
      dbSession,
    );
    // The form always sends all medicines, so the old ones are replaced.
    const { instructions } = await describeVersion(draft, dbSession);
    await db.remove(
      "PrescriptionInstruction",
      { patientId: req.patient._id, prescriptionVersionId: draft._id },
      dbSession,
    );
    await saveLines(req, draft._id, lines, instructions, dbSession);
    return {
      prescription: toPublic(parent),
      draftVersion: await describeVersion(changed, dbSession),
    };
  }

  // Only a draft can be deleted. Nothing points to it yet.
  patient.delete(
    "/prescriptions/:prescriptionId/versions/:versionId",
    csrf,
    requirePermission("prescription.write"),
    async (req, res) => {
      const names = ["expectedRevision"];
      const body = checkAllowedFields(req.body, names, names);
      checkRevision(body.expectedRevision);
      await saveOnce(
        req,
        res,
        "prescription.write",
        (dbSession) => deleteDraft(req, dbSession),
        200,
      );
    },
  );

  async function deleteDraft(req, dbSession) {
    const prescription = await findActivePrescription(req, dbSession);
    const draft = await findOpenDraft(
      req,
      prescription,
      "Choose the current unconfirmed draft.",
      dbSession,
    );
    if (draft.revision !== req.body.expectedRevision) {
      stopBecauseChanged("draft");
    }
    // Without a confirmed version, nothing would be left to show.
    const isEmpty = !prescription.currentVersionId;
    const changed = await changePrescription(
      prescription,
      { draftVersionId: null, ...(isEmpty && { status: "archived" }) },
      dbSession,
    );
    const ofThisDraft = { prescriptionVersionId: draft._id };
    await db.remove("PrescriptionInstruction", ofThisDraft, dbSession);
    await db.remove("PrescriptionVersion", { _id: draft._id }, dbSession);
    return {
      prescription: toPublic(changed),
      removedDraftId: String(draft._id),
    };
  }

  // --- Confirm ---------------------------------------------------------------

  patient.post(
    "/prescriptions/:prescriptionId/versions/:versionId/confirm",
    csrf,
    requirePermission("prescription.confirm"),
    async (req, res) => {
      const names = ["expectedRevision", "reviewed"];
      const allowed = [...names, "reviewedLineNumbers"];
      const body = checkAllowedFields(req.body, allowed, names);
      checkRevision(body.expectedRevision);
      if (body.reviewed !== true) {
        stopWithFieldError("reviewed", "Explicit human review is required.");
      }
      const ticked = readTickedLines(body.reviewedLineNumbers);
      await saveOnce(
        req,
        res,
        "prescription.confirm",
        (dbSession) => confirmDraft(req, ticked, dbSession),
        200,
      );
    },
  );

  // The app sends the numbers of the lines that the person ticked. Older
  // programs send only "reviewed", and that is still accepted.
  function readTickedLines(value) {
    if (value === undefined) return undefined;
    const isLineNumber = (one) => Number.isInteger(one) && one > 0;
    const isList = Array.isArray(value) && value.length <= MEDICINES_MAX;
    if (!isList || !value.every(isLineNumber)) {
      stopWithFieldError(
        "reviewedLineNumbers",
        "List the reviewed line numbers.",
      );
    }
    return [...value].sort((first, second) => first - second);
  }

  async function confirmDraft(req, ticked, dbSession) {
    const prescription = await findActivePrescription(req, dbSession);
    const draft = await findOpenDraft(
      req,
      prescription,
      "Only the current draft can be confirmed.",
      dbSession,
    );
    const { instructions } = await describeVersion(draft, dbSession);
    checkComplete(instructions);
    if (ticked) checkAllTicked(instructions, ticked);
    await checkMedicinesAreActive(req, instructions, dbSession);

    const confirmed = await db.update(
      "PrescriptionVersion",
      { _id: draft._id, revision: req.body.expectedRevision, status: "draft" },
      {
        status: "confirmed",
        confirmedAt: now(),
        confirmedByUserId: req.actorId,
        ...(ticked && { reviewedLineNumbers: ticked }),
      },
      dbSession,
    );
    if (!confirmed) stopBecauseChanged("draft");
    const changed = await changePrescription(
      prescription,
      { currentVersionId: draft._id, draftVersionId: null },
      dbSession,
    );
    return {
      prescription: toPublic(changed),
      currentVersion: await describeVersion(confirmed, dbSession),
    };
  }

  // --- Archive ---------------------------------------------------------------

  patient.post(
    "/prescriptions/:prescriptionId/archive",
    csrf,
    requirePermission("prescription.write"),
    async (req, res) => {
      const names = ["expectedRevision"];
      const body = checkAllowedFields(req.body, names, names);
      checkRevision(body.expectedRevision);

      async function archive(dbSession) {
        const prescription = await findActivePrescription(req, dbSession);
        if (prescription.revision !== body.expectedRevision) {
          stopBecauseChanged("prescription");
        }
        const archived = { status: "archived" };
        return toPublic(
          await changePrescription(prescription, archived, dbSession),
        );
      }
      await saveOnce(req, res, "prescription.write", archive, 200);
    },
  );
}

// Lines with the same number are the same medicine.
function compareLines(oldLines, newLines) {
  const byNumber = (lines) =>
    new Map(lines.map((line) => [line.lineNumber, line]));
  const before = byNumber(oldLines);
  const after = byNumber(newLines);

  const changed = [];
  for (const [lineNumber, oldLine] of before) {
    const newLine = after.get(lineNumber);
    if (!newLine) continue;
    const fields = LINE_FIELDS.filter(
      (name) => oldLine[name] !== newLine[name],
    ).map((name) => ({
      field: name,
      before: oldLine[name] ?? null,
      after: newLine[name] ?? null,
    }));
    if (fields.length > 0) changed.push({ lineNumber, fields });
  }
  return {
    added: newLines.filter((line) => !before.has(line.lineNumber)),
    removed: oldLines.filter((line) => !after.has(line.lineNumber)),
    changed,
  };
}
