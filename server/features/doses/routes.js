// C2 Doses: the doses of a day, and what happened to each one. Owner: Sahir.
// Limits are in rules.js. A2 creates the doses when a schedule is confirmed.
import { Temporal } from "@js-temporal/polyfill";
import mongoose from "mongoose";
import { isOwner } from "../../core/access.js";
import { findNames } from "../../core/people.js";
import { createPageFinder } from "../../core/pages.js";
import { createRequestChecks } from "../../core/request-checks.js";
import { syncDoseStock } from "../stock/ledger.js";
import {
  CORRECTED_STATES,
  DAYS_MAX,
  DOSE_STATES,
  REASON_MAX_LENGTH,
  RECORDED_STATES,
  REMINDER_TRIES_MAX,
  SNOOZES_MAX,
  SNOOZE_MINUTES,
  UNSENT_STATUSES,
} from "./rules.js";

const MINUTE_IN_MS = 60000;
const DAY_IN_MS = 86400000;

export function installDoses(patient, core, telegram) {
  const { db, now, csrf, requirePermission, saveOnce, stopWithError } = core;
  const { parseId, checkAllowedFields, readText, toPublic, sendData } = core;
  const { stopWithFieldError, checkRevision, checkQuery } =
    createRequestChecks(stopWithError);
  const findPage = createPageFinder(core);

  // --- Helpers ---------------------------------------------------------------

  function checkOwner(req) {
    if (!isOwner(req)) {
      stopWithError(
        403,
        "FORBIDDEN",
        "Only the patient owner manages their reminder consent and retries.",
      );
    }
  }

  // Accepts only a complete moment in UTC, such as "2026-12-17T02:00:00.000Z".
  function readTime(value, path) {
    const pattern = /^\d{4}-\d\d-\d\dT[0-2]\d:[0-5]\d:[0-5]\d(\.\d{1,3})?Z$/;
    const time = new Date(value);
    const isReal =
      pattern.test(value) &&
      !Number.isNaN(time.getTime()) &&
      // 31 February would silently become 3 March.
      time.toISOString().slice(0, 19) === value.slice(0, 19);
    if (!isReal) {
      stopWithFieldError(
        path,
        "Enter a valid explicit UTC timestamp ending in Z.",
      );
    }
    return time;
  }

  async function findDose(req, dbSession) {
    const dose = await db.findOne(
      "DoseOccurrence",
      { _id: parseId(req.params.doseId), patientId: req.patient._id },
      dbSession,
    );
    if (!dose) stopWithError(404, "NOT_FOUND", "Dose event not found.");
    return dose;
  }

  // Adds the name of the medicine, and leaves out the server's own fields.
  async function describeDose(dose, dbSession) {
    const version = await db.findOne(
      "ScheduleVersion",
      { _id: dose.scheduleVersionId, patientId: dose.patientId },
      dbSession,
    );
    if (!version) {
      stopWithError(
        503,
        "SCHEDULE_UNAVAILABLE",
        "The saved schedule version is unavailable.",
      );
    }
    const data = toPublic(dose);
    delete data.revision;
    delete data.reminderQueuedRevision;
    delete data.stockActionId;
    delete data.stockDeductionId;
    // Doses from before A3 existed have no stock status.
    const oldStatus =
      dose.state === "taken" ? "legacy_untracked" : "not_applicable";
    return {
      ...data,
      medicineText: version.sourceSnapshot.medicineText,
      strengthText: version.sourceSnapshot.strengthText,
      overdueUnconfirmed: dose.state === "pending" && dose.dueAtUTC < now(),
      stockSyncStatus: dose.stockSyncStatus ?? oldStatus,
    };
  }

  // --- The doses of a day ----------------------------------------------------

  patient.get("/doses", requirePermission("dose.read"), async (req, res) => {
    checkQuery(req, [
      "fromUTC",
      "toUTC",
      "date",
      "timezone",
      "state",
      "cursor",
      "limit",
    ]);
    const { date, from, to, timezone } = readDays(req);
    const days = {
      patientId: req.patient._id,
      dueAtUTC: { $gte: from, $lt: to },
    };
    const { state } = req.query;
    if (state && !DOSE_STATES.includes(state)) {
      stopWithError(400, "INVALID_QUERY", "Unknown dose state.");
    }

    const { rows, meta } = await findPage(
      req,
      "DoseOccurrence",
      { ...days, ...(state && { state }) },
      { sortField: "dueAtUTC", isOldestFirst: true },
    );
    const doses = await Promise.all(rows.map((dose) => describeDose(dose)));
    sendData(req, res, doses, 200, {
      ...meta,
      summary: await countDoses(days),
      fromUTC: from,
      toUTC: to,
      date,
      timezone,
      serverNow: now(),
    });
  });

  // Reads either one local date, or two moments. Without both, it is today.
  function readDays(req) {
    const { date: askedDate, fromUTC, toUTC } = req.query;
    const timezone = req.query.timezone || req.patient.timezone;
    checkTimeZone(timezone);

    if (fromUTC !== undefined || toUTC !== undefined) {
      if (askedDate) {
        stopWithFieldError(
          "date",
          "Choose a local date or an explicit UTC range, not both.",
        );
      }
      const from = readTime(fromUTC, "fromUTC");
      const to = readTime(toUTC, "toUTC");
      if (to <= from || to - from > DAYS_MAX * DAY_IN_MS) {
        stopWithFieldError(
          "toUTC",
          `Use a positive range of at most ${DAYS_MAX} elapsed days.`,
        );
      }
      return { date: null, from, to, timezone };
    }

    const today = Temporal.Instant.from(now().toISOString())
      .toZonedDateTimeISO(timezone)
      .toPlainDate()
      .toString();
    const date = askedDate || today;
    try {
      if (!/^\d{4}-\d\d-\d\d$/.test(date)) throw new Error("Not a date");
      const day = Temporal.PlainDate.from(date);
      const startOf = (one) =>
        new Date(one.toZonedDateTime(timezone).epochMilliseconds);
      // A day is not always 24 hours: some countries change their clocks.
      const from = startOf(day);
      const to = startOf(day.add({ days: 1 }));
      return { date, from, to, timezone };
    } catch {
      return stopWithFieldError("date", "Choose a valid local calendar date.");
    }
  }

  function checkTimeZone(timezone) {
    try {
      // "+06:00" is not a name, and would ignore changes of the clock.
      if (/^[+-]/.test(timezone)) throw new Error("Not a name");
      Temporal.Now.instant().toZonedDateTimeISO(timezone);
    } catch {
      stopWithFieldError("timezone", "Use a valid named IANA timezone.");
    }
  }

  // Counts all doses of these days, also the ones on other pages.
  async function countDoses(days) {
    const counts = await Promise.all(
      DOSE_STATES.map((state) =>
        db.count("DoseOccurrence", { ...days, state }),
      ),
    );
    const summary = Object.fromEntries(
      DOSE_STATES.map((state, index) => [state, counts[index]]),
    );
    const { $gte: from, $lt: to } = days.dueAtUTC;
    const untilNow = new Date(Math.min(to.getTime(), now().getTime()));
    summary.overdueUnconfirmed = await db.count("DoseOccurrence", {
      patientId: days.patientId,
      state: "pending",
      dueAtUTC: { $gte: from, $lt: untilNow },
    });
    return summary;
  }

  // --- One dose with its history ---------------------------------------------

  patient.get(
    "/doses/:doseId",
    requirePermission("dose.read"),
    async (req, res) => {
      checkQuery(req);
      const dose = await findDose(req);
      const actions = await findActions(req);
      const reminders = await findReminders(req);
      const data = {
        dose: await describeDose(dose),
        actions: actions.rows,
        nextActionCursor: actions.meta.nextCursor,
        reminders: reminders.rows,
        nextReminderCursor: reminders.meta.nextCursor,
      };
      sendData(req, res, data, 200, { serverNow: now() });
    },
  );

  patient.get(
    "/doses/:doseId/actions",
    requirePermission("dose.read"),
    async (req, res) => {
      checkQuery(req, ["cursor", "limit"]);
      await findDose(req);
      const { rows, meta } = await findActions(req);
      sendData(req, res, rows, 200, meta);
    },
  );

  patient.get(
    "/doses/:doseId/reminders",
    requirePermission("dose.read"),
    async (req, res) => {
      checkQuery(req, ["cursor", "limit"]);
      await findDose(req);
      const { rows, meta } = await findReminders(req);
      sendData(req, res, rows, 200, meta);
    },
  );

  const ofThisDose = (req) => ({
    patientId: req.patient._id,
    occurrenceId: parseId(req.params.doseId),
  });

  async function findActions(req) {
    const filter = ofThisDose(req);
    const page = await findPage(req, "DoseAction", filter);
    const userIds = page.rows.map((action) => action.actorUserId);
    const nameOf = await findNames(db, userIds);
    const rows = page.rows.map((action) => ({
      ...toPublic(action),
      actorName: nameOf(action.actorUserId),
    }));
    return { rows, meta: page.meta };
  }

  async function findReminders(req) {
    const filter = ofThisDose(req);
    const page = await findPage(req, "DoseReminderJob", filter);
    const rows = await Promise.all(page.rows.map(describeReminder));
    return { rows, meta: page.meta };
  }

  // Leaves out everything about the Telegram account itself.
  async function describeReminder(reminder) {
    const attempts = await db.findMany(
      "DoseReminderAttempt",
      { jobId: reminder._id, patientId: reminder.patientId },
      REMINDER_TRIES_MAX,
      undefined,
      { attemptNumber: 1 },
    );
    return {
      id: String(reminder._id),
      revision: reminder.revision,
      actionRevision: reminder.actionRevision,
      status: reminder.status,
      errorCode: reminder.errorCode,
      attemptCount: reminder.attemptCount,
      runAtUTC: reminder.runAtUTC,
      expiresAtUTC: reminder.expiresAtUTC,
      recipient: "patient_owner",
      attempts: attempts.map((attempt) => ({
        attemptNumber: attempt.attemptNumber,
        attemptedAt: attempt.attemptedAt,
        providerCallAt: attempt.providerCallAt || null,
        status: attempt.status,
        errorCode: attempt.errorCode || null,
      })),
    };
  }

  // --- Record what happened --------------------------------------------------
  //
  // Each route checks its own fields. saveAction then does the same for all
  // three: it changes the dose, the stock and the history together.

  patient.post(
    "/doses/:doseId/actions",
    csrf,
    requirePermission("dose.record"),
    async (req, res) => {
      const names = ["expectedRevision", "action", "clientRequestId"];
      const allowed = [...names, "effectiveAt"];
      const body = checkAllowedFields(req.body, allowed, names);
      if (!RECORDED_STATES.includes(body.action)) {
        stopWithFieldError("action", "Choose taken or skipped.");
      }
      const effectiveAt =
        body.effectiveAt === undefined
          ? null
          : readTime(body.effectiveAt, "effectiveAt");
      await saveAction(req, res, (dose) => {
        checkStillPending(dose);
        return { state: body.action, action: body.action, effectiveAt };
      });
    },
  );

  patient.post(
    "/doses/:doseId/snoozes",
    csrf,
    requirePermission("dose.record"),
    async (req, res) => {
      const names = ["expectedRevision", "minutes", "clientRequestId"];
      const body = checkAllowedFields(req.body, names, names);
      if (body.minutes !== SNOOZE_MINUTES) {
        const message = `The supported snooze is ${SNOOZE_MINUTES} minutes.`;
        stopWithFieldError("minutes", message);
      }
      await saveAction(req, res, (dose, time) => {
        checkStillPending(dose);
        checkCanSnooze(dose, time);
        const later = time.getTime() + SNOOZE_MINUTES * MINUTE_IN_MS;
        // Only the reminder moves. The dose keeps its own time.
        return {
          state: dose.state,
          action: "snoozed",
          snoozeCount: dose.snoozeCount + 1,
          reminderDueAtUTC: new Date(later),
        };
      });
    },
  );

  patient.post(
    "/doses/:doseId/corrections",
    csrf,
    requirePermission("dose.record"),
    async (req, res) => {
      const names = [
        "expectedRevision",
        "newState",
        "reason",
        "clientRequestId",
      ];
      const { newState, ...body } = checkAllowedFields(req.body, names, names);
      if (!CORRECTED_STATES.includes(newState)) {
        stopWithFieldError("newState", "Choose pending, taken or skipped.");
      }
      const reason = readText(body.reason, "reason", REASON_MAX_LENGTH);
      await saveAction(req, res, (dose) => {
        const isRecorded = RECORDED_STATES.includes(dose.state);
        if (!isRecorded || newState === dose.state) {
          stopWithError(
            409,
            "INVALID_CORRECTION",
            "Correct a taken/skipped record to a different state; prior history is retained.",
          );
        }
        const action =
          newState === "pending" ? "corrected_to_pending" : newState;
        return { state: newState, action, reason, isCorrection: true };
      });
    },
  );

  function checkStillPending(dose) {
    if (dose.state !== "pending") {
      stopWithError(
        409,
        "DOSE_ALREADY_RECORDED",
        "A terminal action already exists. Use a reasoned correction.",
      );
    }
  }

  function checkCanSnooze(dose, time) {
    if (dose.snoozeCount >= SNOOZES_MAX) {
      stopWithError(
        409,
        "SNOOZE_LIMIT",
        "This event already has three snoozes.",
      );
    }
    if (dose.reminderDueAtUTC > time) {
      stopWithError(
        409,
        "ALREADY_SNOOZED",
        "The current reminder is already deferred. Wait until it is due again.",
      );
    }
  }

  // `decide` gets the dose and the time, and returns what changes.
  async function saveAction(req, res, decide) {
    checkRevision(req.body.expectedRevision);
    // The history keeps the one-time key, so one press can never count twice.
    if (req.body.clientRequestId !== req.get("Idempotency-Key")) {
      stopWithFieldError(
        "clientRequestId",
        "Use the same UUID for clientRequestId and Idempotency-Key.",
      );
    }
    await saveOnce(
      req,
      res,
      "dose.record",
      (dbSession) => changeDose(req, decide, dbSession),
      200,
    );
  }

  async function changeDose(req, decide, dbSession) {
    const { expectedRevision, clientRequestId } = req.body;
    const time = now();
    const dose = await findDose(req, dbSession);
    checkCanBeRecorded(dose, time, expectedRevision);
    const change = decide(dose, time);
    checkEffectiveTime(change.effectiveAt, dose, time);

    // What `decide` does not mention stays the same.
    const { state, reason = "" } = change;
    const snoozeCount = change.snoozeCount ?? dose.snoozeCount;
    const reminderDueAtUTC = change.reminderDueAtUTC ?? dose.reminderDueAtUTC;
    const actionId = new mongoose.Types.ObjectId();
    const actionRevision = expectedRevision + 1;

    // A taken dose is subtracted from the stock (A3), and added back when it
    // turns out that it was not taken.
    const stock = await syncDoseStock(
      db,
      dose,
      state,
      {
        actorUserId: req.actorId,
        sourceDoseActionId: actionId,
        recordedAt: time,
        note: reason,
      },
      dbSession,
    );
    const ofThisPatient = { patientId: dose.patientId };
    const changed = await db.update(
      "DoseOccurrence",
      {
        ...ofThisPatient,
        _id: dose._id,
        actionRevision: expectedRevision,
        state: dose.state,
      },
      { state, actionRevision, reminderDueAtUTC, snoozeCount, ...stock },
      dbSession,
    );
    if (!changed) {
      stopWithError(
        409,
        "REVISION_CONFLICT",
        "The dose changed. Reload before retrying.",
      );
    }
    await db.insert(
      "DoseAction",
      {
        ...ofThisPatient,
        _id: actionId,
        occurrenceId: dose._id,
        revisionNumber: actionRevision,
        action: change.action,
        previousState: dose.state,
        newState: state,
        actorUserId: req.actorId,
        recordedAt: time,
        effectiveAt: change.effectiveAt || time,
        reason,
        isCorrection: Boolean(change.isCorrection),
        clientRequestId,
        reminderDueAtUTC,
        stockSyncStatus: stock.stockSyncStatus,
      },
      dbSession,
    );
    const ofThisOne = { ...ofThisPatient, occurrenceId: dose._id };
    await cancelReminders(ofThisOne, "DOSE_CHANGED", dbSession);
    return {
      dose: await describeDose(changed, dbSession),
      actionId: String(actionId),
      stockSyncStatus: stock.stockSyncStatus,
    };
  }

  function checkCanBeRecorded(dose, time, expectedRevision) {
    if (dose.actionRevision !== expectedRevision) {
      stopWithError(
        409,
        "REVISION_CONFLICT",
        "Reload the dose before recording another action.",
      );
    }
    if (dose.state === "cancelled") {
      stopWithError(
        409,
        "DOSE_CANCELLED",
        "A cancelled event cannot be recorded or corrected.",
      );
    }
    if (dose.dueAtUTC > time) {
      stopWithError(
        409,
        "DOSE_NOT_DUE",
        "This event is not due yet. Refresh when it reaches its saved time.",
      );
    }
  }

  function checkEffectiveTime(effectiveAt, dose, time) {
    if (!effectiveAt) return;
    if (effectiveAt > time || effectiveAt < dose.dueAtUTC) {
      stopWithFieldError(
        "effectiveAt",
        "Use a time between the scheduled due time and the server's current time.",
      );
    }
  }

  // Reminders that are still waiting are not needed any more.
  function cancelReminders(filter, errorCode, dbSession) {
    return db.updateMany(
      "DoseReminderJob",
      { ...filter, status: "pending" },
      { status: "suppressed", errorCode },
      dbSession,
    );
  }

  // --- Reminders of the owner ------------------------------------------------

  patient.get(
    "/dose-reminder-settings",
    requirePermission("dose.read"),
    async (req, res) => {
      checkQuery(req);
      sendData(req, res, await describeSettings(req));
    },
  );

  async function describeSettings(req, dbSession) {
    const settings = await db.findOne(
      "DoseReminderSettings",
      { patientId: req.patient._id },
      dbSession,
    );
    const link = await db.findOne(
      "ChannelLink",
      { userId: req.patient.ownerUserId, revokedAt: null },
      dbSession,
    );
    const worker = await db.findOne(
      "WorkerState",
      { name: "dose-reminders" },
      dbSession,
    );
    return {
      enabled: settings?.enabled || false,
      revision: settings?.revision ?? null,
      consentedAt: settings?.consentedAt || null,
      recipient: "patient_owner",
      configured: telegram.enabled,
      channelLinked: Boolean(link),
      workerLastActiveAt: worker?.lastActiveAt || null,
    };
  }

  patient.put(
    "/dose-reminder-settings",
    csrf,
    requirePermission("dose.record"),
    async (req, res) => {
      checkOwner(req);
      const names = ["expectedRevision", "enabled"];
      const allowed = [...names, "consent"];
      const body = checkAllowedFields(req.body, allowed, names);
      checkRevision(body.expectedRevision, "expectedRevision", true);
      if (typeof body.enabled !== "boolean") {
        stopWithFieldError("enabled", "Choose enabled or disabled.");
      }
      if (body.enabled && body.consent !== true) {
        stopWithFieldError(
          "consent",
          "Explicitly request generic dose reminders to the owner's linked private account.",
        );
      }
      await saveOnce(
        req,
        res,
        "dose.record",
        (dbSession) => saveSettings(req, body, dbSession),
        200,
      );
    },
  );

  async function saveSettings(req, { enabled, expectedRevision }, dbSession) {
    const patientId = req.patient._id;
    const settings = await db.findOne(
      "DoseReminderSettings",
      { patientId },
      dbSession,
    );
    if ((settings?.revision ?? null) !== expectedRevision) {
      stopWithError(
        409,
        "REVISION_CONFLICT",
        "Reload reminder preferences first.",
      );
    }
    if (settings?.enabled === enabled) return describeSettings(req, dbSession);

    const changes = { enabled, ...(enabled && { consentedAt: now() }) };
    if (settings) {
      await db.update(
        "DoseReminderSettings",
        { _id: settings._id, revision: expectedRevision },
        changes,
        dbSession,
      );
    } else {
      await db.insert(
        "DoseReminderSettings",
        { patientId, ownerUserId: req.actorId, ...changes },
        dbSession,
      );
    }
    await cancelReminders({ patientId }, "CONSENT_CHANGED", dbSession);
    return describeSettings(req, dbSession);
  }

  patient.post(
    "/doses/:doseId/reminders/:jobId/retry",
    csrf,
    requirePermission("dose.record"),
    async (req, res) => {
      checkOwner(req);
      const names = ["expectedRevision"];
      const body = checkAllowedFields(req.body, names, names);
      checkRevision(body.expectedRevision);
      await saveOnce(
        req,
        res,
        "dose.record",
        (dbSession) => sendReminderAgain(req, dbSession),
        200,
      );
    },
  );

  async function sendReminderAgain(req, dbSession) {
    const dose = await findDose(req, dbSession);
    const reminder = await db.findOne(
      "DoseReminderJob",
      { ...ofThisDose(req), _id: parseId(req.params.jobId) },
      dbSession,
    );
    if (!reminder) stopWithError(404, "NOT_FOUND", "Reminder not found.");
    const canBeSentAgain =
      UNSENT_STATUSES.includes(reminder.status) &&
      reminder.attemptCount < REMINDER_TRIES_MAX &&
      reminder.expiresAtUTC > now() &&
      dose.state === "pending" &&
      dose.actionRevision === reminder.actionRevision;
    if (!canBeSentAgain) {
      stopWithError(
        409,
        "RETRY_NOT_ALLOWED",
        "Only a definite unsent, current reminder within its window can be retried (maximum three attempts). Unknown/sent outcomes are not resent.",
      );
    }

    const settings = await db.findOne(
      "DoseReminderSettings",
      { patientId: req.patient._id, enabled: true },
      dbSession,
    );
    const link = await db.findOne(
      "ChannelLink",
      { userId: req.actorId, revokedAt: null },
      dbSession,
    );
    if (!telegram.enabled || !settings || !link) {
      stopWithError(
        409,
        "CHANNEL_NOT_READY",
        "Enable reminder consent and configure/link Telegram before explicitly retrying.",
      );
    }
    const changed = await db.update(
      "DoseReminderJob",
      {
        _id: reminder._id,
        revision: req.body.expectedRevision,
        status: reminder.status,
      },
      {
        status: "pending",
        errorCode: null,
        settingsRevision: settings.revision,
        channelLinkId: link._id,
        channelRevision: link.revision,
      },
      dbSession,
    );
    if (!changed) {
      stopWithError(
        409,
        "REVISION_CONFLICT",
        "Reload reminder history before retrying.",
      );
    }
    return {
      id: String(changed._id),
      status: changed.status,
      revision: changed.revision,
    };
  }
}
