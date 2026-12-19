# A2 Schedules

Owner: Sadat.

**What it does.** Plans every dose of one medicine from a confirmed prescription. The person
sees the whole plan before it is saved, and can pause, resume or change it later.

## Files, in reading order

| Client (`client/src/features/schedules`) | Job |
|---|---|
| `SchedulesPage.jsx` | Chooses the screen from the address |
| `ScheduleList.jsx` | The list |
| `ScheduleForm.jsx` | Make a schedule, or change one |
| `DoseTimes.jsx` | Fixed times, or every few hours |
| `PrescriptionSummary.jsx` | The prescription beside the form |
| `SchedulePreview.jsx`, `DoseDays.jsx` | The plan, day by day |
| `ScheduleDetails.jsx`, `UpcomingDoses.jsx` | One schedule and its next 7 days |
| `PauseDialog.jsx`, `ResumeForm.jsx` | Pause and resume |
| `ScheduleHistory.jsx` | All doses and earlier versions |
| `scheduleText.js` | Turns a schedule into words |

| Server | Job |
|---|---|
| `server/features/schedules/routes.js` | All web addresses for A2: plan, confirm, pause, resume |
| `server/features/schedules/rules.js` | Limits, and the warning when the times do not match the prescription |
| `server/features/schedules/dose-times.js` | Works out the time of every dose |
| `server/features/schedules/models.js` | What is saved in the database |

**Saved in:** `Schedule`, `ScheduleVersion`, `SchedulePreview` and `DoseOccurrence` (one for
each dose).

## Bangladesh time

People choose a date and a time in Bangladesh. The server saves UTC, which is 6 hours
earlier. `client/src/shared/dates.js` is the only file that converts:

| You choose | `toUtc` gives |
|---|---|
| 17 Dec 2026, 6:00 AM | `2026-12-17T00:00:00.000Z` |

`formatDateTime` does the opposite when a time is shown.

## To change this, open that

| Change | File |
|---|---|
| How dates look | `client/src/shared/dates.js` |
| The longest course (90 days) | `COURSE_MAX_DAYS` in `rules.js` on the server, and the hint in `ScheduleForm.jsx` |
| How many days a plan shows at first | `DAYS_SHOWN` in `DoseDays.jsx` |
| The warning when times do not match the prescription | `timingWarning` in `rules.js` on the server |

## Questions you may get

- **Why is there a plan before saving?** A wrong time is easy to miss in a form and easy to see in a list of doses. The plan is valid for 15 minutes.
- **What if the prescription changes after the plan?** The server compares both and refuses. Make a new plan.
- **Does the end count?** No. A dose exactly at the end time is not included.
- **What happens to earlier doses when a schedule is paused or changed?** They stay. Only planned doses after that moment stop.
- **Why do the old times sometimes not fill in?** The old schedule used the clock of another place, so its times would be wrong here.
- **Why does the form offer "Add to my cabinet"?** Every dose must point to a medicine in the cabinet, so that stock, labels and ingredients belong to it. The button (`client/src/features/cabinet/AddToCabinet.jsx`) adds the medicine as written on the prescription, and links it at once. When the cabinet already has that name, it offers that medicine instead, so it is never saved twice.
