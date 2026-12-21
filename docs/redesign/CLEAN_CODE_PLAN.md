# Clean code plan for the final week

Date: 16 December 2026. Status: plan only. No code has been changed yet.

**Goal.** In the final week each member gets a task in their own module. Each of you
should be able to open the project, find the right file in seconds, understand it, and
make the change yourself.

## 1. What makes the code hard today

Measured in `client/src` and `server` (about 16,300 lines, without tests).

| Problem | Example | Why it hurts in a live task |
|---|---|---|
| Lines that are far too long | One line in `App.jsx` is 2,113 characters | You cannot read it, and an editor error points to the whole line |
| Many steps squeezed together | `EducationalAssistant.jsx`, `IngredientReview.jsx`, `FollowupBoard.jsx`, `VisitReports.jsx`, `followups.js`, `reports.js`, `ingredient-reviews.js` | Hard to see where one step ends and the next starts |
| Very large files | `PrescriptionReview.jsx`: 1,268 lines and 29 state values in one component | Too much to hold in your head |
| Unclear names | `s`, `p`, `r`, `b`, and helpers called `mutate`, `object`, `scope`, `one` | The name does not tell you what it does |
| Repeated code | Saving is rewritten in 14 screens; four background workers are almost the same file | You must learn the same idea many times, and fix it many times |
| Files not grouped by feature | All 12 features share one folder on each side; every database model is in one 495-line file | You lose time finding your own code |
| No automatic formatting | Each file has its own style | Every file looks new |

**One real example.** Changing the length limit of a medicine's strength (B1) needs
edits in four places: the input, the create check, the edit check and the model. The
goal is two clear places: the form, and one named limit on the server.

## 2. New folders

The same name is used on both sides, so you can go straight to your feature.

```text
client/src/
  app/              menu, page routes, sign in, account
  shared/           Button, Menu, Toast, SidePanel, useSave, useList, dates
  features/
    prescriptions/  A1      cabinet/           B1      tasks/         C1
    schedules/      A2      label-info/        B2      doses/         C2
    stock/          A3      ingredient-check/  B3      missed-doses/  C3
    pharmacies/     A4      ask/               B4      reports/       C4

server/
  core/             sign in, permissions, saving, errors, shared checks
  features/         the same 12 folder names
  workers/          one shared worker loop, plus one small file per worker
```

Inside each server feature:

| File | Holds | Open it when the task says |
|---|---|---|
| `routes.js` | The web addresses (GET, POST, PATCH, DELETE) | "Add an endpoint", "add a filter" |
| `rules.js` | Limits, allowed values and checks | "Change a limit", "add a status", "make it required" |
| `model.js` | The fields stored in MongoDB | "Save a new field" |
| An API file, such as `rxnorm.js` | The call to the outside service | "Change the external API" |

Inside each client feature: one page file, plus small files for its list, form and
details panel.

## 3. Writing rules

1. **One job per function.** Aim for under 40 lines, and under 250 lines per file. A longer one needs a good reason.
2. **Names say what they mean.** `patient`, not `p`. `saveDose`, not `run`. Yes/no values start with `is`, `has` or `can`.
3. **One step per line.** At most 100 characters. No chained `? :` conditions.
4. **Simple before clever.** Plain `if` statements and early returns. A little repetition is better than a confusing shortcut.
5. **Limits have names.** `const STRENGTH_MAX_LENGTH = 200`, used everywhere that limit applies.
6. **Comments explain why**, in plain English, and only where the reason is not obvious.
7. **A short note at the top of each file**: what it does, its feature ID and owner.
8. **Clear messages.** Errors say what went wrong and what to do next.
9. **The same order everywhere.** Routes: read input, check it, load, save, reply. Pages: state, loading, actions, layout.
10. **Automatic formatting.** Add Prettier, so every file has the same style.

**Shared names that will change**

| Now | New | Meaning |
|---|---|---|
| `mutate` | `saveOnce` | Save safely, even if the request is sent twice |
| `scope` | `requirePermission` | Check that this user may do this |
| `object` | `checkAllowedFields` | Reject unknown or missing fields |
| `fail` | `stopWithError` | Stop and send a clear error |
| `send` | `sendData` | Send the reply |
| `db.one`, `db.list` | `db.findOne`, `db.findMany` | Read one record, or several |
| `s` | `dbSession` | The current database transaction |

## 4. Before and after

Real code today, from `server/v1/followups.js`:

```js
const b=req.body;revision(b.expectedRevision,true);
if(typeof b.enabled!=="boolean"||!Number.isInteger(b.delayMinutes)||b.delayMinutes<10||b.delayMinutes>1440||b.enabled&&b.consent!==true)invalid();
```

The same checks, written clearly (a sketch of the style):

```js
// rules.js: C3 missed doses
export const DELAY_MIN_MINUTES = 10;
export const DELAY_MAX_MINUTES = 1440; // 24 hours

export function checkFollowupSettings(settings) {
  checkRevision(settings.expectedRevision, { allowNew: true });

  if (typeof settings.enabled !== "boolean") {
    stopWithError(422, "Choose whether follow-up is on or off.");
  }

  const delay = settings.delayMinutes;
  const isDelayValid =
    Number.isInteger(delay) &&
    delay >= DELAY_MIN_MINUTES &&
    delay <= DELAY_MAX_MINUTES;
  if (!isDelayValid) {
    stopWithError(422, "Enter a delay between 10 and 1440 minutes.");
  }

  // Caregivers may only be notified after the owner agrees.
  if (settings.enabled && settings.consent !== true) {
    stopWithError(422, "Confirm that the caregiver may be notified.");
  }
}
```

If the task is "make the shortest delay 5 minutes", you now change one line here and
the input on the form.

