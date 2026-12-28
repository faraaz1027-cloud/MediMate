# Change log

## Security updates — 28 December 2026
- Updated Vite, and Mongoose from 8 to 9, to clear three critical `npm audit` warnings.
- Run `npm ci --include=dev` after pulling this.

## All label warnings — 26 December 2026
- B2: also saves "Do not use", "Ask a doctor", "When using", "Stop use", "Pregnancy" and "Children" when a label has them apart from its warnings. Text that is already in the warnings is not repeated.
- B4: Ask uses these parts too, and answers again after a label was saved again.
- A label that was saved before this change stays as it was. Choose it again to get the missing parts.
- Sign-in: after a session ended, the first try could be refused with "Refresh the session token and retry." Fixed.

## Telegram on the web server — 26 December 2026
- C1: the server itself notices who pressed Start in the bot, and sends the task messages. Before, this needed a second program, which the deployed website does not have.
- Do not run `npm run worker -w server` next to a server with the same bot any more.

## Tidy repository — 21 December 2026
- New README, and a short README in `docs`, `docs/history`, `verification`, `postman`, `design` and `client`.
- Older documents moved to `docs/history`. Requirements, data model and API moved to `docs/reference`.
- The code of the app did not change.

## Whole width pages and black dark mode — 18 December 2026
- Detail and form pages have a right-hand column with history, notes or help, so a wide screen has no empty half.
- Dark mode uses the black "Onyx" colours.

## Add to my cabinet — 18 December 2026
- A1 and A2: a medicine on a prescription can be added to the cabinet and linked with one press. A medicine with the same name is used instead of a second copy. No server change.

## Five small improvements — 17 December 2026
- A3: "My count already includes these" for doses from before a count. New address: `POST /cabinet-items/{id}/stock-reconciliation`.
- Sign-in: the password can be shown.
- B1: the search explains US names such as acetaminophen, and shows tablets first.
- B2 and B4: a label text no longer starts with a title that the page shows already.
- Phone: the list of patients has its own line.

## Whole app test and clean code — 17 December 2026
- Removed C5 Emergency SOS: pages, addresses, worker, permissions and tests. Saved records stay in the database.
- The server now sends dose reminders and finds missed doses by itself.
- Server: one folder for each feature with `models.js`, `rules.js` and `routes.js`. Shared code is in `server/core`.
- Client: the account pages have the new structure, and the last old style file is gone.
- Plain words and small faults on sign-in, cabinet, reminders and Ask. Addresses and stored data did not change.

## C1 to C4 redesign from Sadat's second report — 17 December 2026
- New calendar and a time picker that scrolls like an alarm. Schedules and reports use them too.
- C1: tasks in two groups, plain history, one Telegram line, and a separate Telegram tab.
- C2: one row for each dose, with Taken and Skipped. Details and corrections open on request.
- C3: medicine, time and a coloured status in one list. Open ones first.
- C4: dates update the chart by themselves. The PDF is shown on the page, in plain words and without ID numbers.
- Server: names of people and medicines in the answers of C1 to C4, filters for open and automatic items, and frames for the app's own PDF. Addresses and stored data did not change.

## A1 to A4 redesign from Sadat's report — 17 December 2026
- A1: three steps (upload, check details, confirm), one card for each medicine, and the photo beside the form.
- A2: separate date and time fields in Bangladesh time, the prescription beside the form, and the plan day by day.
- A3: stock, refill lists and pharmacies are three tabs. A correction asks for the new count.
- A4: pharmacies use the full width. Each card shows name and distance, and opens for the rest.
- Today starts with next steps and low stock. Team names are on one About page.
- One typeface. Archive and Pause are amber. All pages except Emergency SOS show Bangladesh time.
- Client code of A1 to A4 moved to `client/src/features`. Web addresses and stored data did not change.

## Ask answers any question — 16 December 2026
- B4: general questions, follow-ups and questions without a medicine. Label answers and general answers are separate parts.
- B4: emergencies show 999 without AI. Treatment questions get facts and a reminder that a professional decides.
- B4: each part is checked on its own, with one second try. Doses from the AI's memory are never shown.

## B1 to B4 redesign and Groq — 16 December 2026
- New app frame: six sections plus Emergency SOS, page addresses, and one set of colours for light and dark.
- B1: search filters, details beside the results, one medicine page, history on request.
- B2: plain section names, readable source links, long text opens on request.
- B3: confirm while comparing, three recent checks without repeats, full history page.
- B4: Groq answers with checked quotes, the medicine list, owner permission, daily limit and fallback to exact label text.
- B1 to B4 code moved to `client/src/features` and `server/features`. Guides are in `docs/guide`.
- The question limit in B4 is now 500 characters instead of 2,000.

## Step 24 — Module 1 technical integration
- Implemented the planned optional instruction-to-cabinet reference with patient/permission checks, explicit UI selection and immutable historical references.
- Preserved correction of archived references in replacement drafts while blocking new confirmation until an active reference is selected or cleared.
- Added one-patient A1/B1/C1 API integration, live/controlled runner, shared UI regression checks and combined Postman evidence; verified actual browser OCR and DB readback.
- Prepared owner demonstration/review materials. Full Module 1 acceptance remains open for real Telegram receipt, individual contributions/rehearsal, Jira and faculty sign-off.

