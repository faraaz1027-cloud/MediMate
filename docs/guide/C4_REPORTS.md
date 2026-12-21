# C4 Reports

Owner: Sahir.

**What it does.** Shows how the doses went between two moments, keeps health notes, and
makes a PDF for the doctor.

## Files, in reading order

| Client (`client/src/features/reports`) | Job |
|---|---|
| `ReportsPage.jsx`, `reportDates.js` | The dates, and everything that belongs to them |
| `DoseChart.jsx` | One bar for each result |
| `SavedReports.jsx`, `ReportViewer.jsx` | Make, download and show the PDF |
| `HealthNotes.jsx`, `HealthNoteForm.jsx` | Health notes |

| Server | Job |
|---|---|
| `server/features/reports/routes.js` | All web addresses for C4 |
| `server/features/reports/collect-report.js` | Counts the doses and collects the facts |
| `server/features/reports/pdf.js` | Draws the PDF |
| `server/features/reports/rules.js` | Limits |
| `server/features/reports/models.js` | What is saved in the database |

**Saved in:** `HealthNote`, `HealthNoteRevision` (every version) and `ReportExport`.

## To change this, open that

| Change | File |
|---|---|
| The dates that the page starts with | `FIRST_REPORT_DAYS` in `reportDates.js` |
| The order or the words in the PDF | `getSections` in `pdf.js` |
| The colours in the PDF | `colors` in `pdf.js` |
| The words beside the bars | `bars` in `DoseChart.jsx` |

## Questions you may get

- **What is "Not confirmed"?** Nobody recorded the dose within the waiting time of C3. It does not mean skipped.
- **Does an old PDF change when a note changes?** No. It keeps the facts of the moment it was made. Make a new one.
- **How long is a PDF kept?** 24 hours. The server checks the rights again at each download.
- **What is left out of the PDF?** Handover notes, private medicine notes, contact details and ID numbers.
