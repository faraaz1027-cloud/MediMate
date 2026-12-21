# Build prompt: MediMate UI redesign and B4 AI

Use with [the design plan](UI_REDESIGN_PLAN.md) and [the clean code plan](CLEAN_CODE_PLAN.md).
Where they differ from this prompt, the plans win.

---

Redesign the MediMate web client so it feels like a finished medication app, and
connect B4 to Groq, and remove C5 (Emergency SOS). Work in `Source`. The stack is React 19, Vite and plain CSS
in `client/src`, with Express and MongoDB in `server`.

**Goal.** A patient or caregiver opens the app, sees what is due now and acts on it
with one tap. Everything else is easy to find and stays out of the way.

**Code.** Three students must explain this code and change it live in their final week.
Write it for them. Follow the folders, names and writing rules in the clean code plan:
clear names, one step per line, small functions, named limits and short comments that
explain why. Prefer simple code to clever code. Clean each feature while redesigning
it, and write its guide page at the same time.

**Keep**
- The 12 original functions (A1–A4, B1–B4, C1–C4), their permission checks, confirmations, idempotency keys and saved history.
- The blue theme, dark mode, keyboard access and the skip link.
- Pharmacy listings never imply that a medicine is in stock. Missing ingredient evidence is never shown as safe.

**Remove from the screens**
- "Synthetic demonstration · Project review", owner lines such as "A1 / name", the dark banner and the prototype footer.
- Feature codes, database IDs, revision numbers, worker heartbeats and raw UTC times.
- "Refresh" buttons and repeated explanations.
- C5 completely: SOS screens, emergency inbox, routes, worker, hospital search, permissions, scripts and tests. Never delete stored database records. Existing grants that still list SOS permissions must keep working.

**Structure.** Six menu items: Today (default), Medicines, Prescriptions, Refills,
Care team and Reports. Tabs inside each follow section 3 of the plan.
Use hash routes. On phones, use a bottom bar.

**Design.** Use only the tokens in section 4 of the plan. Colour buttons by
meaning: blue to go forward, green to save or confirm, soft amber to snooze, skip or
pause, red to delete, and white with a border for the rest. Show at most one solid
button per view, except one "Take" per due dose. Rare actions go in a ⋯ menu. Labels are short, start with a verb and use sentence case.

**Shared components to build first:** Button, IconButton, Menu, Tabs, PageHeader,
Badge, EmptyState, Skeleton, Toast, SidePanel, HistoryPanel and one date formatter.
Reuse the existing ConfirmAction and ValidatedForm.

**Messages and history.** One toast per successful save, gone after 5 seconds and
announced to screen readers. Errors stay beside their cause. History is closed by
default and fetched when opened.

**Pharmacies (A4).** A full-width page of its own. Search bar on top; results fill the
page as cards (three columns on desktop, one on phones, no map) with count, sorting, filters, Call, Directions and save as preferred. Show all
returned results.

**B1 to B4.** Follow the [B1 to B4 plan](B1_TO_B4_PLAN.md), which has its own build prompt.

**Light and dark.** Build and check every screen in both modes.

**Order.** Figma first ("UI Redesign v2" page: foundations, Today, Pharmacies, Ask),
then wait for approval. After that, follow the stages in
section 5 of the clean code plan, starting with B1 as the example feature.

**After each stage**
1. Run Prettier, `npm run build` and `npm run lint`.
2. Run the UI test and the affected API tests. Update selectors for new wording, but never weaken a check.
3. Look at the result at 1440 px and 390 px, in light and dark.
4. Report what passed and what failed.

**Do not** commit, push or open a pull request unless asked. Do not touch
`.local-data`, private environment files or the already modified documents. Do not
change any API other than B4.

**Done when** the Today page with 12 doses has no more than one solid button per
due dose, pharmacy results use the full content width, no page shows course labels or
raw times, B4 works with and without a key, every feature passes the checklist in
section 8 of the clean code plan, and the full test run passes.
