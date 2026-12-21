# C3 Missed doses

Owner: Sahir.

**What it does.** When nobody records a dose in time, a caregiver is asked to check on the
patient and save the result.

## Files, in reading order

| Client (`client/src/features/missed-doses`) | Job |
|---|---|
| `MissedDosesPage.jsx`, `MissedDoseList.jsx` | The list. What still needs someone comes first |
| `MissedDoseDetails.jsx`, `ResultForm.jsx` | One missed dose, and the result of the check |
| `FollowUpSettings.jsx`, `FollowUpSettingsForm.jsx` | Who checks, and how long to wait |
| `missedDoseText.js` | All words for a status, a result and a dose |

| Server | Job |
|---|---|
| `server/features/missed-doses/routes.js` | All web addresses for C3 |
| `server/features/missed-doses/find-missed-doses.js` | Finds missed doses and makes the task. The server runs it by itself |
| `server/features/missed-doses/who-may-check.js` | Who may be asked to check |
| `server/features/missed-doses/rules.js` | Limits and allowed answers |
| `server/features/missed-doses/models.js` | What is saved in the database |

**Saved in:** `FollowupSettings` and `DoseFollowup`. Each dose can have only one.

## To change this, open that

| Change | File |
|---|---|
| The shortest or longest wait | `DELAY_MIN_MINUTES` and `DELAY_MAX_MINUTES` in `FollowUpSettingsForm.jsx`, and in `rules.js` on the server |
| The choices for a result | `resultOptions` and `resultNames` in `missedDoseText.js`, and `OUTCOMES` in `rules.js` on the server |
| The words "Needs follow-up" | `statuses` in `missedDoseText.js` |

## Questions you may get

- **Does saving a result record the dose?** No. A check and a dose are two different facts.
- **What if the patient records the dose later?** The worker closes the missed dose by itself.
- **Who can be chosen?** Only a caregiver who may view and record doses, and view and edit tasks.
