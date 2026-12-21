// C4: draws the visit report as a PDF. Owner: Sahir.
// A doctor reads this, so it uses plain words, names and local times. It never
// prints ID numbers.
import PDFDocument from "pdfkit";
import { openSync } from "fontkit";
import { fileURLToPath } from "node:url";

const PAGES_MAX = 60;
const SIZE_MAX_BYTES = 4 * 1024 * 1024;

// The page is A4: 595 points wide and 842 points high.
const LEFT = 48;
const RIGHT = 547;
const TOP = 72;
const BOTTOM = 770;
const TEXT_LEFT = 190; // Where the text starts, to the right of the date.

const colors = {
  ink: "#14213d",
  muted: "#51607a",
  line: "#dce5f1",
  blue: "#174ca8",
  green: "#146c43",
  red: "#b3261e",
  amber: "#8a5200",
};

// This font has both English and Bengali letters.
const fontPath = fileURLToPath(
  new URL("../../assets/fonts/NotoSansBengali.ttf", import.meta.url),
);
const font = openSync(fontPath);

export class ReportPDFError extends Error {}

// "8:00 AM"
export function formatReportTime(value, timeZone) {
  const time = new Date(value).toLocaleTimeString("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  });
  // Some versions of Node put a special narrow space before AM and PM.
  return time.replace("\u202f", " ");
}

// "16 Dec 2026, 8:00 AM"
function formatMoment(value, timeZone) {
  const date = new Date(value).toLocaleDateString("en-GB", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return `${date}, ${formatReportTime(value, timeZone)}`;
}

const doseStates = {
  taken: "Taken",
  skipped: "Skipped",
  pending: "Not recorded",
  cancelled: "Cancelled",
};

const doseActions = {
  taken: "marked as taken",
  skipped: "marked as skipped",
  snoozed: "reminder moved 10 minutes",
  corrected_to_pending: "changed back to not recorded",
};

const taskEvents = {
  created: "created",
  edited: "changed",
  assigned: "given to someone else",
  accepted: "accepted",
  completed: "done",
  reopened: "opened again",
  acknowledged: "seen",
  note: "note added",
  note_edited: "note changed",
  note_deleted: "note deleted",
  followup_resolved: "missed dose checked",
};

// Each part of the report has a title and rows of [moment, text].
export function getSections(snapshot) {
  const { displayTimezone: timeZone } = snapshot;
  const by = (name) => (name ? ` by ${name}` : "");

  return [
    {
      title: "Doses",
      rows: snapshot.doses.map((dose) => [
        dose.dueAtUTC,
        `${dose.medicineText}: ${doseStates[dose.state]}`,
      ]),
    },
    {
      title: "Who recorded or changed a dose",
      rows: snapshot.actions.map((action) => {
        const dose = action.dueAtUTC
          ? `${action.medicineText}, ${formatMoment(action.dueAtUTC, timeZone)}`
          : action.medicineText;
        const correction = action.isCorrection ? " (correction)" : "";
        const what = doseActions[action.action] || action.action;
        return [
          action.recordedAt,
          `${dose}: ${what}${by(action.actorName)}${correction}`,
        ];
      }),
    },
    {
      title: "Prescriptions",
      rows: snapshot.prescriptions.map((prescription) => [
        prescription.at,
        prescription.inclusion === "source_for_selected_doses"
          ? `${prescription.title}, version ${prescription.versionNumber}. Confirmed earlier, and used for these doses`
          : `${prescription.title}, version ${prescription.versionNumber}. Confirmed`,
      ]),
    },
    {
      title: "Refills",
      rows: snapshot.refills.map((refill) => [
        refill.recordedAt,
        `${refill.medicineText}: ${refill.quantity} ${refill.unit}`,
      ]),
    },
    {
      title: "Visit and health notes",
      rows: snapshot.healthNotes.map((note) => [
        note.recordedAt,
        note.revision ? `${note.text} (edited)` : note.text,
      ]),
    },
    {
      title: "Care tasks",
      rows: snapshot.caregiverActivity.map((event) => {
        const what = taskEvents[event.eventType] || "changed";
        return [
          event.occurredAt,
          `${event.taskTitle}: ${what}${by(event.actorName)}`,
        ];
      }),
    },
  ];
}

// A missing letter would be printed as an empty box, so stop instead.
function checkLetters(snapshot, sections) {
  const texts = sections.flatMap((section) =>
    section.rows.map((row) => row[1]),
  );
  for (const letter of [snapshot.patientName, ...texts].join("\n")) {
    const isSpace = /[\n\r\t]/.test(letter);
    if (!isSpace && !font.hasGlyphForCodePoint(letter.codePointAt(0))) {
      throw new ReportPDFError(
        "The report has a symbol that cannot be printed, such as an emoji. Remove it from the note or the title and try again.",
      );
    }
  }
}

function drawTop(doc, snapshot) {
  const { displayTimezone: timeZone } = snapshot;
  const place = timeZone === "Asia/Dhaka" ? "Bangladesh time" : timeZone;
  const from = formatMoment(snapshot.fromUTC, timeZone);
  const to = formatMoment(snapshot.toUTC, timeZone);

  doc.fontSize(22).fillColor(colors.ink).text("Visit report", LEFT, TOP);
  doc.moveDown(0.2);
  doc.fontSize(14).text(snapshot.patientName);
  doc.moveDown(0.3);
  doc.fontSize(10).fillColor(colors.muted);
  doc.text(`${from} to ${to} (${place})`);
  doc.text(`Made on ${formatMoment(snapshot.dataCutoffUTC, timeZone)}`);
  doc.moveDown(0.8);
}

function drawCounts(doc, snapshot) {
  const counts = [
    { label: "Taken", value: snapshot.taken, color: colors.green },
    { label: "Skipped", value: snapshot.skipped, color: colors.red },
    {
      label: "Not confirmed",
      value: snapshot.overdueUnconfirmed,
      color: colors.amber,
    },
    { label: "Waiting", value: snapshot.pending, color: colors.muted },
  ];
  const gap = 10;
  const width = (RIGHT - LEFT - gap * (counts.length - 1)) / counts.length;
  const height = 58;
  const top = doc.y;

  counts.forEach(({ label, value, color }, index) => {
    const left = LEFT + index * (width + gap);
    doc.roundedRect(left, top, width, height, 6).stroke(colors.line);
    doc
      .fontSize(18)
      .fillColor(color)
      .text(String(value), left + 12, top + 7, { lineBreak: false });
    doc
      .fontSize(9)
      .fillColor(colors.muted)
      .text(label, left + 12, top + 36, { lineBreak: false });
  });

  doc.fontSize(9).fillColor(colors.muted);
  doc.text(
    `Not confirmed means that nobody recorded the dose within ${snapshot.delayMinutes} minutes. It does not mean that it was skipped. ` +
      `Cancelled doses are not counted: ${snapshot.cancelled}. ` +
      "Waiting means that the time has not come yet, or has only just passed. " +
      "This report helps you talk with your doctor. It gives no treatment advice.",
    LEFT,
    top + height + 10,
    { width: RIGHT - LEFT },
  );
}

function drawSection(doc, { title, rows }, timeZone) {
  // Keep a title together with at least its first row.
  if (doc.y > BOTTOM - 70) doc.addPage();
  doc.moveDown(1.2);
  doc.fontSize(13).fillColor(colors.blue).text(title, LEFT);
  doc.moveDown(0.3);
  doc.fontSize(9.5);

  if (rows.length === 0) {
    doc.fillColor(colors.muted).text("Nothing recorded in these dates.");
    return;
  }
  for (const [moment, text] of rows) {
    const width = RIGHT - TEXT_LEFT;
    const height = doc.heightOfString(text, { width });
    if (doc.y + height > BOTTOM) doc.addPage();
    const top = doc.y;
    doc
      .fillColor(colors.muted)
      .text(formatMoment(moment, timeZone), LEFT, top, { lineBreak: false });
    doc.fillColor(colors.ink).text(text, TEXT_LEFT, top, { width });
    doc.y = top + height + 5;
  }
  doc.x = LEFT;
}

function drawPageNumbers(doc) {
  const { count } = doc.bufferedPageRange();
  for (let index = 0; index < count; index += 1) {
    doc.switchToPage(index);
    // Without a margin, text this low does not start a new page.
    doc.page.margins.bottom = 0;
    doc
      .fontSize(8)
      .fillColor(colors.muted)
      .text(
        `MediMate, private report. Page ${index + 1} of ${count}`,
        LEFT,
        808,
        {
          lineBreak: false,
        },
      );
  }
}

// Collects the finished PDF. Stops when it becomes too large.
function collectBytes(doc) {
  const chunks = [];
  let size = 0;
  return new Promise((resolve, reject) => {
    doc.on("data", (chunk) => {
      size += chunk.length;
      if (size <= SIZE_MAX_BYTES) {
        chunks.push(chunk);
        return;
      }
      doc.destroy();
      reject(
        new ReportPDFError("This report is too large. Choose fewer days."),
      );
    });
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
}

export async function renderVisitPDF(snapshot) {
  const sections = getSections(snapshot);
  checkLetters(snapshot, sections);

  // The same records must always give the same file, so use the saved time.
  const madeAt = new Date(snapshot.dataCutoffUTC);
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: TOP, bottom: 842 - BOTTOM, left: LEFT, right: 595 - RIGHT },
    bufferPages: true,
    info: {
      Title: "MediMate visit report",
      Author: "MediMate",
      CreationDate: madeAt,
      ModDate: madeAt,
    },
  });
  const finished = collectBytes(doc);

  doc.font(fontPath);
  drawTop(doc, snapshot);
  drawCounts(doc, snapshot);
  for (const section of sections) {
    drawSection(doc, section, snapshot.displayTimezone);
  }

  if (doc.bufferedPageRange().count > PAGES_MAX) {
    doc.destroy();
    throw new ReportPDFError("This report is too long. Choose fewer days.");
  }
  drawPageNumbers(doc);
  doc.end();
  return finished;
}
