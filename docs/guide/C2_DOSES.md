# C2 Doses

Owner: Sahir.

**What it does.** Shows the doses of one day, and records each dose as taken or skipped.
The owner can get a reminder on Telegram.

## Files, in reading order

| Client (`client/src/features/doses`) | Job |
|---|---|
| `DosesPage.jsx` | Loads one day |
| `NextSteps.jsx` | What to do first, and low stock |
| `DayPicker.jsx`, `DaySummary.jsx` | Choose the day, and "2 of 5 taken" |
| `DoseGroups.jsx`, `DoseRow.jsx` | Time to record, Later and Done |
| `DoseDetails.jsx`, `ChangeRecordForm.jsx` | What happened to one dose, and a correction |
| `ReminderSettings.jsx` | Turn reminders on or off |
| `doseText.js`, `useDoseChange.js` | The sentences, and saving one action |

| Server | Job |
|---|---|
| `server/features/doses/routes.js` | All web addresses for C2 |
| `server/features/doses/reminders.js` | Finds and sends the reminders |
| `server/features/doses/rules.js` | Limits and allowed answers |
| `server/features/doses/dose-names.js` | Finds the medicine name of a dose |
| `server/features/doses/models.js` | What is saved in the database |

**Saved in:** `DoseOccurrence` (the dose), `DoseAction` (history) and `DoseReminderJob`.

## To change this, open that

| Change | File |
|---|---|
| The words for a status | `getStatus` in `doseText.js` |
| The sentences in the details | `describeAction` in `doseText.js` |
| How long a reminder moves | `SNOOZE_MINUTES` in `DoseRow.jsx`, and in `rules.js` on the server |
| How often the list loads again | `REFRESH_SECONDS` in `client/src/shared/useRefresh.js` |

## Questions you may get

- **Is a dose without an answer skipped?** No. It stays "Not recorded" until someone records it.
- **What does "Remind again" change?** Only the reminder. The dose time stays the same.
- **Can a mistake be corrected?** Yes, with a reason. The first record stays in the history.
- **Why is there no Refresh button?** The list loads again when the day or filter changes, every minute, and when you come back to the window.
