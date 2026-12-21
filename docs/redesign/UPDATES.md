# MediMate updates list

Every update, the prompts behind it, and what was changed. Last changed:
17 December 2026.

1. [All updates and their status](#1-all-updates)
2. [Waiting for you](#2-waiting-for-you)
3. [Changes made](#3-changes-made)
4. [Prompts used](#4-prompts-used)
5. [Log](#5-log)

## 1. All updates

**Planned** = written in a plan. **On hold** = planned, but you asked to wait.
**Designed** = also drawn in Figma. **Done** = built and tested.

### Whole app

| # | Update | Status | Prompt | Details |
|---|---|---|---|---|
| 1 | Much better, professional look; blue theme stays | Done | [P1](#p1-the-main-request) | [Design plan](UI_REDESIGN_PLAN.md) |
| 2 | Fewer buttons, with clearer colours; Save stands out | Done | P1, [P2](#p2-your-first-choices) | Design plan, section 4 |
| 3 | Remove course labels and extra lines at the top | Done. Team names are only on the new About page | P1 | Design plan, section 1 |
| 4 | Stop repeating messages and history | Done | P1 | Design plan, section 4 |
| 5 | Simpler menu: 12 items become 6 | Done | P1 | Design plan, section 3 |
| 6 | Dark mode as clean and complete as light mode | Done | [P8](#p8-dark-mode) | [B1 to B4 plan](B1_TO_B4_PLAN.md), section 2 |
| 7 | Clean, easy code for the final-week task | Done, see update 23 | [P4](#p4-clean-code-for-the-final-week) | [Clean code plan](CLEAN_CODE_PLAN.md) |
| 8 | Guide pages and practice tasks for each member | Guides done for all 12 features. One practice exercise for each member, with a test | P4 | [How to change things](../guide/HOW_TO_CHANGE_THINGS.md), recipe 10 |
| 22 | Test the whole app, solve faults and list improvements | Done | [P17](#p17-test-everything-then-clean-the-code) | [Test result](IMPROVEMENTS.md) |
| 23 | Clean, commented code in the whole project | Done | P17 | [Start here](../guide/START_HERE.md) |
| 24 | A more professional dark mode | Done: you chose the black "Onyx" | P17, P20 | [Eleven choices](#dark-mode-choices) |
| 25 | Five small improvements from the test | Done | P18: "yes" to building them | [Table below](#five-small-improvements) |
| 27 | Pages use the whole width of the screen. Your faculty said the empty right side does not look good | Done | P20 | [Table below](#whole-width-pages) |
| 26 | Add a medicine to the cabinet without leaving the prescription or schedule form | Done | P19: "Build the button" | `client/src/features/cabinet/AddToCabinet.jsx` |

### By feature

| # | Feature | Update | Status | Prompt | Details |
|---|---|---|---|---|---|
| 9 | A4 | Pharmacy results use the full screen, as cards | Done | P1, P2, [P14](#p14-sadats-report) | Design plan, section 5 |
| 10 | B1 | Cleaner medicine search, with filters | Done | [P5](#p5-b1-and-b2) | B1 to B4 plan, section 3 |
| 11 | B1 | Inspect details in a clean box beside the results | Done | P5 | Section 3 |
| 12 | B2 | Cleaner label cards, source link and saved date | Done | P5 | Section 4 |
| 13 | B3 | Easier to read, with tick boxes beside the names | Done | [P6](#p6-b3-and-b4) | Section 5 |
| 14 | B3 | History looks different from actions; latest 3 only, plus "See all checks" | Done | P6 | Section 5 |
| 15 | B4 | Real AI answers with Groq | Done, and tested with your real Groq key | P1, P2, P6, [P11](#p11-the-groq-key) | Section 6 |
| 16 | B4 | The AI knows the patient's medicines | Done | P6, [P7](#p7-detailed-plan-for-b1-to-b4) | Section 6 |
| 17 | B4 | Limit saved questions on screen, plus "See all" | Done | P6 | Section 6 |
| 18 | C5 | Remove Emergency SOS | Done. Saved records stay in the database | P2, [P15](#p15-wait-with-c5), P17 | Design plan, section 5 |
| 19 | B4 | Ask can answer any question, not only questions about labels | Done | [P12](#p12-answer-any-question), [P13](#p13-build-update-19) | [Ask anything plan](ASK_ANYTHING_PLAN.md) |
| 20 | A1 to A4 | Solve the 13 issues in Sadat's report | Done | [P14](#p14-sadats-report) | [Table below](#sadats-report) |
| 21 | C1 to C4 | Give the other pages the new design, and solve the 14 issues in Sadat's second report | Done | P1, [P16](#p16-sadats-report-on-c1-to-c4) | [Table below](#sadats-report-on-c1-to-c4) |

### Sadat's report

Sadat's report of 16 December has 13 issues. It shows the app from before the redesign, so
some were already solved. All of them belong to update 20, prompt
[P14](#p14-sadats-report).

| # | Issue in the report | Status | What was done |
|---|---|---|---|
| 1 | Demo labels, names and codes on every page | Done | The names are on one About page, opened from Account |
| 2 | Font is not modern | Done | One typeface, Manrope, in five sizes |
| 3 | Too many buttons and too much text | Done | No Refresh buttons. Rare actions are in the ⋯ menu |
| 4 | Medicine search results | Was already done | Updates 10 and 11 |
| 5 | Prescription form is long | Done | Three steps, cards that close, short fields side by side, main button always visible |
| 6 | White block on the schedule page | Done | A readable card beside the form. The list is hidden while you make a schedule |
| 7 | Pharmacy results in one long column | Done | Full width. Name and distance first, the rest behind the arrow |
| 8 | Not easy to understand | Done | Next steps and low stock on Today, and separate tabs |
| 9 | Date and time in Bangladesh time | Done | Separate date and time fields. "Add time" adds a dose |
| 10 | Technical data is shown | Done | Times and amounts in plain words |
| 11 | Long button labels | Done | "Set as preferred", "Subtract", "Change" |
| 12 | All buttons look the same | Done | See the note below. Delete asks first |
| 13 | Side menu | Was already done | Update 5 |

**Button colours.** Sadat asked for a blue main button, blue outlines, amber for Archive and
red for Delete. That is how it is now, with one difference: Save and Confirm stay green,
because you chose that in P2.

**What is left.** Nothing.

### Sadat's report on C1 to C4

Sadat's second report, also of 16 December, has 14 issues on Sahir's four features. All of
them belong to update 21, prompt [P16](#p16-sadats-report-on-c1-to-c4). The order is the same
as in the report.

| # | Page | Issue in the report | Status | What was done |
|---|---|---|---|---|
| 1 | Tasks | Due date and time need separate fields and a scrolling time picker | Done | Separate date and time fields. Type the time, or scroll, drag or tap the wheels |
| 2 | Tasks | Status, handover and Telegram history is hard to understand | Done | A short history such as "Test Patient created this task". Each note shows once. Telegram is one line |
| 3 | Doses | Date field is too wide and the calendar looks dated | Done | A small field with our own calendar, for light and dark |
| 4 | Doses | Dose history is confusing and cluttered | Done | Plain sentences. "Change this record" opens the form, which asks what happened and why |
| 5 | Reports | UTC time fields are hard to edit and buttons touch | Done | The same date and time fields, in Bangladesh time. Space between all buttons |
| 6 | Reports | Dose counts are shown more than once | Done | Only the bars are left |
| 7 | Reports | A saved report should show the PDF, not lists of numbers | Done | Opening a report downloads the PDF and shows it on the page |
| 8 | Doses, Missed doses, Reports | Technical times are shown | Done | Every time is in Bangladesh time, such as "16 Dec 2026, 6:48 PM". "Edited" replaces the revision number |
| 9 | Missed doses | Saved follow-ups are a wall of identical buttons | Done | A list with medicine, time and a coloured status. Open ones come first |
| 10 | Missed doses | Details show IDs and system terms | Done | "No one has confirmed this dose", an Open task link, and one Telegram line |
| 11 | Tasks | Follow-up tasks cannot be told apart | Done | Titles such as "Check Cetirizine, 10:00 PM", in their own group |
| 12 | Doses | Dose cards and side panels are too wordy | Done | Time, medicine, amount, status and two buttons. Explanations are behind (i). No Refresh button |
| 13 | Reports | The PDF contains internal ID numbers | Done | Names of medicines, people and tasks instead |
| 14 | All four | Headings repeat and project codes are visible | Done | One title for each page |

### Whole width pages

| Page | Left | Right |
|---|---|---|
| Today | Doses | Next steps and reminders |
| Missed doses | The list | The settings |
| A medicine, its stock, a schedule, a task, a prescription | The main facts and buttons | History, notes or the next doses |
| New task, add a prescription | The form | Short help |
| Account | Your profile and patient | People who can help |

The page area is no longer limited to 1280 pixels, and stays in the middle of a very wide
screen. On a screen under 1080 pixels wide, the right part moves below. The code is
`client/src/shared/PageColumns.jsx`, and the style `.page-columns` in
`client/src/styles/medicines.css`.

### Five small improvements

| Page | Change | File |
|---|---|---|
| Stock | **My count already includes these** marks old doses as counted. The count stays the same | `UncountedDoses.jsx`, `server/features/stock/routes.js` |
| Sign-in | **Show** and **Hide** for the password | `client/src/shared/PasswordField.jsx` |
| Add a medicine | "Paracetamol is called acetaminophen in the US", and tablets come first | `medicineNames.js`, `rxnorm.js` |
| Phone | The list of patients has its own line | `client/src/styles/layout.css` |
| Labels and Ask | A title that the page shows already is hidden. Serious warnings are never shortened | `labelSections.js` |

### Dark mode choices

Each is shown on real pages. All of them have enough contrast for small text.

| Choice | Look | Lowest text contrast (4.5 is needed) |
|---|---|---|
| [Navy, as it is now](dark-mode/1-navy-now.jpg) | Clearly blue | 6.6 |
| [Midnight](dark-mode/2-midnight.jpg) | Darker and calmer, still blue | 6.3 |
| [Graphite](dark-mode/3-graphite.jpg) | Neutral grey, blue only on buttons and links | 6.1 |
| [Slate](dark-mode/4-slate.jpg) | Lighter blue-grey | 5.6 |
| [Black](dark-mode/5-black.jpg) | Pure black with bright blue, the strongest contrast | 6.6 |
| [Ocean](dark-mode/6-ocean.jpg) | Deep teal, a medical look; blue becomes teal | 5.7 |
| [Indigo](dark-mode/7-indigo.jpg) | Dark violet-blue; blue becomes soft violet | 6.2 |
| [Charcoal](dark-mode/8-charcoal.jpg) | Warm brown-grey with blue buttons | 5.7 |
| [Onyx](dark-mode/9-onyx.jpg) | The darkest grey, almost black | 6.3 |
| [Steel](dark-mode/10-steel.jpg) | Cool grey with a little blue | 6.0 |
| [Ash](dark-mode/11-ash.jpg) | The lightest grey, soft | 5.3 |

The exact colours are in [choices.css](dark-mode/choices.css). Black, Ocean,
Indigo and Charcoal were made from the palettes in the ui-ux-pro-max skill.

## 2. Waiting for you

- **Choose from the [improvements](IMPROVEMENTS.md#3-improvements-to-choose-from)**

- Make a new Groq key, because the first one was pasted in the chat. The [B4 guide](../guide/B4_ASK.md) says how
- Press **Allow AI answers** once in Ask, for each patient
- **Start the database and the server again.** All server files have moved
- Try all pages and say what to change
- Tell your faculty and Sahir that C5 is removed
- Faculty: is AI help on this scale allowed? May B4 also give general answers without a source?
- Final-week date
- Each of you does the practice exercise alone once, and can explain the code of your features
- Ihfaz Sadat checks A1 to A4 and can explain the new code
- Sahir checks C1 to C4 and can explain the new code. The [guides](../guide/START_HERE.md) help
- Try a real Telegram message. The new Telegram tab was tested without a real bot

## 3. Changes made

Everything is on the branch `feature/b1-b4-redesign`. Nothing is committed, as you asked. A copy from
before the clean-up is in `.local-data/backups/`. It holds private keys, so do not share it.

### Figma

New page [UI Redesign v2](https://www.figma.com/design/1Zy0JqsSdfzL9Lno6GlWbB?node-id=143-2)
in the team file. The older pages were not changed. It holds the colours, text styles,
icons and buttons, plus Today, Pharmacies and all of B1 to B4, for desktop and phone, in
light and dark. The new Ask answer and the emergency message are at the bottom.
The new pages of A1 to A3 and C1 to C4 were built directly and are not in Figma.

### App frame, used by every page

| What changed | Where |
|---|---|
| New menu with sections and tabs, and a bottom bar on phones | `client/src/app/SideMenu.jsx`, `navigation.js` |
| Each page has its own address, so Back and refresh work | `client/src/app/usePageAddress.js` |
| The app opens on Today | `client/src/app/App.jsx` |
| New sign-in page. Account and sign out are on one page | `SignInPage.jsx`, `client/src/features/account/` |
| One set of colours, each with a light and a dark value | `client/src/styles/tokens.css` |
| Shared buttons, messages, menus, loading and saving | `client/src/shared/` |
| Next steps and low stock, above today’s doses | `client/src/features/doses/NextSteps.jsx` |
| About page with the team’s names | `client/src/app/AboutPage.jsx` |
| Bangladesh time everywhere | `client/src/shared/dates.js` |

### A1 Prescriptions

- Three steps: upload, check details, confirm. You can also skip the photo and type.
- After reading a photo, a short notice says "2 medicines found", and the photo stays beside the form.
- Each medicine is a card. It says "Ready" or "To complete", and opens when something is missing.
- The last step lists what is missing. Every medicine must be ticked before you can confirm.
- Archive and Delete draft are in the ⋯ menu, and both ask first.
- **Files:** `client/src/features/prescriptions/`

### A2 Schedules

- Date and time are separate fields, in Bangladesh time. The app converts them to UTC.
- Each dose has its own time field. "Add time" adds one.
- The prescription stays beside the form. A medicine that is already linked is filled in.
- The plan shows every day with its doses. Nothing is saved until you confirm.
- Pause shows which doses stop, now or from a later time.
- **Files:** `client/src/features/schedules/`

### A3 Stock and refill lists

- Stock, Refill lists and Pharmacies are three tabs.
- Each medicine shows what is left, and the dose before which it runs out.
- The first count is one form. A correction asks how much there is now, not for the difference.
- In a refill list, you tick what was collected, and can ask someone to collect it.
- **Files:** `client/src/features/stock/`

### A4 Pharmacies

- Choose a distance, then use your location or enter coordinates.
- Results use the full width. The arrow opens the address, phone, hours and map.
- Details that the map does not have are left out. Coordinates are not shown.
- **Files:** `client/src/features/pharmacies/`

### B1 My cabinet

- Search results are clean rows. "Inspect" and "Select" are gone: pressing a row opens its details beside the list.
- Filters for form and for generic or brand, with a count of results.
- When nothing is found, the page suggests the generic name and offers "Add it yourself".
- Each medicine has its own page. Archive and Remove are in a ⋯ menu, and history opens on request.
- The source link opens a readable page instead of raw data.
- **Files:** `client/src/features/cabinet/`, `server/features/cabinet/`

### B2 Label information

- Choose a label by the maker's name, check a preview, then save it.
- The saved label shows the maker, when it was updated and when it was saved.
- FDA sections have plain names, with serious warnings first in red.
- Long text shows its first part, with "Show the rest". The words are not changed.
- The private note sits beside the label. "Read full label" opens DailyMed.
- **Files:** `client/src/features/label-info/`, `server/features/label-info/`

### B3 Ingredient check

- Tick boxes sit beside the medicine names, and the whole row can be pressed.
- Unconfirmed ingredients are confirmed together, in one box, while comparing.
- Results are red (same ingredient), amber (not enough information) or blue (no match). Blue is used because green would look like "safe".
- The main screen shows the latest 3 checks without repeats. "See all checks" has the rest, with a filter.
- **Files:** `client/src/features/ingredient-check/`, `server/features/ingredient-check/`

### B4 Ask

- Questions can be about all medicines. Any medicine can be left out.
- The app itself answers ingredient questions. Groq answers questions about labels.
- Every quote from the AI is checked against the saved label. If a check fails, exact label text is shown instead.
- Any question gets an answer: health, medicines, the app or anything else. Follow-up questions work too.
- An answer has named parts: "From your labels" with sources, and "General information", which says that it has no source.
- Treatment questions get facts, then "Your doctor or pharmacist decides". Questions about taking medicines together never get yes or no.
- Emergencies show "Call 999" at once, without AI. Doses from the AI's memory are never shown.
- The patient's owner must allow AI first. The patient's name, notes and doses are never sent.
- Limits: 100 AI answers a day, and 5 a minute for each person.
- Three recent questions show on screen. "See all" has the rest, with a search.
- A question can now have 500 characters. Before, it was 2,000.
- After the test with the real Groq: a more accurate model, one sentence for each medicine, better matching of everyday words, and "Who should not use this?" is answered only in the label’s own words.
- Long label text in an answer opens on request.
- **Files:** `client/src/features/ask/`, `server/features/ask/`

### C1 Tasks

- Tasks made by people come first. Checks for missed doses have their own group, with the medicine and time as title.
- Two filters: To do and Done, plus "Only my tasks". The whole row opens a task.
- A task shows only the next step that this person can take.
- Notes show once. The history is a short timeline, and shows the earlier text of a changed note.
- Connecting Telegram moved to its own tab.
- A person who may not view doses does not see the medicine in a task title.
- **Files:** `client/src/features/tasks/`

### C2 Doses

- The day has three groups: Time to record, Later and Done, with a count such as "2 of 5 taken".
- Only doses that are due have buttons. "Remind again in 10 minutes" is in the ⋯ menu.
- The list loads again by itself: after a change, every minute, and when you come back.
- Reminders are turned on or off with one button.
- **Files:** `client/src/features/doses/`

### C3 Missed doses

- The details open beside the list, and on a phone above it.
- One sentence says who checks and after how many minutes. The settings open on request.
- **Files:** `client/src/features/missed-doses/`

### C4 Reports

- The page starts with the last 7 days. Changing a date updates the chart and the notes.
- The PDF has four counts at the top, then doses, changes, prescriptions, refills, notes and tasks.
- PDFs made before this update keep their old look until they expire after 24 hours.
- **Files:** `client/src/features/reports/`, `server/features/reports/`

### Shared date and time fields

- One calendar and one time picker for the whole app. Both can still be typed.
- **Files:** `DateField.jsx`, `Calendar.jsx`, `TimeField.jsx` and `Wheel.jsx` in `client/src/shared/`

### Clean code of the whole project (update 23)

- Every feature has one folder on the server, with the same name as in the client.
- The same files everywhere: `models.js` (what is saved), `rules.js` (limits) and `routes.js` (the web addresses). A long file was split, such as the stock into sums, duration and refill lists.
- Each file starts with what it does, its feature and its owner. Comments inside explain why.
- Code that was written several times is now written once: loading a list in pages, checking a request, and reading from RxNorm and openFDA.
- Reminders and missed doses run inside the server.
- Emergency SOS is removed.
- Web addresses and stored data did not change. The tests for SOS were removed with it, and no other check was made weaker.
- **Files:** `server/core/`, `server/features/`, `server/workers/`, `client/src/features/account/`

### Code, settings and documents

| What changed | Where |
|---|---|
| Two new kinds of saved information: AI settings, and extra fields for B4 answers | `server/features/ask/models.js` |
| The Groq key is read from a private file that Git ignores | `server/index.js`, `server/.env.example` |
| `npm run format` keeps the code style the same | `package.json` |
| The publish check now also looks for Groq keys | `scripts/check-publication.mjs` |
| Guide pages for the code | `docs/guide/` |
| C1 to C4 answers now have names of people and medicines | `server/core/people.js`, `server/features/doses/dose-names.js` |
| The PDF file is rewritten | `server/features/reports/pdf.js` |
| The page may show its own PDF | `server/http-app.js` |
| Updated viva sheets, requirements and list of web addresses | `docs/viva/`, `docs/reference/REQUIREMENTS.md`, `docs/reference/API.md` |
| The A1, B1 and C1 practice exercises use the new files | `verification/step42/apply.mjs` |

Old files, their old style files and the folder `server/v1` were replaced by the folders above.
Older documents, such as the STEP files, still name the old files. No stored data was deleted.

### Tests

| Check | Before | After |
|---|---|---|
| Server tests | 200 passed | 226 passed. There were 240, and 17 tests for Emergency SOS were removed with it. Then 3 were added. Now 230, with 4 for the five small improvements |
| Full interface test | Passed | Passed, updated for the new screens |
| Light, dark, desktop and phone | Not recorded | Every page checked for contrast, labels and text that is cut off. No faults left |
| Reading a prescription photo | Not recorded | Real reader, one sample photo: both medicines found |
| Pharmacy search | Not recorded | Real map, in Dhaka: 20 pharmacies. One map server was down, and the app used the next |
| Start and stop of the real server | Not recorded | Starts, serves pages, runs its jobs and stops cleanly, on a temporary database |
| Real Groq answers | None | 24 ordinary and 9 difficult questions on sample medicines. No permission, orders or doses in the final version. [Results](ASK_ANYTHING_PLAN.md#results-with-the-real-groq-16-december-2026) |

## 4. Prompts used

Your prompts are in your own words. Some came from voice typing: "V4" means B4, and
"Grok" means Groq, the AI service that was chosen.

### P1: the main request

> There is needed some updates for the project. Firstly, there needs to be huge changes in the UI. It is not comparable for real use. There are too many buttons, and the color of the buttons are not very good. So use the agents, find skill, and find good colors and good buttons, so it could be more practical. The theme blue can remain, but the UI still needs some huge updates. Then B4 needs some changes. We need a free AI to be connected for B4. So search it and find a AI that is free and can be connected to B4. Search some agents or skills that can update my UI, but mind it that there should be Figma used. For A4 or A3, when searching for pharmacies, after the search is done, the pharmacies are shown in the right side only, but I want that the pharmacies should show all, but should use the full screen and should be in a more sophisticated and in a clean manner. In many places, when an update or a record is done, it is shown repeatedly in the screen, which is not always needed. So find these patterns and uh, history patterns that are not needed and clean it. The app should be in a way that can be used. Use another app for benchmarking and see how it's used and how it's done. Make a proper comprehensive plan and then make a prompt and then apply it. Ask me any questions that you have. Keeping theme blue, you can change the colors. Make the colors a little different so it is more practical to use and more and better to use and easier to use. There are too many buttons at this point, and uh, lines which are not needed, like A4 synthetic designs or lines that are in the top, just remove them. It should look like a professional app. The features are mostly okay, but there needs to be huge changes in the UI. Mind these words and make a proper plan in detail.

### P2: your first choices

| Question | Your answer |
|---|---|
| Which free AI for B4? | Groq |
| How much of the app to redesign? | "We don't need C5 , remove it" |
| How should pharmacy results look? | Full-width cards |
| Which blue style? | "Some different button or saved buttons can be of different color so it can be easier to distinguish" |

### P3: better design

> use find skill if needed
> DO a better UI /UX design

### P4: clean code for the final week

> Also, I want to add that my final week would be coming up, and in that week we would have the test of making or doing a task related to our respective modules. And for that we need our codes to be more clean, more understandable, so we can understand those and can make our own codes or do the task more easily. So make sure the codes are more clean and easy to understand. And this is when doing the new updates, and also after doing the updates you need to update the codes of all the project, the whole project, make it into a better wording and in detail make a plan for this.

### P5: B1 and B2

> I want to add to the list of updates. This is B1. Here, from searching in the RX norm, we get the medicines, but it is not that user friendly. It is I want it to look more clean and appropriate, and when given inspect, it shows some medicines. It should be in a more clean box that looks more appropriate. Make this feature more usable and better. This is for B1. The same goes for B2. Here, the color combinations or the educational cards with source link and retrieval data doesn't look that very clean. Make it more clean and organized. Make sure the features are more presentable and easy to use. Make sure it's a professional, make sure it looks like a professional app. Ask me any questions if you have. Make a prompt and plan in detail. And make sure to keep a list of updates that I can see later and keep on updating that list as I will give more updates later.

Sent with two screenshots: the B2 label list and the B1 search results.

### P6: B3 and B4

> The same would go for also B3. Make it more readable, more presentable. And in B3, And in B3, here you can see the history and the saved reviews are of the same color, which is confusing. Make it of different color. And the history, you can see it is shown many times here, and which is not very good. And there also is shown a tick mark. Make it more accessible or more presentable. No need to show history so many times. Keep a realistic limit that it will show this many times. There could be a button to show all the history somewhere else, but no need to show on the screen that is keep on updating. Make it more realistic and professional. Firstly, V4 needs some huge changes as it needs an AI implemented, and use suggested Grok as it gives free 100 questions for a day. Make sure Grok here knows what the medicines are already that the patient is taking in some way. And here also the saved questions could be many. Just keep a limit that it just doesn't get clustered. Make sure to clean and make it more presentable also, and make it look more professional.

Sent with one screenshot: the B3 page with seven saved reviews.

### P7: detailed plan for B1 to B4

> Ask me any questions about the features
> for now make the Make an elaborate plan in detail of module B1, B2, B3, B and B4. After making the plan, you can ask me to execute it, then I will tell you to execute it. And if you have any questions when making the plan, you can ask me.

| Question | Your answer |
|---|---|
| What may B4 send to the AI? | Medicine names and ingredients |
| What if someone asks about taking two medicines together? | Show facts, not a verdict |
| How should B3 confirm ingredients? | While comparing |
| What history should B3 show? | Latest 3, without repeats |

### P8: dark mode

> Also, make sure to also make a clean and professional look for the dark mode too. do everything that you're doing in the light mode and also do it in the dark mode too.

### P9: start building

> Execute the plan

### P10: this list

> Make the update list a .md file
> Also show there what prompts where used and what changes have been made

### P11: the Groq key

> here is the grok api key :
> [key removed, because this file can be shared]
> Can you do the rest ?

### P12: answer any question

> I want the grok to be able to any questions
> it can answer very limited answers
> how to correct it , make a plan in detail

### P13: build update 19

> Execute the plan

### P14: Sadat's report

> analyze updates list, UPDATES.md First
> Then update and solve Sadat's features . I have attached Sadat's file which contains the problems

Sent with `MediMate-UI-Issues.pdf`, 13 issues with screenshots.

### P15: wait with C5

Asked: remove C5 now, or wait until faculty and Sahir have been asked?

> Wait for now

### P16: Sadat's report on C1 to C4

> analyze updates list, UPDATES.md First
> Then update and solve Sahir's features . I have attached Sadat's file which contains the problems

Sent with `MediMate-UI-Issues-C1-C4.pdf`, 14 issues with screenshots.

### P17: test everything, then clean the code

> Now I need you to do mainly two things. Firstly, I need you to test the whole project. I need to test if all the features are working properly, if the looks are professional enough, and it is professional enough as a ready-made app, if the client or customer will be satisfied or not, if it is user friendly or not, and if is there any improvements needed. List the improvements if you find any, and you can pick some color combinations for a more professional dark mode. You can later ask if I want to change indeed, if I want to select the dark mode theme that you have selected or not. After the whole testing is done of the whole project, then secondly I want you to write a clean code of the whole project. My exam is coming, and I have to do a task based on the code of this project. So I want the code of this project to be more clean, more easy to understand, and more well commented. If you need any skills that are required for these tasks, then use Find Skills agent. Make sure to do the task properly. Do both tasks and then report it to me. Make this prompt into a more clean manner. Make it in more detail. Ask me anything if you need now. Make sure this current prompt is made into a more clean, in detail prompt.

| Question | Your answer |
|---|---|
| What to do with faults that are found? | Fix bugs, list ideas |
| How far may the clean-up go? | One folder per feature |
| Commit first, as a save point? | "So commits needed in github , but in local files you can change ,". Understood as: no commits, only local changes |
| What about C5 in the clean-up? | Remove it now |

### Build prompts Claude wrote from these

| Prompt | Used for | Status |
|---|---|---|
| [B1 to B4 build prompt](B1_TO_B4_PLAN.md#11-build-prompt) | B1 to B4 and the new menu | Used |
| [Ask anything build prompt](ASK_ANYTHING_PLAN.md#12-build-prompt) | Update 19 | Used |
| [Whole app build prompt](UI_REDESIGN_PROMPT.md) | A1 to A4, the other pages, and removing C5 | Used |
| [Test and clean prompt](TEST_AND_CLEAN_PROMPT.md) | Updates 22 to 24 | Used |

## 5. Log

| Date | What changed |
|---|---|
| 16 Dec 2026 | List created with updates 1 to 18 |
| 16 Dec 2026 | B1 to B4, the new menu and light and dark colours built and tested |
| 16 Dec 2026 | Added the prompts and the full record of changes to this list |
| 16 Dec 2026 | Connected the real Groq, tested it and fixed what the test showed |
| 16 Dec 2026 | Found why Ask gives few answers, and planned update 19 |
| 16 Dec 2026 | Built update 19: Ask answers any question. Tested with the real Groq |
| 17 Dec 2026 | Built update 20: Sadat's report. A1 to A4 have the new design |
| 17 Dec 2026 | Put update 18 (remove C5) on hold, and added update 21 for the C pages |
| 17 Dec 2026 | Built update 21: Sadat's second report. C1 to C4 have the new design |
| 17 Dec 2026 | Tested the whole app, solved the faults and listed the improvements (update 22) |
| 17 Dec 2026 | Removed Emergency SOS (update 18), and cleaned the code of the whole project (update 23) |
| 17 Dec 2026 | Added four more dark mode choices (update 24). The app's colours are not changed |
| 17 Dec 2026 | Added three grey dark mode choices (update 24). The app's colours are not changed |
| 17 Dec 2026 | Built five small improvements (update 25) |
| 18 Dec 2026 | Built the "Add to my cabinet" button in A1 and A2 (update 26) |
| 18 Dec 2026 | Pages use the whole width (update 27), and dark mode is black "Onyx" (update 24) |
