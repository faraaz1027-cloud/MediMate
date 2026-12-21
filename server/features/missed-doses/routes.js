// C3 Missed doses: who checks them, the list, and the result of a check.
// Owner: Sahir. find-missed-doses.js creates them. Limits are in rules.js.
import { isOwner } from "../../core/access.js";
import { findNames } from "../../core/people.js";
import { createRequestChecks } from "../../core/request-checks.js";
import { findDoses } from "../doses/dose-names.js";
import { closeMissedDose } from "./find-missed-doses.js";
import {
  CAREGIVERS_MAX,
  DELAY_FIRST_MINUTES,
  DELAY_MAX_MINUTES,
  DELAY_MIN_MINUTES,
  NOTE_MAX_LENGTH,
  OPEN_STATUSES,
  OUTCOMES,
  PAGE_SIZE,
  STATUSES,
} from "./rules.js";
import { CHECK_RIGHTS, mayCheckMissedDoses } from "./who-may-check.js";

export function installMissedDoses(patient, core, telegram) {
  const { db, now, csrf, requirePermission, saveOnce, stopWithError } = core;
  const { parseId, checkAllowedFields, toPublic, sendData } = core;
  const { checkRevision, checkQuery } = createRequestChecks(stopWithError);

  // --- Helpers ---------------------------------------------------------------

  function checkOwner(req) {
    if (!isOwner(req)) {
      stopWithError(
        403,
        "FORBIDDEN",
        "Only the owner manages follow-up preferences.",
      );
    }
  }

  function stopBecauseInvalid(message) {
    stopWithError(422, "VALIDATION_ERROR", message);
  }

  // The owner sees all missed doses. A caregiver sees only their own.
  async function findMissedDose(req, dbSession) {
    const missedDose = await db.findOne(
      "DoseFollowup",
      { _id: parseId(req.params.followupId), patientId: req.patient._id },
      dbSession,
    );
    if (!missedDose) stopWithError(404, "NOT_FOUND", "Follow-up not found.");
    if (isOwner(req)) return missedDose;

    const isMine = String(missedDose.caregiverUserId) === String(req.actorId);
    if (!isMine || !(await mayCheck(req, dbSession))) {
      stopWithError(
        403,
        "FORBIDDEN",
        "Assigned active caregiver access required.",
      );
    }
    return missedDose;
  }

  const mayCheck = (req, dbSession) =>
    mayCheckMissedDoses(db, req.patient._id, req.actorId, dbSession);

  // --- Settings --------------------------------------------------------------

  patient.get(
    "/followup-settings",
    requirePermission("dose.read"),
    async (req, res) => {
      checkOwner(req);
      const settings = await db.findOne("FollowupSettings", {
        patientId: req.patient._id,
      });
      const firstSettings = {
        revision: null,
        enabled: false,
        delayMinutes: DELAY_FIRST_MINUTES,
        caregiverUserId: null,
      };
      sendData(req, res, {
        settings: settings ? toPublic(settings) : firstSettings,
        caregivers: await findCaregivers(req),
        telegramConfigured: telegram.enabled,
      });
    },
  );

  // Everyone who may be asked to check.
  async function findCaregivers(req) {
    const grants = await db.findMany(
      "AccessGrant",
      { patientId: req.patient._id, revokedAt: null },
      CAREGIVERS_MAX + 1,
    );
    if (grants.length > CAREGIVERS_MAX) {
      stopWithError(
        422,
        "CAREGIVER_LIMIT",
        "Review the caregiver list before configuring follow-up.",
      );
    }
    const userIds = grants
      .filter((grant) =>
        CHECK_RIGHTS.every((right) => grant.permissions.includes(right)),
      )
      .map((grant) => grant.userId);
    const nameOf = await findNames(db, userIds);
    return userIds.map((userId) => ({
      id: String(userId),
      displayName: nameOf(userId),
    }));
  }

  patient.put(
    "/followup-settings",
    csrf,
    requirePermission("dose.record"),
    async (req, res) => {
      checkOwner(req);
      const names = ["expectedRevision", "enabled", "delayMinutes"];
      const allowed = [...names, "caregiverUserId", "consent"];
      const body = checkAllowedFields(req.body, allowed, names);
      checkRevision(body.expectedRevision, "expectedRevision", true);
      const { enabled, delayMinutes } = body;
      if (typeof enabled !== "boolean") {
        stopBecauseInvalid("Choose whether follow-up is on or off.");
      }
      const isDelayAllowed =
        Number.isInteger(delayMinutes) &&
        delayMinutes >= DELAY_MIN_MINUTES &&
        delayMinutes <= DELAY_MAX_MINUTES;
      if (!isDelayAllowed) {
        stopBecauseInvalid(
          `Enter a delay of ${DELAY_MIN_MINUTES} to ${DELAY_MAX_MINUTES} minutes.`,
        );
      }
      // A caregiver may only get messages after the owner agrees.
      if (enabled && body.consent !== true) {
        stopBecauseInvalid("Confirm that the caregiver may get messages.");
      }
      const caregiverUserId = body.caregiverUserId
        ? parseId(body.caregiverUserId)
        : null;
      const fields = {
        patientId: req.patient._id,
        ownerUserId: req.actorId,
        caregiverUserId,
        enabled,
        delayMinutes,
      };
      await saveOnce(
        req,
        res,
        "dose.record",
        (dbSession) => saveSettings(req, fields, dbSession),
        200,
      );
    },
  );

  async function saveSettings(req, fields, dbSession) {
    const { patientId, caregiverUserId, enabled } = fields;
    const settings = await db.findOne(
      "FollowupSettings",
      { patientId },
      dbSession,
    );
    if ((settings?.revision ?? null) !== req.body.expectedRevision) {
      stopWithError(409, "REVISION_CONFLICT", "Reload preferences.");
    }
    const isAllowed =
      caregiverUserId &&
      (await mayCheckMissedDoses(db, patientId, caregiverUserId, dbSession));
    if (enabled && !isAllowed) {
      stopBecauseInvalid("Choose a caregiver who may check missed doses.");
    }
    if (!settings) {
      return toPublic(await db.insert("FollowupSettings", fields, dbSession));
    }
    const changed = await db.update(
      "FollowupSettings",
      { _id: settings._id, revision: settings.revision },
      fields,
      dbSession,
    );
    return toPublic(changed);
  }

  // --- The list and one missed dose ------------------------------------------

  patient.get(
    "/followups",
    requirePermission("dose.read"),
    async (req, res) => {
      checkQuery(req, ["status", "before", "cursor"]);
      const { status } = req.query;
      const filter = { patientId: req.patient._id };
      if (!isOwner(req)) {
        if (!(await mayCheck(req))) {
          stopWithError(
            403,
            "FORBIDDEN",
            "Active caregiver permissions required.",
          );
        }
        filter.caregiverUserId = req.actorId;
      }
      if (status === "open") filter.status = { $in: OPEN_STATUSES };
      else if (STATUSES.includes(status)) filter.status = status;
      else if (status) stopWithError(400, "INVALID_QUERY", "Unknown status.");
      // "cursor" is the name that every list uses. "before" is the older name.
      const before = req.query.cursor || req.query.before;
      if (before) filter._id = { $lt: parseId(before) };

      // One more than a page, to know whether the list goes on.
      const found = await db.findMany(
        "DoseFollowup",
        filter,
        PAGE_SIZE + 1,
        undefined,
        { _id: -1 },
      );
      const rows = found.slice(0, PAGE_SIZE);
      const next = found.length > PAGE_SIZE ? String(rows.at(-1)._id) : null;
      const doseIds = rows.map((row) => row.occurrenceId);
      const doses = await findDoses(db, req.patient._id, doseIds);
      const followups = rows.map((row) => ({
        ...toPublic(row),
        medicineText: doses.get(String(row.occurrenceId))?.medicineText,
      }));
      sendData(req, res, { followups, next }, 200, { nextCursor: next });
    },
  );

  patient.get(
    "/followups/:followupId",
    requirePermission("dose.read"),
    async (req, res) => {
      const missedDose = await findMissedDose(req);
      const { occurrenceId, taskId } = missedDose;
      const doses = await findDoses(db, req.patient._id, [occurrenceId]);
      const dose = doses.get(String(occurrenceId));
      const { caregiverUserId, acknowledgedBy, resolvedBy } = missedDose;
      const people = [caregiverUserId, acknowledgedBy, resolvedBy];
      const nameOf = await findNames(db, people);

      const notices = await db.findMany("NotificationJob", { taskId }, 100);
      const attempts = [];
      for (const { _id: jobId } of notices) {
        const found = await db.findMany("NotificationAttempt", { jobId }, 20);
        attempts.push(...found);
      }
      sendData(req, res, {
        ...toPublic(missedDose),
        medicineText: dose?.medicineText || "Medicine name not available",
        doseState: dose?.state || "unavailable",
        caregiverName: nameOf(caregiverUserId),
        acknowledgedByName: nameOf(acknowledgedBy),
        resolvedByName: nameOf(resolvedBy),
        notices: notices.map(toPublic),
        attempts: attempts.map(toPublic),
      });
    },
  );

  // --- Seen, and the result of the check -------------------------------------

  patient.post(
    "/followups/:followupId/acknowledge",
    csrf,
    requirePermission("dose.record"),
    async (req, res) => {
      const names = ["expectedRevision"];
      checkAllowedFields(req.body, names, names);
      await changeMissedDose(req, res, (missedDose, dbSession) =>
        markAsSeen(missedDose, req.actorId, dbSession),
      );
    },
  );

  patient.post(
    "/followups/:followupId/resolve",
    csrf,
    requirePermission("dose.record"),
    async (req, res) => {
      const names = ["expectedRevision", "outcome"];
      const body = checkAllowedFields(req.body, [...names, "note"], names);
      const { outcome, note = "" } = body;
      if (!OUTCOMES.includes(outcome)) {
        stopBecauseInvalid("Choose what came out of the check.");
      }
      if (typeof note !== "string" || note.length > NOTE_MAX_LENGTH) {
        stopBecauseInvalid(
          `A note can have at most ${NOTE_MAX_LENGTH} characters.`,
        );
      }
      const result = { outcome, note: note.trim(), resolvedBy: req.actorId };
      await changeMissedDose(req, res, (missedDose, dbSession) =>
        closeMissedDose(db, missedDose, result, dbSession, now()),
      );
    },
  );

  async function changeMissedDose(req, res, change) {
    checkRevision(req.body.expectedRevision);
    // Someone who lost access must not get an earlier answer again.
    await findMissedDose(req);
    const rights = isOwner(req) ? "dose.record" : CHECK_RIGHTS;
    await saveOnce(
      req,
      res,
      rights,
      async (dbSession) => {
        const missedDose = await findMissedDose(req, dbSession);
        const isSame = missedDose.revision === req.body.expectedRevision;
        if (!isSame || missedDose.status === "resolved") stopBecauseChanged();
        return toPublic(await change(missedDose, dbSession));
      },
      200,
    );
  }

  function stopBecauseChanged() {
    stopWithError(409, "REVISION_CONFLICT", "Reload the follow-up.");
  }

  async function markAsSeen(missedDose, userId, dbSession) {
    if (missedDose.status !== "overdue-unconfirmed") stopBecauseChanged();
    const seen = await db.update(
      "DoseFollowup",
      { _id: missedDose._id, revision: missedDose.revision },
      {
        status: "acknowledged",
        acknowledgedAt: now(),
        acknowledgedBy: userId,
      },
      dbSession,
    );
    // Nobody needs the message any more.
    await db.updateMany(
      "NotificationJob",
      { taskId: missedDose.taskId, status: "pending" },
      { status: "suppressed", errorCode: "FOLLOWUP_ACKNOWLEDGED" },
      dbSession,
    );
    return seen;
  }
}