> **Status, 17 December 2026:** stages 0 to 7 are done. Of stage 8, the guides are done. The practice
> tasks are for each member to do alone.

## 5. How it fits with the redesign

Each feature is cleaned and redesigned together, so no screen is rewritten twice.

| Stage | Work | Finished when |
|---|---|---|
| 0. Safety | New branch; run all tests and save the result; add Prettier | Starting results recorded |
| 1. Format only | Let Prettier format the code, changing nothing else | All tests give the same result as stage 0 |
| 2. Server core | Split `app.js` and the model file; apply the new names; one worker loop | All server tests pass |
| 3. Remove C5 | Screens, routes, worker, permissions, tests. Stored records stay | No SOS code in use; tests pass |
| 4. Client base | New menu, colours, shared components, `useSave` and `useList` | Every page opens in the new frame |
| 5. Example feature | B1 Cabinet from start to finish: server, screen, guide, practice tasks | You can follow it with the guide alone |
| 6. Other features | B2, B3, B4 with Groq, then C2, C3, A3, A4, then A1, A2, C1, C4 | Each feature passes the checks in section 8 |
| 7. Whole project pass | Re-read every file: names, comments, wording, unused code, scripts | No file breaks the writing rules without a noted reason |
| 8. Guides and practice | Finish the member guides, practice tasks and documents | Each member completes one practice task alone |
| 9. Freeze | No more restructuring before the test; only bug fixes | At least 5 days before the first test |

B1 goes first because it is your feature and it uses every part: an outside API, a
form, a list, editing and history. The others then copy its pattern.

**What does not change:** web addresses, stored data and existing rules, apart from
B4's new AI answers and removing C5. That lets today's tests prove that nothing broke.
Tests that import moved files get new paths. Their checks stay as strict as now.

## 6. Guides for each member

`docs/guide/` becomes the one place to start. The older step documents stay as history.

- **`START_HERE.md`**: run the app, run the tests, the folder map, and one request followed from button to database and back.
- **One page per feature** (12 pages): what it does, its files in reading order, its data, and "to change X, open Y".
- **`HOW_TO_CHANGE_THINGS.md`**: recipes for the usual kinds of task, with the exact files for each:
  1. Change a label, colour or message
  2. Change a limit or make a field required
  3. Add a new field, from form to database
  4. Add a filter or sorting
  5. Add a status or option
  6. Add a button with a new endpoint
  7. Change what comes from the outside API
  8. Find and fix an error, using the browser Network tab and the server log

The three viva sheets in `docs/viva` get new file names and answers. Some answers are
about to be wrong: Faraaz's sheet says B4 has no AI, and Sahir's covers C5.

## 7. Practice tasks

I do not know what your faculty will ask, so these cover the common kinds. Each has a
small test that fails first and passes when the task is done.

| Feature | Easy | Medium | Harder |
|---|---|---|---|
| A1 Prescriptions | Shorten the title limit | Add "Doctor's name" | Filter by confirmed or draft |
| A2 Schedules | Change a validation message | Add a note to a schedule | Show only active schedules |
| A3 Stock | Change the default low-stock level | Add an "expired" stock reason | Sort by days left |
| A4 Pharmacies | Add a 3 km distance | Add a "24 hours" filter | Save a note with the preferred pharmacy |
| B1 Cabinet | Shorten the strength limit | Add an expiry date | Filter by medicines expiring soon |
| B2 Label information | Reword the empty message | Show one more label section | Search inside a label |
| B3 Ingredient check | Change the result wording | Add a follow-up date to a review | Filter reviews by result |
| B4 Ask | Add a suggested question | Add a comment to the feedback | Filter past questions by medicine |
| C1 Tasks | Shorten the title limit | Add a priority | Filter by priority |
| C2 Doses | Change the snooze time | Add a list of skip reasons | Filter doses by medicine |
| C3 Missed doses | Change the shortest delay | Add a new outcome | Count open follow-ups |
| C4 Reports | Change a chart colour | Add a "last 7 days" button | Add a total per medicine |

Practise in a copy of the project, so the real one stays safe. The present practice
pack depends on exact old code, so it must be rebuilt after the clean-up.

## 8. A feature is done when

- [ ] Prettier and the lint check pass
- [ ] Its server tests and the full interface test pass
- [ ] No line is over 100 characters, and file and function sizes follow section 3 or have a noted reason
- [ ] Every name makes sense without reading the code behind it
- [ ] Its guide page matches the real files
- [ ] Its owner has explained one request from button to database, in their own words
- [ ] Its owner has finished at least the easy and medium practice tasks without help

## 9. Two things the team must handle

**The AI rule.** The course notes in this project (`docs/history/CODEX_LAB_INSTRUCTIONS.md`)
say AI may be used only for partial code generation and debugging, that members must
understand and own their code, and that a member who cannot explain it risks zero. They
also warn against unexplained AI full-page templates. Rewriting the whole project with
AI could cross that line. Ask your faculty before stage 2. The safer way to work:

1. I build the shared parts and the B1 example, and explain them.
2. Each owner then converts their own features with my help, reads every change and can explain it.
3. Each owner commits their own work from their own Git account.

**Commits.** The Git history shows 50 commits by Faraaz, 4 by Ihfaz and 1 by Sahir.
The course notes ask for each member's own commits. Working feature by feature gives
everyone real work to review and commit. Commits must reflect who truly did the work.

## 10. Risks

| Risk | What I will do |
|---|---|
| Cleaning breaks something | Small steps, with tests after each one; formatting kept separate from real changes |
| The code looks unfamiliar just before the test | The freeze in stage 9, and guides written alongside the code |
| Time runs out | The order puts shared code first. If time is short, finish cleaning and guides before the less-used redesign screens |
| Open work gets lost | Start on a new branch and leave the existing unsaved changes alone |