## Step 23 — C1 tasks and Telegram preparation
- Added assignment/edit/accept/complete/reopen, append-only handover snapshots and separate authenticated acknowledgement.
- Added private-chat proof plus in-app consent linking, hashed one-time codes, unlinking, a persisted task delivery queue/attempts and a separate Telegram polling worker.
- Recheck assignment/access/link before send; keep uncertain outcomes unknown without blind resend. Missing bot configuration is explicitly disabled.
- Added API/provider, DOM, two-account browser and Postman evidence. Real Telegram receipt remains unverified because no bot/test recipient is available; C1's final gate and Sahir's individual review remain open.

## Step 22 — B1 live search and cabinet
- Added bounded/cached RxNorm lookup, explicit candidate selection and server revalidation, source snapshots and honest manual fallback.
- Added cabinet details, filters, revision-checked editing and archive with immutable history and an honest baseline for earlier items.
- Kept external requests outside database transactions while allowing successful request replay during upstream outages.
- Added API/provider and DOM checks, live Chromium evidence and a passing Postman collection; preserved Faraaz's ownership and remaining review/integration gates.

## Step 21 — A1 prescription review and history
- Added multi-line manual drafts and browser-local printed-image OCR with editable suggestions, timeout/cancellation and manual fallback.
- Added explicit reviewed confirmation, immutable versions, replacements, field differences and archival, using scoped permissions, revision checks, idempotency and transactions.
- Added additive source/timing/history schema fields, API and production-bundle DOM tests, Postman evidence and real browser checks; documented the change from proposed server asset/OCR jobs.
- Preserved Ihfaz's ownership and remaining individual review, external API and Module 1 integration gates.

## Step 20 — Shared UI and backend behavior
- Added safe request errors, startup reconnect and explicit list retry/empty states.
- Added shared accessible field validation, permission-aware navigation and view-context guards against stale records and old 401s.
- Verified real mobile/keyboard states and controlled slow/failing requests; retained server-side authorization and explicit AI-assisted shared-work attribution.

## Step 19 — Shared account and access workflows
- Added profile editing, patient creation/editing and explicit owner/caregiver summaries.
- Added registered-caregiver direct grants, permission editing, revocation and restoration UI/API, with transactional audit/replay and revision checks.
- Reused session recovery from review PR #1 and corrected registration-to-logout navigation.
- Added database access regression tests and a real Postman/Newman collection; this is shared infrastructure, not assessed-feature contribution credit.

## Step 18 — React integration
- Added registration/login, patient selection and six API-backed create/list views.
- Added loading/error/empty feedback, input preservation, retry keys and paginated lists.
- Added patient discovery to auth/me and regression checks for grant revocation.
- Production build and database API checks passed; interaction evidence and browser-review limits are documented in Step 18.


## 2026-11-01 — Final design and API milestone
- Completed the student-account Figma pass: 46 native frames, 142 valid navigation destinations, supporting states and simulated SOS.
- Replaced the Word submission with the reviewed 16-page version using native exports.
- Added Step 16 contracts for all 13 functions and aligned data-model revision/report-write conventions.
- Implemented Step 17 POST/GET prescription, manual cabinet and caregiver task APIs, with transactional history, idempotency and audit records.
- Added session authentication, password hashing, CSRF/origin checks, patient scope and caregiver grant/revocation checks.
- Added database integration tests, an importable Postman collection and actual automated runner evidence. Local replica-set setup is documented.
- Kept remaining full feature workflows, personal contribution verification, university upload and deployment open.

Earlier entries below describe the state at those checkpoints and are superseded by this update.

## 2026-11-01
- Established the repository documentation baseline from the agreed project conversation.
- Recorded A1–A4, B1–B4 and C1–C5 with owners and module allocation.
- Added C5 Emergency SOS as the 13th function without removing C3.
- Added the development checklist and team contribution workflow.
- Repository creation and collaborator invitations were reported by the owner; invitation acceptance remains unverified.
- Application implementation, testing and deployment are pending.

### Step 10 implementation
- Added a React save-and-reload form and Express/Mongoose create/list endpoints.
- Added input validation, error states, localhost binding and environment placeholders.
- Added Windows-friendly local setup and persistence verification instructions.
- Live MongoDB persistence verification remains pending.

### Step 15 — Shared data model
- Defined ObjectId references, patient ownership and explicit access permissions.
- Added the shared data dictionary for all 13 functions, source evidence, history and reports.
- Specified schedule time handling, retry-safe dose/stock processing, indexes and transaction requirements.
- Documented SOS consent, acknowledgements and simulated/verified provider boundaries.
- Design baseline only; production schemas remain to be implemented. Step 14 submission remains in progress.

### Step 14 design deliverables
- Created 24 editable detailed Figma frames across six assigned screens: desktop, mobile, error and success views.
- Added a 15-page Word design submission, screen data, 24 supplementary SVG renderings and a standalone HTML prototype including simulated SOS.
- Inspected the A1 Figma screenshot and rendered Word layout; checked prototype JavaScript syntax.
- Recorded the remaining Figma interaction/export verification block caused by the Starter tool allowance. Step 14 is not marked fully verified.

# Completed implementation publication review — 22 November 2026

- Consolidate remaining ingredient/educational evidence, follow-up, report and SOS
  workflows, Assignment 03 behavior corrections and refined Module 1 interface.
- Add reproducible startup/verification tooling and an indexed-file publication
  check; keep private configuration, full-window captures and generated caches local.
- Preserve dated evidence and outstanding individual/live/deployment/course gates.
  Current PR and exact-revision validation: [publication record](docs/history/PUBLICATION_REVIEW.md).

