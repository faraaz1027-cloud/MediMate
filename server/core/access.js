// Decides whether a person may do something with a patient.
import { stopWithError } from "./errors.js";
import { parseId } from "./read-input.js";

export function createAccess(db) {
  // Returns the patient in the address, or stops the request. `right` is one
  // right, a list of rights, or null when any access is enough.
  async function checkAccess(req, right, dbSession) {
    const patient = await db.findOne(
      "Patient",
      { _id: parseId(req.params.patientId), status: "active" },
      dbSession,
    );
    if (!patient) stopWithError(404, "NOT_FOUND", "Record not found.");
    if (String(patient.ownerUserId) === String(req.actorId)) return patient;

    const grant = await db.findOne(
      "AccessGrant",
      { patientId: patient._id, userId: req.actorId, revokedAt: null },
      dbSession,
    );
    // Without any access, do not even tell that this patient exists.
    if (!grant) stopWithError(404, "NOT_FOUND", "Record not found.");

    const needed = right ? [right].flat() : [];
    if (!needed.every((one) => grant.permissions.includes(one))) {
      stopWithError(403, "FORBIDDEN", "This operation is not permitted.");
    }
    return patient;
  }

  // A step in front of a route:
  //   patient.get("/tasks", requirePermission("task.read"), ...)
  // After it, the route can use req.patient.
  function requirePermission(right) {
    return async (req, _res, next) => {
      try {
        req.patient = await checkAccess(req, right);
        next();
      } catch (error) {
        next(error);
      }
    };
  }

  return { checkAccess, requirePermission };
}

export function isOwner(req) {
  return String(req.patient.ownerUserId) === String(req.actorId);
}
