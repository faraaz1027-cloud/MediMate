# Detailed plan for B1, B2, B3 and B4

Owner: Faraaz. Date: 16 December 2026. Status: built on the branch `feature/b1-b4-redesign`,
and tested with the real Groq.
Designs: [UI Redesign v2 in Figma](https://www.figma.com/design/1Zy0JqsSdfzL9Lno6GlWbB?node-id=143-2).

## 1. Decisions

| Topic | Decision | Chosen by |
|---|---|---|
| AI for B4 | **Groq**. It is not Grok, which is a different company's AI | You |
| What B4 may send | Question, medicine names, strength, form, ingredients and matching label text | You |
| "Can I take these together?" | Show shared ingredients and label text, never yes or no | You |
| B3 confirming ingredients | Done together, in one panel, while comparing | You |
| B3 history on screen | Latest 3, without repeats. "See all checks" holds the rest | You |
| Dark mode | Every screen is designed, built and tested in light and dark | You |
| B1 finds nothing | Suggest the generic name, then offer "Add it yourself" | Default, can change |
| After adding a medicine | Offer "Find its label?", which can be skipped | Default, can change |
| Long labels in B2 | Show the first part of the exact text, then "Show the rest" | Default, can change |
| B4 recent questions on screen | Latest 3, with "See all" | Default, can change |

## 2. One pattern for all four

The four features sit as tabs under **Medicines**: My cabinet, Label information,
Ingredient check and Ask.

1. **Pick on the left, check on the right, then save.** The same steps everywhere.
2. **One solid button per view.** Blue moves forward, green saves.
3. **Colour shows the result, never the history.** Red is a problem, amber is missing information, blue is neutral. Words always say the same thing as the colour.
4. **Short history.** Three items on the main screen; the full list has its own page, 20 at a time.
5. **No codes in view.** RxCUI, label IDs and raw times go. A package code (NDC) stays, because it helps match a box.
6. **Light and dark together.** Colours come from one shared set with two modes, so no screen can miss dark mode.

Contrast, measured for the main pairs (4.5:1 is the minimum for text, 3:1 for borders):

| | Light | Dark |
|---|---|---|
| Main text on card | 15.00 (on page) | 14.53 |
| Helper text on card | 6.36 | 8.05 |
| Blue button label | 5.82 | 9.03 |
| Green button label | 5.50 | 9.06 |
| Red, amber and green labels | 5.69 or more | 8.20 or more |

## 3. B1: medicine search and cabinet

**Problems now**
- A search for acetaminophen returns 522 results, with no filter.
- Each result has two buttons named by number ("Inspect 421071", "Select 421071").
- Inspect opens its details inside a small scrolling list.
- The source link opens raw data, not a readable page.
- "Napa" and "Seclo" find nothing, and the screen does not say what to try.

**New flow**
1. In My cabinet, press **Add medicine**.
2. Type a name and press **Search**. Results appear as clean rows: name, form, and Generic or Brand.
3. Filter by form (Tablet, Capsule, Liquid, Suppository) or by Generic and Brand. The count updates: "285 of 522 results".
4. Press a row. The panel on the right shows its ingredients, strength and form. This replaces both Inspect and Select.
5. Correct the strength or form if needed, tick "This matches my package", and press **Add to cabinet**.
6. A short message says "Added. Find its label?" and links to B2.

**My cabinet itself** is a searchable list: name, strength, form and status. Opening a
medicine shows its details, with Edit as a button and Pause, Archive and Remove under
⋯. Edit history opens only on request.

**Every state**

| State | What the user sees |
|---|---|
| Before searching | "Search by the generic name on the package, such as paracetamol" |
| Searching | Grey placeholder rows |
| Nothing found | "No match for Napa. This is a US list, so try the generic name on the package", and **Add it yourself** |
| Service down | "The medicine list is not available right now", with Try again and Add it yourself |
| Details missing | "RxNorm does not list the strength. Copy it from your package" |
| Added by hand | Label "Added by you" |
| Caregiver who can only view | List without the add and edit buttons |

**Rules that stay.** Nothing is selected automatically. An RxNorm name cannot be
edited. A person must tick the box before saving. The required US National Library of
Medicine notice stays, in small print under the results.

**Code changes**
- Server: `medicine-search` accepts `form` and `type`, and returns the total before and after filtering. Generic or Brand comes directly from RxNorm. The form filter reads words in the official RxNorm name, and only filters; it is never saved.
- Client: `AddMedicinePage`, `SearchResults`, `CheckMedicinePanel`, `CabinetList`, `MedicineDetailsPanel`.
- The readable link is RxNav. The page opens, but I still need to confirm it lands on the right medicine.

## 4. B2: label information

**Problems now**
- Label choices show RxCUI, label ID, set ID and dates such as `20261002`.
- The button reads "Review label 00fce06a-499a-…".
- Percocet's warnings are about 22,000 characters in one block.
- "Find" and "Refresh" do nearly the same job, and the source link opens raw data.

**New flow**
1. Choose a medicine. If no label is saved, matching labels load by themselves.
2. "Which label matches your package?" lists each maker and the date it was updated.
3. Press one to preview: maker, how it is taken, package codes and what it is for.
4. Tick "This label matches…" and press **Save label**.
5. The saved card then shows a one-line summary: made by, label updated, saved from openFDA, and **Read full label**.
6. Sections sit on the left, with the exact text in the middle and **My note** on the right. On a phone, sections open one at a time.

**Section names in plain words**

| FDA section | Shown as |
|---|---|
| Boxed warning | Serious warnings (red, always first) |
| Purpose; indications and usage | What it is for |
| Contraindications | Do not use if |
| Warnings; warnings and cautions | Warnings, or "Other warnings" when there is a serious one |
| Active ingredient | Active ingredients |
| Dosage forms and strengths | Forms and strengths |
| Storage and handling | Storage |

Only sections that exist are shown. Long text starts with about 600 characters, cut at
the end of a sentence. Nothing is reworded.

**Every state**

| State | What the user sees |
|---|---|
| No medicines yet | "Add a medicine first", linking to B1 |
| Added by hand | "Labels need a medicine from the search list", with a link to search |
| No label found | "No matching US label. Check the leaflet in your package" |
| Medicine changed after saving | Amber notice: "Check that this label still matches", and **Check label** |
| Service down | The saved label stays readable; only new searches are paused |

**Rules that stay.** The person confirms the match. A missing section is never shown as
"no risk". Notes stay private, and separate from the label text.

**Code changes**
- Server: add a DailyMed link, built from the set ID that is already saved. I tested it for your Percocet label and it opens the right page.
- Client: `LabelPage`, `ChooseLabel`, `LabelPreview`, `LabelReader`, `MyNote`, and one file that maps section names.

## 5. B3: ingredient check

**Problems now**
- Saved reviews look exactly like action buttons, so history and actions are confused.
- Tick boxes float in the middle of the screen, away from the medicine name.
- A large "Review ingredients for …" button sits under every medicine.
- The same comparison appears again and again.
- The server sends the complete label evidence for all 20 reviews just to show a list.

**New flow**
1. Tick medicines. The whole row can be pressed, and the box sits beside the name.
2. Press **Compare 2 medicines**.
3. If some ingredients are not confirmed, one panel lists them together. Tick each one after checking the package, then press **Confirm and compare**. The boxes start empty.
4. The result appears on the right, with shared ingredients in red.
5. Add a note if useful, and press **Mark as reviewed**.

**Results**

| Result | Colour | Words |
|---|---|---|
| Same ingredient | Red | "Same ingredient in both medicines. Ask a doctor or pharmacist before taking them together." |
| No match found | Blue, **not green** | "No shared ingredient found. This does not mean they are safe together." |
| Not enough information | Amber | "Herbal mix has no ingredient list, so this check is not complete." |

Green is avoided because people would read it as "safe".

**History**
- The main screen shows the three newest checks as small rows with a coloured label.
- If the same medicines were checked before, only the newest one shows.
- **All checks** has the full list: result, medicines, time and status, filters by result, and 20 at a time. Repeated ones are marked "Older check".
- Nothing is deleted.

**More states.** Fewer than two medicines: "Add another medicine to compare".
Ingredient service down: confirmed medicines can still be compared. Medicine changed
later: amber notice with **Check again**.

**Code changes**
- Server: the list returns a short summary and can filter by result. A "recent" view returns the newest check for each group of medicines. Full evidence loads only when one check is opened.
- Server: medicines with no RxNorm product are marked "No ingredient list" before comparing, so the user knows early.
- Client: `IngredientCheckPage`, `ChooseMedicines`, `ConfirmIngredients`, `CheckResult`, `RecentChecks`, `AllChecksPage`.

## 6. B4: Ask, with Groq

**Problems now.** There is no AI, only four fixed questions and keywords. Any question
with the word "my" is refused, so "Which of my medicines…" cannot work. Saved questions
grow without limit on the main screen.

### What the user sees
- **Ask about:** all my medicines, or one of them.
- **Medicines Ask can see:** a list with tick boxes, so any medicine can be left out.
- A short answer with its sources, marked "Written by AI. Check it against the sources."
- Four suggested questions, three recent questions with **See all**, and the number of AI answers left today.
- The first time, the patient's owner agrees to sending medicine details to Groq. It can be turned off later.

### What is sent

| Sent to Groq | Never sent |
|---|---|
| The question | Patient name, email or account |
| Names, strength, form and ingredients of ticked, active medicines | Personal notes and prescriptions |
| The label parts that match the question | Doses, times and history |
| | Caregivers and database IDs |

People can still type personal details into the question, so the page asks them not to.
Obvious phone numbers and email addresses are blocked before sending.

### How a question is handled

| Kind of question | Example | What happens |
|---|---|---|
| About ingredients | "Which of my medicines contain acetaminophen?" | The **app** finds the matches from confirmed ingredients. The AI only writes the sentence |
| About a label | "What does the Percocet label say about alcohol?" | The AI answers from the saved label text, with exact quotes |
| About taking two together | "Can I take Percocet with ibuprofen?" | Shared ingredients, label text and "Ask a doctor or pharmacist". Never yes or no |
| About changing treatment | "Should I stop?", "How many can I take?" | Not sent to the AI. The page says who to ask |
| Not about these medicines | "Who won the match?" | "I can only answer from your medicines and their labels" |

### Checks before an answer is shown
1. The reply has the expected fields: answer, can it be answered, quotes, medicines.
2. Every quote exists word for word in the saved label.
3. Every medicine named is one the user ticked.
4. The answer contains no instruction to take, stop or change a medicine.

If a check fails, the AI answer is dropped and the matching label text is shown instead.
These checks catch made-up quotes and names. They cannot prove that every sentence is
right, which is why the source always sits beside it.

### Staying inside the free limit
Groq's published table shows 10 requests a minute, 100 a day, and 200,000 tokens a day
(a token is about four letters). It is labelled "Developer plan", so check the figures
in your own account. To reach 100 questions, each one can use about **2,000 tokens** in
total. One full Percocet warning section alone would use about 5,500. So:

- Send only the label parts that match the question, up to about 4,000 characters.
- Keep answers short, and ask the model for low reasoning effort.
- Reuse a saved answer when the same question is asked about the same labels.
- Count the day's AI answers on the server, shared by everyone using the app.
- Allow each person a few questions a minute.
- With no key, no internet or no answers left, show exact label text as today.

### History
Three recent questions show on the main screen. **See all** opens a page with search, a
filter by medicine and 20 at a time. Each one can be deleted, which also clears its
answer and quotes.

### Code changes
- `server/features/ask/`: `routes.js`, `rules.js` (question kinds, limits), `find-passages.js`, `groq.js` (the only file that talks to Groq), `check-answer.js`, `model.js`.
- Saved questions gain these fields: the answer, the medicines included, "AI" or "label text", and the model name. Old saved questions still open.
- The key goes in `server/.env.groq.local`, which Git already ignores. You create it yourself, and the start scripts will load it. I never need to see it.

### Groq's terms
The agreement says users must be 18 or over, the service is not for consumer use, it
should not be used for medical advice, and it must not handle protected patient health
information without a separate agreement. A medicine list without a name is still
sensitive. **Use only sample patients for the demo.** Real patients would need a fresh
review of the terms.

## 7. Shared parts needed first

B1 to B4 need a few shared pieces. They are small, and every later feature uses them:
the new menu and page frame, colours for light and dark, Button, Tabs, Badge, message,
side panel, empty and loading states, `useSave`, `useList` and the date format.

Until Ihfaz's and Sahir's screens are converted, they keep working in their present
style inside the new menu. They are not redesigned in this step, and C5 stays until its
own step.

## 8. Order of work

| Step | Work | Finished when |
|---|---|---|
| 1 | New branch; run all tests and record the results | Starting point saved |
| 2 | Shared parts, in light and dark | Old pages still work in the new frame |
| 3 | B1 server, then screens, guide page and tests | Section 9 passes for B1 |
| 4 | B2 | The same for B2 |
| 5 | B3 | The same for B3 |
| 6 | B4 without AI: new page, medicine list, label text, history | Works with no key |
| 7 | B4 with Groq, using a pretend service in tests | All checks and limits tested |
| 8 | Real Groq test with your key and sample medicines | You see real answers |
| 9 | Full test run, screenshots, viva sheet and practice tasks | Results reported, including failures |

Code follows the [clean code plan](CLEAN_CODE_PLAN.md): small files, clear names, one
step per line. After each feature you read it, explain it back, and try one practice
task.

## 9. Each feature is done when

- [ ] It matches the Figma screen at 1440 px and 390 px, **in light and dark**
- [ ] Every state in this plan has been seen on screen
- [ ] One solid button per view, and no codes or raw times
- [ ] It works with the keyboard, and focus is easy to see in both modes
- [ ] Text contrast is at least 4.5:1, and borders of controls at least 3:1, in both modes
- [ ] Owner, caregiver with view access, and a person without access have been tested
- [ ] Old records still open
- [ ] Server tests and the full interface test pass
- [ ] Its guide page is written

**Extra B4 tests:** correct answer, made-up quote, unknown medicine, broken reply,
timeout, limit reached, no key, treatment question, "together" question, a label
containing instructions to the AI, a left-out medicine, consent turned off, and proof
that no name or note is sent.

## 10. Needed from you

1. A Groq account and key, before step 7 ends. Everything before that works without it.
2. The limits shown in your Groq account.
3. Faculty's view on AI-written code, as explained in section 9 of the clean code plan.
4. Any change to the four default choices in section 1.

## 11. Build prompt

> Build B1 to B4 of MediMate from `docs/redesign/B1_TO_B4_PLAN.md`, in the order of
> section 8. Follow the Figma page "UI Redesign v2" and the writing rules in
> `CLEAN_CODE_PLAN.md`, because a student must explain and change this code live.
>
> Use the shared colours so every screen works in light and dark, and check both before
> calling a screen finished. Show one solid button per view, at most three history
> items on a main screen, and no codes or raw times. Never use green for "no shared
> ingredient".
>
> Keep every safety rule in the plan: people confirm matches themselves, missing
> information is never shown as safe, and B4 never gives a yes or no about treatment.
> Send Groq only what section 6 allows, check each answer before showing it, and fall
> back to exact label text.
>
> Change no A or C feature, and delete no stored data. Keep existing web addresses, and
> only add to them. After each step, run the tests and report what passed and what
> failed. Do not commit or push unless asked.
