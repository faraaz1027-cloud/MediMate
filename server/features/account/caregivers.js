// Account: the name of a patient, and which caregivers may help. Only the owner
// can change these.
import { isOwner } from "../../core/access.js";
import { findNames } from "../../core/people.js";
import { createRequestChecks } from "../../core/request-checks.js";
import { ALL_RIGHTS, OWNER_ONLY_RIGHT } from "../../core/rights.js";
import { CAREGIVERS_MAX, NAME_MAX_LENGTH, checkTimeZone } from "./rules.js";

export function installCaregivers(patient, core) {
  const { db, now, csrf, requirePermission, saveOnce, stopWithError } = core;
  const { parseId, checkAllowedFields, readText, toPublic, sendData } = core;
  const { checkRevision, checkQuery } = createRequestChecks(stopWithError);
  const onlyOwner = requirePermission(OWNER_ONLY_RIGHT);

  // --- Helpers ---------------------------------------------------------------

  function checkOwner(req) {
    if (!isOwner(req)) {
      stopWithError(403, "FORBIDDEN", "Owner access required.");
    }
  }

  function readRights(value) {
    const canBeGiven = (right) =>
      ALL_RIGHTS.includes(right) && right !== OWNER_ONLY_RIGHT;
    const isList = Array.isArray(value) && value.length > 0;
    if (!isList || !value.every(canBeGiven)) {
      stopWithError(
        422,
        "VALIDATION_ERROR",
        "Choose named caregiver permissions; only owners manage access.",
      );
    }
    return [...new Set(value)];
  }

  // Changes the access of one caregiver. Stops when someone else was first.
  async function changeGrant(req, changes, dbSession) {
    const grant = {
      _id: parseId(req.params.grantId),
      patientId: req.patient._id,
    };
    if (!(await db.findOne("AccessGrant", grant, dbSession))) {
      stopWithError(404, "NOT_FOUND", "Record not found.");
    }
    const changed = await db.update(
      "AccessGrant",
      { ...grant, revision: req.body.expectedRevision },
      changes,
      dbSession,
    );
    if (!changed) {
      stopWithError(409, "REVISION_CONFLICT", "Reload the grant and retry.");
    }
    return toPublic(changed);
  }

  // --- The patient -----------------------------------------------------------

  patient.get("/", requirePermission(null), (req, res) => {
    sendData(req, res, toPublic(req.patient));
  });

  patient.patch("/", csrf, onlyOwner, async (req, res) => {
    checkOwner(req);
    const names = ["displayName", "timezone", "expectedRevision"];
    const body = checkAllowedFields(req.body, names, names);
    const changes = {
      displayName: readText(body.displayName, "displayName", NAME_MAX_LENGTH),
      timezone: checkTimeZone(body.timezone),
    };
    checkRevision(body.expectedRevision);

    async function changePatient(dbSession) {
      const changed = await db.update(
        "Patient",
        { _id: req.patient._id, revision: body.expectedRevision },
        changes,
        dbSession,
      );
      if (!changed) {
        stopWithError(
          409,
          "REVISION_CONFLICT",
          "Reload the patient and retry.",
        );
      }
      return toPublic(changed);
    }
    await saveOnce(req, res, OWNER_ONLY_RIGHT, changePatient, 200);
  });

  // --- Caregivers ------------------------------------------------------------

  patient.get("/access-grants", onlyOwner, async (req, res) => {
    checkOwner(req);
    checkQuery(req);
    const grants = await db.findMany(
      "AccessGrant",
      { patientId: req.patient._id },
      CAREGIVERS_MAX + 1,
    );
    if (grants.length > CAREGIVERS_MAX) {
      stopWithError(
        422,
        "GRANT_LIMIT",
        `A patient can have at most ${CAREGIVERS_MAX} caregivers.`,
      );
    }
    const userIds = grants.map((grant) => grant.userId);
    const nameOf = await findNames(db, userIds);
    const list = grants.map((grant) => ({
      ...toPublic(grant),
      caregiverName: nameOf(grant.userId),
    }));
    sendData(req, res, list);
  });

  patient.post("/access-grants", csrf, onlyOwner, async (req, res) => {
    checkOwner(req);
    const names = ["userId", "permissions"];
    const body = checkAllowedFields(req.body, names, names);
    const userId = parseId(body.userId);
    const permissions = readRights(body.permissions);
    if (String(userId) === String(req.actorId)) {
      stopWithError(
        422,
        "VALIDATION_ERROR",
        "The owner already has full access.",
      );
    }
    if (!(await db.findOne("User", { _id: userId }))) {
      stopWithError(
        422,
        "VALIDATION_ERROR",
        "No account has this code. Ask the caregiver to copy it again from their Account page.",
      );
    }
    await saveOnce(req, res, OWNER_ONLY_RIGHT, async (dbSession) => {
      const grant = { patientId: req.patient._id, userId, permissions };
      return toPublic(await db.insert("AccessGrant", grant, dbSession));
    });
  });

  // Changing the rights also opens an access that had ended.
  patient.patch(
    "/access-grants/:grantId",
    csrf,
    onlyOwner,
    async (req, res) => {
      checkOwner(req);
      const names = ["permissions", "expectedRevision"];
      const body = checkAllowedFields(req.body, names, names);
      const permissions = readRights(body.permissions);
      checkRevision(body.expectedRevision);
      const changeRights = (dbSession) =>
        changeGrant(req, { permissions, revokedAt: null }, dbSession);
      await saveOnce(req, res, OWNER_ONLY_RIGHT, changeRights, 200);
    },
  );

  patient.post(
    "/access-grants/:grantId/revoke",
    csrf,
    onlyOwner,
    async (req, res) => {
      checkOwner(req);
      const names = ["expectedRevision"];
      const body = checkAllowedFields(req.body, names, names);
      checkRevision(body.expectedRevision);
      const endAccess = (dbSession) =>
        changeGrant(req, { revokedAt: now() }, dbSession);
      await saveOnce(req, res, OWNER_ONLY_RIGHT, endAccess, 200);
    },
  );
}
