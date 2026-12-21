// C4 Reports: the numbers for some dates, health notes, and PDF reports.
// Owner: Sahir. collect-report.js collects the facts, and pdf.js draws them.
import { createRequestChecks } from "../../core/request-checks.js";
import { createReportCollector } from "./collect-report.js";
import { ReportPDFError, renderVisitPDF } from "./pdf.js";
import {
  DAYS_MAX,
  NOTES_MAX,
  NOTE_MAX_LENGTH,
  PAGE_SIZE,
  REASON_MAX_LENGTH,
  REPORT_KEPT_MS,
} from "./rules.js";

const DAY_IN_MS = 86400000;

export function installReports(patient, core) {
  const { db, now, csrf, requirePermission, saveOnce, stopWithError } = core;
  const { checkAccess, parseId, checkAllowedFields, readText } = core;
  const { toPublic, sendData } = core;
  const { checkRevision, checkQuery } = createRequestChecks(stopWithError);
  const { countDoses, collectReport, findRows } = createReportCollector(core);

  // --- Read the request ------------------------------------------------------

  function stopBecauseInvalid(message) {
    stopWithError(422, "VALIDATION_ERROR", message);
  }

  // Accepts only a complete moment in UTC, such as "2026-12-17T02:00:00.000Z".
  function readTime(value) {
    const pattern = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/;
    const time = new Date(value);
    const isReal =
      pattern.test(value) &&
      !Number.isNaN(time.getTime()) &&
      // 31 February would silently become 3 March.
      time.toISOString().slice(0, 19) === value.slice(0, 19);
    if (!isReal) {
      stopBecauseInvalid("Use valid explicit UTC timestamps ending in Z.");
    }
    return time;
  }

  function readRange(fromUTC, toUTC, displayTimezone) {
    const from = readTime(fromUTC);
    const to = readTime(toUTC);
    if (to <= from || to - from > DAYS_MAX * DAY_IN_MS) {
      stopBecauseInvalid(
        `Choose a positive range of at most ${DAYS_MAX} days.`,
      );
    }
    if (typeof displayTimezone !== "string" || displayTimezone.length > 100) {
      stopBecauseInvalid("Choose an IANA display timezone.");
    }
    try {
      new Intl.DateTimeFormat("en", { timeZone: displayTimezone }).format();
    } catch {
      stopBecauseInvalid("Choose a valid IANA display timezone.");
    }
    return { from, to, displayTimezone };
  }

  function readQueryRange(req) {
    checkQuery(req, ["fromUTC", "toUTC", "timezone"]);
    const { fromUTC, toUTC, timezone } = req.query;
    return readRange(fromUTC, toUTC, timezone);
  }

  // --- The numbers -----------------------------------------------------------

  patient.get(
    "/analytics",
    requirePermission("report.read"),
    async (req, res) => {
      const range = readQueryRange(req);
      const report = await db.transaction((dbSession) =>
        countDoses(req.patient, range, dbSession),
      );
      sendData(req, res, report);
    },
  );

  // --- Health notes ----------------------------------------------------------

  patient.get(
    "/health-notes",
    requirePermission("report.read"),
    async (req, res) => {
      const { from, to } = readQueryRange(req);
      const notes = await findRows(
        "HealthNote",
        { patientId: req.patient._id, recordedAt: { $gte: from, $lt: to } },
        undefined,
        NOTES_MAX,
        { recordedAt: -1, _id: -1 },
      );
      sendData(req, res, notes.map(toPublic));
    },
  );

  patient.post(
    "/health-notes",
    csrf,
    requirePermission("report.write"),
    async (req, res) => {
      const names = ["text", "recordedAt"];
      const body = checkAllowedFields(req.body, names, names);
      const text = readText(body.text, "text", NOTE_MAX_LENGTH);
      const recordedAt = readTime(body.recordedAt);
      if (recordedAt > now()) {
        stopBecauseInvalid("Health notes cannot be future dated.");
      }
      await saveOnce(req, res, "report.write", async (dbSession) => {
        const note = await db.insert(
          "HealthNote",
          {
            patientId: req.patient._id,
            text,
            recordedAt,
            authorUserId: req.actorId,
          },
          dbSession,
        );
        await keepVersion(req, note, "Created", dbSession);
        return toPublic(note);
      });
    },
  );

  patient.patch(
    "/health-notes/:noteId",
    csrf,
    requirePermission("report.write"),
    async (req, res) => {
      const names = ["expectedRevision", "text", "reason"];
      const body = checkAllowedFields(req.body, names, names);
      checkRevision(body.expectedRevision);
      const text = readText(body.text, "text", NOTE_MAX_LENGTH);
      const reason = readText(body.reason, "reason", REASON_MAX_LENGTH);

      async function changeNote(dbSession) {
        const filter = {
          _id: parseId(req.params.noteId),
          patientId: req.patient._id,
        };
        if (!(await db.findOne("HealthNote", filter, dbSession))) {
          stopWithError(404, "NOT_FOUND", "Note not found.");
        }
        const note = await db.update(
          "HealthNote",
          { ...filter, revision: body.expectedRevision },
          { text, editedAt: now() },
          dbSession,
        );
        if (!note) {
          stopWithError(
            409,
            "REVISION_CONFLICT",
            "Reload the note before editing.",
          );
        }
        await keepVersion(req, note, reason, dbSession);
        return toPublic(note);
      }
      await saveOnce(req, res, "report.write", changeNote, 200);
    },
  );

  // An old text is never lost. Every version is kept, with the reason.
  async function keepVersion(req, note, reason, dbSession) {
    await db.insert(
      "HealthNoteRevision",
      {
        patientId: req.patient._id,
        noteId: note._id,
        revisionNumber: note.revision,
        text: note.text,
        reason,
        actorUserId: req.actorId,
        recordedAt: now(),
      },
      dbSession,
    );
  }

  // --- PDF reports -----------------------------------------------------------

  patient.post(
    "/report-exports",
    csrf,
    requirePermission("report.read"),
    async (req, res) => {
      const names = ["fromUTC", "toUTC", "displayTimezone"];
      const body = checkAllowedFields(req.body, names, names);
      const range = readRange(body.fromUTC, body.toUTC, body.displayTimezone);
      await saveOnce(req, res, "report.read", async (dbSession) => {
        const snapshot = await collectReport(req.patient, range, dbSession);
        const generatedAt = now();
        const report = await db.insert(
          "ReportExport",
          {
            patientId: req.patient._id,
            createdBy: req.actorId,
            status: "ready",
            snapshot,
            pdfBytes: await drawPDF(snapshot),
            generatedAt,
            expiresAt: new Date(generatedAt.getTime() + REPORT_KEPT_MS),
          },
          dbSession,
        );
        return { id: String(report._id), status: "ready" };
      });
    },
  );

  async function drawPDF(snapshot) {
    try {
      return await renderVisitPDF(snapshot);
    } catch (error) {
      if (error instanceof ReportPDFError) stopBecauseInvalid(error.message);
      throw error;
    }
  }

  async function findReport(req) {
    const report = await db.findOne("ReportExport", {
      _id: parseId(req.params.reportId),
      patientId: req.patient._id,
    });
    if (!report) stopWithError(404, "NOT_FOUND", "Report not found.");
    if (report.expiresAt <= now()) {
      stopWithError(
        410,
        "REPORT_EXPIRED",
        "This report expired. Generate a new export.",
      );
    }
    return report;
  }

  patient.get(
    "/report-exports",
    requirePermission("report.read"),
    async (req, res) => {
      checkQuery(req, ["cursor", "before"]);
      const filter = { patientId: req.patient._id };
      // "cursor" is the name that every list uses. "before" is the older name.
      const before = req.query.cursor || req.query.before;
      if (before) filter._id = { $lt: parseId(before) };
      // One more than a page, to know whether the list goes on.
      const found = await db.findMany(
        "ReportExport",
        filter,
        PAGE_SIZE + 1,
        undefined,
        { _id: -1 },
      );
      const rows = found.slice(0, PAGE_SIZE);
      const next = found.length > PAGE_SIZE ? String(rows.at(-1)._id) : null;
      const exports = rows.map((report) => ({
        id: String(report._id),
        generatedAt: report.generatedAt,
        expiresAt: report.expiresAt,
        expired: report.expiresAt <= now(),
        fromUTC: report.snapshot.fromUTC,
        toUTC: report.snapshot.toUTC,
      }));
      sendData(req, res, { exports, next }, 200, { nextCursor: next });
    },
  );

  patient.get(
    "/report-exports/:reportId",
    requirePermission("report.read"),
    async (req, res) => {
      const report = await findReport(req);
      sendData(req, res, {
        id: String(report._id),
        status: report.status,
        snapshot: report.snapshot,
        generatedAt: report.generatedAt,
        expiresAt: report.expiresAt,
      });
    },
  );

  // The PDF itself, as a file.
  patient.get(
    "/report-exports/:reportId/content",
    requirePermission("report.read"),
    async (req, res) => {
      const { _id, pdfBytes } = await findReport(req);
      // Finding a large file takes a moment. Access may have ended meanwhile.
      await checkAccess(req, "report.read");
      res.set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="MediMate-visit-${_id}.pdf"`,
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
      });
      // MongoDB wraps the bytes in its own kind of object.
      const isPlain = Buffer.isBuffer(pdfBytes);
      res.send(isPlain ? pdfBytes : Buffer.from(pdfBytes.buffer));
    },
  );
}
