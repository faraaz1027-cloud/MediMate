// A2 Schedules: plan the times of a medicine, confirm them, change, pause and
// resume. Owner: Sadat. Limits are in rules.js, and the times in dose-times.js.
//
// A schedule is made in two steps. First the server shows a plan with every dose
// and gives a code for it. Confirming sends that code back, so nobody can confirm
// something else than what they saw.
import { createHash, randomBytes } from "node:crypto";
import { createPageFinder } from "../../core/pages.js";
import { isId } from "../../core/read-input.js";
import { createRequestChecks } from "../../core/request-checks.js";
import { normalizeSchedule } from "./dose-times.js";
import {
  COURSE_MAX_DAYS,
  COURSE_MAX_DOSES,
  DOSE_VIEWS,
  LIST_STATUSES,
  PREVIEW_KEPT_MS,
  REASON_MAX_LENGTH,
  UPCOMING_DAYS,
  timingWarning,
} from "./rules.js";

const DAY_IN_MS = 86400000;

const hash = (text) => createHash("sha256").update(text).digest("hex");

export function installSchedules(patient, core) {
  const { db, now, csrf, requirePermission, saveOnce, stopWithError } = core;
  const { checkAccess, parseId, checkAllowedFields, readText } = core;
  const { toPublic, sendData } = core;
  const { stopWithFieldError, checkRevision, checkQuery } =
    createRequestChecks(stopWithError);
  const findPage = createPageFinder(core);

  // --- Find ------------------------------------------------------------------

  function readId(value, path) {
    if (!isId(value)) stopWithFieldError(path, "Choose a valid record.");
    return parseId(value);
  }

  async function findSchedule(req, dbSession) {
    const schedule = await db.findOne(
      "Schedule",
      { _id: parseId(req.params.scheduleId), patientId: req.patient._id },
      dbSession,
    );
    if (!schedule) stopWithError(404, "NOT_FOUND", "Schedule not found.");
    return schedule;
  }

  async function findCurrentVersion(schedule, dbSession) {
    return db.findOne(
      "ScheduleVersion",
      { _id: schedule.currentVersionId, patientId: schedule.patientId },
      dbSession,
    );
  }

  // Finds the line of the prescription and the medicine that a schedule is made
  // from. Returns a copy of them. The copy is saved with the schedule, so it
  // still shows what was prescribed when the prescription changes later.
  async function findSource(req, lineId, medicineId, dbSession) {
    await checkAccess(req, "prescription.read", dbSession);
    await checkAccess(req, "cabinet.read", dbSession);
    const ofThisPatient = { patientId: req.patient._id };

    const line = await db.findOne(
      "PrescriptionInstruction",
      { ...ofThisPatient, _id: readId(lineId, "prescriptionInstructionId") },
      dbSession,
    );
    // Only the confirmed version that is in use now may be planned.
    const version =
      line &&
      (await db.findOne(
        "PrescriptionVersion",
        {
          ...ofThisPatient,
          _id: line.prescriptionVersionId,
          status: "confirmed",
        },
        dbSession,
      ));
    const prescription =
      version &&
      (await db.findOne(
        "Prescription",
        {
          ...ofThisPatient,
          _id: version.prescriptionId,
          currentVersionId: version._id,
          status: "active",
        },
        dbSession,
      ));
    if (!prescription || !isComplete(line)) {
      stopWithFieldError(
        "prescriptionInstructionId",
        "Choose a complete medicine from a confirmed prescription. Finish the prescription first if something is unclear.",
      );
    }

    const medicine = await db.findOne(
      "CabinetItem",
      {
        ...ofThisPatient,
        _id: readId(medicineId, "cabinetItemId"),
        status: "active",
      },
      dbSession,
    );
    const isLinked =
      !line.cabinetItemId ||
      String(line.cabinetItemId) === String(medicine?._id);
    if (!medicine || !isLinked) {
      stopWithFieldError(
        "cabinetItemId",
        "Choose the saved medicine that is linked to this prescription. It must be active.",
      );
    }

    return {
      prescriptionId: String(prescription._id),
      prescriptionVersionId: String(version._id),
      prescriptionRevision: prescription.revision,
      instructionId: String(line._id),
      medicineText: line.medicineText,
      strengthText: line.strengthText || "",
      instructionsText: line.instructionsText,
      doseQuantity: String(line.doseQuantity),
      doseUnit: line.doseUnit,
      frequencyText: line.frequencyText,
      durationText: line.durationText,
      cabinetItemId: String(medicine._id),
      cabinetRevision: medicine.revision,
      cabinetName: medicine.displayName,
      cabinetStrength: medicine.strengthText || "",
    };
  }

  const isComplete = (line) =>
    !line.clarificationRequired &&
    line.doseQuantity &&
    line.doseUnit &&
    line.frequencyText &&
    line.durationText;

  // Someone may change the prescription or the medicine at this very moment. Then
  // one of the two has to wait, so a schedule never starts from old details.
  async function lockSource(source, dbSession) {
    const prescription = { _id: parseId(source.prescriptionId) };
    const medicine = { _id: parseId(source.cabinetItemId) };
    await db.fence("Prescription", prescription, dbSession);
    await db.fence("CabinetItem", medicine, dbSession);
  }

  const isSameSource = (first, second) =>
    JSON.stringify(first) === JSON.stringify(second);

  // --- Change ----------------------------------------------------------------

  async function changeSchedule(schedule, revision, changes, dbSession) {
    const changed = await db.update(
      "Schedule",
      { _id: schedule._id, patientId: schedule.patientId, revision },
      changes,
      dbSession,
    );
    if (!changed) {
      stopWithError(
        409,
        "REVISION_CONFLICT",
        "Reload the schedule and review the latest version.",
      );
    }
    return changed;
  }

  // Saves a confirmed plan as the new version of a schedule.
  async function saveVersion(req, schedule, plan, versionNumber, dbSession) {
    return db.insert(
      "ScheduleVersion",
      {
        ...plan.input,
        patientId: schedule.patientId,
        scheduleId: schedule._id,
        versionNumber,
        prescriptionInstructionId: parseId(plan.prescriptionInstructionId),
        confirmedByUserId: req.actorId,
        confirmedAt: now(),
        sourceSnapshot: plan.snapshot,
        occurrenceCount: plan.events.length,
      },
      dbSession,
    );
  }

  // Every dose gets its own record. C2 uses these.
  async function saveDoses(schedule, version, times, dbSession) {
    const doses = times.map((time) => ({
      patientId: schedule.patientId,
      scheduleId: schedule._id,
      scheduleVersionId: version._id,
      cabinetItemId: schedule.cabinetItemId,
      dueAtUTC: time,
      doseQuantitySnapshot: version.doseQuantity,
      doseUnitSnapshot: version.doseUnit,
      timezoneSnapshot: version.timezone,
      state: "pending",
      reminderDueAtUTC: time,
      snoozeCount: 0,
      actionRevision: 0,
    }));
    await db.insertMany("DoseOccurrence", doses, dbSession);
  }

  // Cancels doses from a moment on. What someone recorded always stays.
  async function cancelDoses(schedule, from, reason, dbSession) {
    await db.updateMany(
      "DoseOccurrence",
      {
        patientId: schedule.patientId,
        scheduleId: schedule._id,
        state: "pending",
        dueAtUTC: { $gte: from },
      },
      { state: "cancelled", cancelledAt: now(), cancellationReason: reason },
      dbSession,
    );
  }

  // --- Step 1: show the plan -------------------------------------------------

  patient.post(
    "/schedule-previews",
    csrf,
    requirePermission("schedule.write"),
    async (req, res) => {
      const names = [
        "prescriptionInstructionId",
        "cabinetItemId",
        "timingMode",
        "timezone",
        "doseQuantity",
        "doseUnit",
        "effectiveFromUTC",
        "endAtUTC",
        "reviewedAgainstSource",
      ];
      const allowed = [
        ...names,
        "localTimes",
        "intervalMinutes",
        "anchorAtUTC",
        "scheduleId",
        "expectedRevision",
      ];
      const body = checkAllowedFields(req.body, allowed, names);
      await checkScheduleToChange(req, body);
      const { input, events } = normalizeSchedule(
        body,
        stopWithFieldError,
        now(),
      );
      const { prescriptionInstructionId, cabinetItemId } = body;
      const snapshot = await findSource(
        req,
        prescriptionInstructionId,
        cabinetItemId,
      );
      checkDose(body, snapshot);

      const code = randomBytes(32).toString("hex");
      const expiresAt = new Date(now().getTime() + PREVIEW_KEPT_MS);
      await db.insert("SchedulePreview", {
        patientId: req.patient._id,
        actorUserId: req.actorId,
        tokenHash: hash(code),
        expiresAt,
        payload: {
          input,
          events,
          snapshot,
          prescriptionInstructionId,
          cabinetItemId,
          scheduleId: body.scheduleId || null,
          expectedRevision: body.expectedRevision ?? null,
        },
      });
      sendData(req, res, {
        previewToken: code,
        expiresAt,
        input,
        sourceSnapshot: snapshot,
        occurrenceCount: events.length,
        occurrences: events,
        warnings: [
          ...timingWarning(input, snapshot.frequencyText),
          `Review the full finite course below. Confirmation saves every event (maximum ${COURSE_MAX_DAYS} days / ${COURSE_MAX_DOSES} events).`,
          "Strength is source text, not quantity per dose. No clinical interpretation or reminder delivery is performed.",
        ],
      });
    },
  );

  // A plan can be for a new schedule, or for changing one.
  async function checkScheduleToChange(req, body) {
    if (body.scheduleId === undefined) {
      if (body.expectedRevision !== undefined) {
        stopWithFieldError(
          "expectedRevision",
          "A revision needs a scheduleId.",
        );
      }
      return;
    }
    checkRevision(body.expectedRevision);
    const schedule = await db.findOne("Schedule", {
      _id: readId(body.scheduleId, "scheduleId"),
      patientId: req.patient._id,
    });
    const canChange =
      schedule &&
      LIST_STATUSES.includes(schedule.status) &&
      schedule.revision === body.expectedRevision;
    if (!canChange) {
      stopWithError(
        409,
        "REVISION_CONFLICT",
        "Only the latest active or paused schedule can be edited. Reload first.",
      );
    }
    if (String(schedule.cabinetItemId) !== body.cabinetItemId) {
      stopWithFieldError(
        "cabinetItemId",
        "Use the schedule's existing medicine.",
      );
    }
  }

  // The app never changes a dose. It has to be the one on the prescription.
  function checkDose({ doseQuantity, doseUnit }, snapshot) {
    const isSame =
      tidyAmount(doseQuantity) === tidyAmount(snapshot.doseQuantity) &&
      doseUnit === snapshot.doseUnit;
    if (!isSame) {
      stopWithFieldError(
        "doseQuantity",
        "The dose must match the confirmed prescription. Change the prescription first if it is wrong.",
      );
    }
  }

  // --- Step 2: confirm the plan ----------------------------------------------

  patient.post(
    "/schedules",
    csrf,
    requirePermission("schedule.write"),
    async (req, res) => {
      const names = ["previewToken", "confirmed"];
      checkAllowedFields(req.body, names, names);
      await saveOnce(req, res, "schedule.write", async (dbSession) => {
        const plan = await usePlan(req, null, dbSession);
        const schedule = await db.insert(
          "Schedule",
          {
            patientId: req.patient._id,
            cabinetItemId: parseId(plan.cabinetItemId),
            prescriptionInstructionId: parseId(plan.prescriptionInstructionId),
            status: "active",
          },
          dbSession,
        );
        const version = await saveVersion(req, schedule, plan, 1, dbSession);
        const changed = await changeSchedule(
          schedule,
          schedule.revision,
          { currentVersionId: version._id },
          dbSession,
        );
        await saveDoses(changed, version, plan.events, dbSession);
        return { schedule: toPublic(changed), version: toPublic(version) };
      });
    },
  );

  // A changed schedule gets a new version. Earlier doses keep the old one.
  patient.post(
    "/schedules/:scheduleId/versions",
    csrf,
    requirePermission("schedule.write"),
    async (req, res) => {
      const names = ["expectedRevision", "previewToken", "confirmed"];
      const { expectedRevision } = checkAllowedFields(req.body, names, names);
      checkRevision(expectedRevision);
      await saveOnce(req, res, "schedule.write", async (dbSession) => {
        const schedule = await findSchedule(req, dbSession);
        const canChange =
          LIST_STATUSES.includes(schedule.status) &&
          schedule.revision === expectedRevision;
        if (!canChange) {
          stopWithError(409, "REVISION_CONFLICT", "Reload the schedule first.");
        }
        const plan = await usePlan(req, schedule, dbSession);
        const previous = await findCurrentVersion(schedule, dbSession);
        const version = await saveVersion(
          req,
          schedule,
          plan,
          previous.versionNumber + 1,
          dbSession,
        );
        // Also cancels old doses after the end of the new course.
        const start = new Date(plan.input.effectiveFromUTC);
        await cancelDoses(schedule, start, "replaced", dbSession);
        const changed = await changeSchedule(
          schedule,
          expectedRevision,
          {
            status: "active",
            currentVersionId: version._id,
            pauseEffectiveFromUTC: null,
            prescriptionInstructionId: parseId(plan.prescriptionInstructionId),
          },
          dbSession,
        );
        await saveDoses(changed, version, plan.events, dbSession);
        return { schedule: toPublic(changed), version: toPublic(version) };
      });
    },
  );

  // Finds the plan that belongs to the code, and checks that nothing changed
  // since the person saw it. Each plan can be used once.
  async function usePlan(req, schedule, dbSession) {
    const { confirmed, previewToken, expectedRevision } = req.body;
    if (confirmed !== true) {
      stopWithFieldError("confirmed", "Explicit confirmation is required.");
    }
    const isCode =
      typeof previewToken === "string" && /^[a-f0-9]{64}$/.test(previewToken);
    if (!isCode) {
      stopWithFieldError("previewToken", "Generate a new preview.");
    }
    const preview = await db.findOne(
      "SchedulePreview",
      {
        tokenHash: hash(previewToken),
        actorUserId: req.actorId,
        patientId: req.patient._id,
        expiresAt: { $gt: now() },
        consumedAt: null,
      },
      dbSession,
    );
    if (!preview) {
      stopWithError(
        409,
        "PREVIEW_EXPIRED",
        "Preview expired or was used. Generate and review a new preview.",
      );
    }

    const plan = preview.payload;
    const scheduleId = schedule ? String(schedule._id) : null;
    const isForThisSchedule =
      plan.scheduleId === scheduleId &&
      (!schedule || plan.expectedRevision === expectedRevision);
    if (!isForThisSchedule) {
      stopWithError(
        409,
        "PREVIEW_TARGET_CHANGED",
        "Generate a preview for this schedule revision.",
      );
    }
    if (Date.parse(plan.input.effectiveFromUTC) < now().getTime()) {
      stopWithError(
        409,
        "PREVIEW_STALE",
        "The start is now in the past. Generate a new preview.",
      );
    }
    const source = await findSource(
      req,
      plan.prescriptionInstructionId,
      plan.cabinetItemId,
      dbSession,
    );
    await lockSource(source, dbSession);
    if (!isSameSource(source, plan.snapshot)) {
      stopWithError(
        409,
        "SOURCE_CHANGED",
        "Source changed after preview. Reload and review it again.",
      );
    }
    const used = await db.update(
      "SchedulePreview",
      { _id: preview._id, consumedAt: null },
      { consumedAt: now() },
      dbSession,
    );
    if (!used) {
      stopWithError(409, "PREVIEW_EXPIRED", "Preview was already used.");
    }
    return plan;
  }

  // --- Pause and resume ------------------------------------------------------

  patient.post(
    "/schedules/:scheduleId/pause",
    csrf,
    requirePermission("schedule.write"),
    async (req, res) => {
      const names = ["expectedRevision"];
      const allowed = [...names, "reason", "effectiveFromUTC"];
      const body = checkAllowedFields(req.body, allowed, names);
      checkRevision(body.expectedRevision);
      const reason =
        body.reason === undefined
          ? ""
          : readText(body.reason, "reason", REASON_MAX_LENGTH);
      await saveOnce(
        req,
        res,
        "schedule.write",
        (dbSession) => pause(req, reason, dbSession),
        200,
      );
    },
  );

  async function pause(req, reason, dbSession) {
    const schedule = await findSchedule(req, dbSession);
    if (schedule.status !== "active") {
      stopWithError(
        409,
        "INVALID_STATE",
        "Only active schedules can be paused.",
      );
    }
    const time = now();
    const pauseFrom = await readPauseTime(req, schedule, time, dbSession);
    const isLater = pauseFrom > time;
    const changed = await changeSchedule(
      schedule,
      req.body.expectedRevision,
      {
        status: "paused",
        pausedAt: pauseFrom,
        pauseReason: reason,
        pauseEffectiveFromUTC: isLater ? pauseFrom : null,
      },
      dbSession,
    );
    await cancelDoses(schedule, pauseFrom, "paused", dbSession);
    return toPublic(changed);
  }

  // Without a time, the pause starts now.
  async function readPauseTime(req, schedule, time, dbSession) {
    const { effectiveFromUTC } = req.body;
    if (effectiveFromUTC === undefined) return time;

    const pauseFrom = new Date(effectiveFromUTC);
    const isExactTime =
      typeof effectiveFromUTC === "string" &&
      !Number.isNaN(pauseFrom.getTime()) &&
      pauseFrom.toISOString() === effectiveFromUTC;
    if (!isExactTime || pauseFrom < time) {
      stopWithFieldError(
        "effectiveFromUTC",
        "Choose a future UTC pause time in ISO format.",
      );
    }
    const course = await findCurrentVersion(schedule, dbSession);
    if (pauseFrom >= course.endAtUTC) {
      stopWithFieldError(
        "effectiveFromUTC",
        "Choose a pause time before this course ends.",
      );
    }
    return pauseFrom;
  }

  patient.post(
    "/schedules/:scheduleId/resume",
    csrf,
    requirePermission("schedule.write"),
    async (req, res) => {
      const names = ["expectedRevision", "effectiveFromUTC"];
      const body = checkAllowedFields(req.body, names, names);
      checkRevision(body.expectedRevision);
      await saveOnce(
        req,
        res,
        "schedule.write",
        (dbSession) => resume(req, dbSession),
        200,
      );
    },
  );

  async function resume(req, dbSession) {
    const { effectiveFromUTC, expectedRevision } = req.body;
    const schedule = await findSchedule(req, dbSession);
    if (schedule.status !== "paused") {
      stopWithError(
        409,
        "INVALID_STATE",
        "Only paused schedules can be resumed.",
      );
    }
    const version = await findCurrentVersion(schedule, dbSession);
    const times = getTimesAfter(version, effectiveFromUTC);

    const source = await findSource(
      req,
      String(version.prescriptionInstructionId),
      String(schedule.cabinetItemId),
      dbSession,
    );
    await lockSource(source, dbSession);
    if (!isSameSource(source, version.sourceSnapshot)) {
      stopWithError(
        409,
        "SOURCE_CHANGED",
        "The source changed. Leave paused and preview a reviewed replacement version.",
      );
    }
    const changed = await changeSchedule(
      schedule,
      expectedRevision,
      { status: "active", pauseEffectiveFromUTC: null },
      dbSession,
    );
    for (const time of times) {
      // Only doses that the pause cancelled come back. Others keep their state.
      await db.update(
        "DoseOccurrence",
        {
          scheduleVersionId: version._id,
          dueAtUTC: new Date(time),
          state: "cancelled",
          cancellationReason: "paused",
        },
        { state: "pending", cancelledAt: null, cancellationReason: "" },
        dbSession,
      );
    }
    return toPublic(changed);
  }

  // The dose times of the same course, from the moment it goes on.
  function getTimesAfter(version, effectiveFromUTC) {
    const resumeAt = Date.parse(effectiveFromUTC);
    // Say this plainly, before the general check of a course.
    if (resumeAt >= version.endAtUTC.getTime()) {
      stopWithFieldError(
        "effectiveFromUTC",
        "This course has already ended. Use Edit future schedule to plan a new course.",
      );
    }
    const course = {
      ...toPublic(version),
      effectiveFromUTC,
      reviewedAgainstSource: true,
    };
    // MongoDB saves an empty list here, and a course may not have both.
    if (course.timingMode === "interval") delete course.localTimes;
    const { events } = normalizeSchedule(course, stopWithFieldError, now());
    if (resumeAt < version.effectiveFromUTC.getTime()) {
      stopWithFieldError(
        "effectiveFromUTC",
        "Resume cannot start before this version.",
      );
    }
    return events;
  }

  // --- Read schedules --------------------------------------------------------

  patient.get(
    "/schedules",
    requirePermission("schedule.read"),
    async (req, res) => {
      checkQuery(req, ["status", "limit", "cursor"]);
      const { status } = req.query;
      if (status && !LIST_STATUSES.includes(status)) {
        stopWithError(400, "INVALID_QUERY", "Use active or paused.");
      }
      const { rows, meta } = await findPage(req, "Schedule", {
        patientId: req.patient._id,
        ...(status && { status }),
      });
      const schedules = await Promise.all(
        rows.map(async (schedule) => ({
          ...toPublic(schedule),
          currentVersion: toPublic(await findCurrentVersion(schedule)),
        })),
      );
      sendData(req, res, schedules, 200, meta);
    },
  );

  patient.get(
    "/schedules/:scheduleId",
    requirePermission("schedule.read"),
    async (req, res) => {
      checkQuery(req);
      const schedule = await findSchedule(req);
      sendData(req, res, {
        schedule: toPublic(schedule),
        version: toPublic(await findCurrentVersion(schedule)),
      });
    },
  );

  patient.get(
    "/schedules/:scheduleId/versions",
    requirePermission("schedule.read"),
    async (req, res) => {
      checkQuery(req, ["limit", "cursor"]);
      const schedule = await findSchedule(req);
      const { rows, meta } = await findPage(req, "ScheduleVersion", {
        patientId: schedule.patientId,
        scheduleId: schedule._id,
      });
      sendData(req, res, rows.map(toPublic), 200, meta);
    },
  );

  // The doses of one schedule: the next days, or everything.
  patient.get(
    "/schedules/:scheduleId/occurrences",
    requirePermission("schedule.read"),
    async (req, res) => {
      checkQuery(req, ["view", "limit", "cursor"]);
      const schedule = await findSchedule(req);
      const { view = "upcoming" } = req.query;
      if (!DOSE_VIEWS.includes(view)) {
        stopWithError(400, "INVALID_QUERY", "Use upcoming or history.");
      }
      const filter = {
        patientId: schedule.patientId,
        scheduleId: schedule._id,
      };
      if (view === "upcoming") {
        const from = now();
        const to = new Date(from.getTime() + UPCOMING_DAYS * DAY_IN_MS);
        filter.dueAtUTC = { $gte: from, $lt: to };
        filter.state = "pending";
      }
      const { rows, meta } = await findPage(req, "DoseOccurrence", filter, {
        sortField: "dueAtUTC",
        isOldestFirst: true,
        listKey: `${view} doses of ${schedule._id}`,
      });
      sendData(req, res, rows.map(toPublic), 200, meta);
    },
  );
}

// "01.50" and "1.5" are the same amount.
function tidyAmount(amount) {
  return String(amount)
    .replace(/^0+(?=\d)/, "")
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "");
}
