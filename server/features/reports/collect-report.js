// C4: collects the facts for a report. Owner: Sahir.
//
// The numbers on the page and the PDF both come from here, so they can never
// differ. The PDF also gets the lists behind those numbers.
import { findNames } from "../../core/people.js";
import { findDoses, findMissedDoses } from "../doses/dose-names.js";
import { fromMicros } from "../stock/ledger.js";
import { formatReportTime } from "./pdf.js";
import {
  ALL_ROWS_MAX,
  COUNTED_DOSES_MAX,
  DELAY_FIRST_MINUTES,
  DOSES_MAX,
  NOTES_MAX,
  REPORT_MAX_BYTES,
  ROWS_MAX,
} from "./rules.js";

const MINUTE_IN_MS = 60000;
const OLDEST_FIRST = { createdAt: 1, _id: 1 };

export function createReportCollector({ db, now, stopWithError }) {
  // `range` is { from, to, displayTimezone }.

  // --- The numbers -----------------------------------------------------------

  async function countDoses(patient, range, dbSession) {
    const { report } = await startReport(
      patient,
      range,
      COUNTED_DOSES_MAX,
      dbSession,
    );
    return report;
  }

  async function startReport(patient, range, dosesMax, dbSession) {
    const patientId = patient._id;
    const time = now();
    const doses = await findRows(
      "DoseOccurrence",
      { patientId, dueAtUTC: { $gte: range.from, $lt: range.to } },
      dbSession,
      dosesMax,
      { dueAtUTC: 1, _id: 1 },
    );
    const settings = await db.findOne(
      "FollowupSettings",
      { patientId },
      dbSession,
    );
    const delayMinutes = settings?.delayMinutes ?? DELAY_FIRST_MINUTES;
    const counts = {
      taken: 0,
      skipped: 0,
      pending: 0,
      overdueUnconfirmed: 0,
      cancelled: 0,
    };
    for (const dose of doses) counts[getResult(dose, delayMinutes, time)] += 1;

    const scheduled = doses.length - counts.cancelled;
    const report = {
      patientId: String(patientId),
      patientName: patient.displayName,
      fromUTC: range.from.toISOString(),
      toUTC: range.to.toISOString(),
      displayTimezone: range.displayTimezone,
      dataCutoffUTC: time.toISOString(),
      // Changes when the meaning of the numbers changes, so that two reports are
      // never compared by mistake.
      metricDefinitionVersion: "c4-v1",
      delayMinutes,
      delaySource: settings
        ? "Current saved follow-up delay"
        : "Default delay (no saved follow-up preference)",
      followupEnabled: settings?.enabled ?? false,
      ...counts,
      scheduled,
      coverage: scheduled
        ? "recorded_occurrences_only"
        : "no_scheduled_occurrences",
    };
    return { report, doses, time };
  }

  // Which number does a dose belong to? A dose without an answer is never
  // counted as skipped.
  function getResult(dose, delayMinutes, time) {
    if (["taken", "skipped", "cancelled"].includes(dose.state)) {
      return dose.state;
    }
    if (dose.state !== "pending") {
      stopBecauseIncomplete(
        "An occurrence has an unsupported state; report totals are unavailable.",
      );
    }
    const afterDelay = dose.dueAtUTC.getTime() + delayMinutes * MINUTE_IN_MS;
    const reminderTime = dose.reminderDueAtUTC?.getTime() ?? 0;
    const isLate = Math.max(afterDelay, reminderTime) <= time.getTime();
    return isLate ? "overdueUnconfirmed" : "pending";
  }

  // --- The lists for the PDF -------------------------------------------------

  async function collectReport(patient, range, dbSession) {
    const patientId = patient._id;
    const { report, doses, time } = await startReport(
      patient,
      range,
      DOSES_MAX,
      dbSession,
    );
    const inRange = (field) => ({
      patientId,
      [field]: { $gte: range.from, $lt: range.to, $lte: time },
    });
    const find = (model, filter, maximum, sort) =>
      findRows(model, filter, dbSession, maximum, sort);

    const notes = await find("HealthNote", inRange("recordedAt"), NOTES_MAX, {
      recordedAt: 1,
      _id: 1,
    });
    const confirmed = await find("PrescriptionVersion", inRange("confirmedAt"));
    const refills = await find("StockTransaction", {
      ...inRange("recordedAt"),
      reason: "refill",
    });
    const taskEvents = await find("TaskEvent", inRange("occurredAt"));
    const actions = await find("DoseAction", inRange("recordedAt"));
    const userIds = [...taskEvents, ...actions].map((row) => row.actorUserId);
    const nameOf = await findNames(db, userIds, dbSession);

    const versions = await findVersions(patientId, doses, dbSession);
    report.doses = doses.map((dose) => ({
      occurrenceId: String(dose._id),
      dueAtUTC: dose.dueAtUTC.toISOString(),
      medicineText:
        versions.get(String(dose.scheduleVersionId)).sourceSnapshot
          ?.medicineText || "Medicine source text unavailable",
      state: dose.state,
    }));
    report.prescriptions = await describePrescriptions(
      patientId,
      confirmed,
      versions,
      dbSession,
    );
    report.refills = await describeRefills(patientId, refills, dbSession);
    report.healthNotes = notes.map((note) => ({
      id: String(note._id),
      text: note.text,
      recordedAt: note.recordedAt.toISOString(),
      revision: note.revision,
    }));
    report.caregiverActivity = await describeTaskEvents(
      patientId,
      taskEvents,
      { nameOf, range },
      dbSession,
    );
    report.actions = await describeActions(
      patientId,
      actions,
      nameOf,
      dbSession,
    );
    checkSize(report);
    return report;
  }

  // Returns a Map from ID to the schedule version of each dose.
  async function findVersions(patientId, doses, dbSession) {
    const ids = [
      ...new Set(doses.map((dose) => String(dose.scheduleVersionId))),
    ];
    const versions = new Map();
    for (const _id of ids) {
      const version = await db.findOne(
        "ScheduleVersion",
        { _id, patientId },
        dbSession,
      );
      if (!version) {
        stopBecauseIncomplete("A saved dose source is unavailable.");
      }
      versions.set(_id, version);
    }
    return versions;
  }

  // Prescriptions that were confirmed in these dates, and also older ones when
  // the doses come from them. `inclusion` says which of the two it is.
  async function describePrescriptions(
    patientId,
    confirmed,
    scheduleVersions,
    dbSession,
  ) {
    const found = new Map();
    for (const version of confirmed) {
      const inclusion = "confirmed_in_range";
      found.set(String(version._id), { ...version, inclusion });
    }
    for (const { sourceSnapshot } of scheduleVersions.values()) {
      const _id = sourceSnapshot?.prescriptionVersionId;
      if (!_id || found.has(_id)) continue;
      const version = await db.findOne(
        "PrescriptionVersion",
        { _id, patientId },
        dbSession,
      );
      if (!version) stopBecauseNoPrescription();
      found.set(_id, { ...version, inclusion: "source_for_selected_doses" });
    }

    const described = [];
    for (const version of found.values()) {
      const prescription = await db.findOne(
        "Prescription",
        { _id: version.prescriptionId, patientId },
        dbSession,
      );
      if (!prescription || !version.confirmedAt) stopBecauseNoPrescription();
      described.push({
        id: String(version._id),
        at: version.confirmedAt.toISOString(),
        title: prescription.title,
        versionNumber: version.versionNumber,
        status: version.status,
        inclusion: version.inclusion,
      });
    }
    return described;
  }

  async function describeRefills(patientId, refills, dbSession) {
    const described = [];
    for (const refill of refills) {
      const medicine = await db.findOne(
        "CabinetItem",
        { _id: refill.cabinetItemId, patientId },
        dbSession,
      );
      described.push({
        id: String(refill._id),
        recordedAt: refill.recordedAt.toISOString(),
        medicineText: medicine?.displayName || "Medicine unavailable",
        quantity: fromMicros(refill.deltaMicros),
        unit: refill.unit,
      });
    }
    return described;
  }

  // Only the title of a task and what happened to it. Handover notes, private
  // medicine notes and contact details never go into a report.
  async function describeTaskEvents(
    patientId,
    events,
    { nameOf, range },
    dbSession,
  ) {
    const titles = await nameTasks(patientId, events, range, dbSession);
    return events.map((event) => ({
      id: String(event._id),
      taskId: String(event.taskId),
      taskTitle: titles.get(String(event.taskId)) || "Care task",
      eventType: event.eventType,
      occurredAt: event.occurredAt.toISOString(),
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      actorUserId: event.actorUserId ? String(event.actorUserId) : null,
      actorName: nameOf(event.actorUserId),
    }));
  }

  // Returns a Map from task ID to its title. All automatic tasks are saved with
  // the same title, so these get the medicine and the time of the missed dose.
  async function nameTasks(patientId, events, { displayTimezone }, dbSession) {
    const taskIds = [...new Set(events.map((event) => String(event.taskId)))];
    if (taskIds.length === 0) return new Map();
    const tasks = await db.findMany(
      "Task",
      { _id: { $in: taskIds }, patientId },
      taskIds.length,
      dbSession,
    );
    const missedDoseIds = tasks.map((task) => task.followupId);
    const missedDoses = await findMissedDoses(
      db,
      patientId,
      missedDoseIds,
      dbSession,
    );
    const titles = new Map();
    for (const task of tasks) {
      const dose = missedDoses.get(String(task.followupId));
      const title = dose
        ? `Check ${dose.medicineText}, ${formatReportTime(dose.dueAtUTC, displayTimezone)}`
        : task.title;
      titles.set(String(task._id), title);
    }
    return titles;
  }

  // A dose that was recorded in these dates can itself be from before them.
  async function describeActions(patientId, actions, nameOf, dbSession) {
    const doseIds = actions.map((action) => action.occurrenceId);
    const doses = await findDoses(db, patientId, doseIds, dbSession);
    return actions.map((action) => {
      const dose = doses.get(String(action.occurrenceId));
      return {
        id: String(action._id),
        occurrenceId: String(action.occurrenceId),
        medicineText: dose?.medicineText || "Medicine name not available",
        dueAtUTC: dose?.dueAtUTC.toISOString() || null,
        action: action.action,
        recordedAt: action.recordedAt.toISOString(),
        isCorrection: Boolean(action.isCorrection),
        actorName: nameOf(action.actorUserId),
      };
    });
  }

  // --- Limits ----------------------------------------------------------------

  async function findRows(
    model,
    filter,
    dbSession,
    maximum = ROWS_MAX,
    sort = OLDEST_FIRST,
  ) {
    const rows = await db.findMany(model, filter, maximum + 1, dbSession, sort);
    if (rows.length > maximum) {
      stopWithError(
        422,
        "VALIDATION_ERROR",
        "This range exceeds the report record limit. Choose a shorter range; records are never silently omitted.",
      );
    }
    return rows;
  }

  function checkSize(report) {
    const rowCount =
      report.doses.length +
      report.actions.length +
      report.prescriptions.length +
      report.refills.length +
      report.healthNotes.length +
      report.caregiverActivity.length;
    const bytes = Buffer.byteLength(JSON.stringify(report));
    if (rowCount > ALL_ROWS_MAX || bytes > REPORT_MAX_BYTES) {
      stopWithError(
        422,
        "VALIDATION_ERROR",
        "This report exceeds the record/size limit. Choose a shorter range.",
      );
    }
  }

  // An incomplete report could mislead a doctor, so there is none.
  function stopBecauseIncomplete(message) {
    stopWithError(503, "REPORT_SOURCE_UNAVAILABLE", message);
  }

  function stopBecauseNoPrescription() {
    stopBecauseIncomplete("A prescription source is unavailable.");
  }

  return { countDoses, collectReport, findRows };
}
