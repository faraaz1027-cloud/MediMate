# Faraaz Jamil Chowdhury viva sheet

Student ID 24241205. Own functions B1, B2, B3 and B4. Human rehearsal status:
**NOT_RUN**. Answer from the actual source and synthetic records.

## Show and explain your four workflows

| ID | Demonstration | Code to open | Stored result and failure |
| --- | --- | --- | --- |
| B1 | Search, explicitly review/save a candidate, edit/filter/archive; show manual fallback. | `client/src/features/cabinet/`, `server/features/cabinet/` | Cabinet/revision/source records. Names for external identities come from the server; unmatched search is not an automatic match. |
| B2 | Choose applicable label, inspect original passages/date, save note and remove label/note independently. | `client/src/features/label-info/`, `server/features/label-info/` | MedicineCard/source snapshot and independent note. An outage retains labelled saved evidence without claiming fresh retrieval. |
| B3 | Confirm ingredient identities, compare combination/duplicate products, acknowledge overlap/insufficiency. | `client/src/features/ingredient-check/`, `server/features/ingredient-check/` | IngredientConfirmation/review/source metadata. Missing evidence never means safe. |
| B4 | Ask a label question and check its quote, ask a general question and a follow-up, ask "Can I stop this?", show the emergency message, then delete a question. | `client/src/features/ask/`, `server/features/ask/` (start with `find-answer.js`) | Saved question, answer, sources and feedback. Deleting clears them. Without an AI answer, exact label text is shown. |

New to the code? Start with the [code guide](../guide/START_HERE.md). It has one page for
each of your features and recipes for common changes.

Read the access checks in `server/core/access.js`, the `models.js` of your features, and the error
handling in `client/src/app/request.js`.
Source metadata is not the same as a patient's private note or a clinical decision.

## Viva questions and answer cues

1. **Why explicit RxNorm selection?** Search can be ambiguous and has limited local
   product coverage. The server resolves the chosen RxCUI and retains provenance;
   a client-supplied display name cannot assert an external identity.
2. **How is manual fallback labelled?** It is user-entered/unverified and must not
   silently acquire the guarantees of an externally identified record.
3. **How do source and note removal differ?** Each can be removed without erasing
   the other; source passages remain separate from personal commentary.
4. **What does source applicability mean?** The user reviews the product/label match;
   display the saved URL, identifier, retrieval time and original passages. It is
   not a clinician's assessment or a guarantee of the newest label.
5. **Why confirm ingredients before comparison?** Alias/combination identities need
   reviewed evidence. Overlap, supporting label text and insufficient data are
   separate outcomes; there is no complete interaction checker or safe verdict.
6. **Is B4 generative AI?** Yes. Groq answers any question in two separate parts. The
   label part needs quotes that are in the saved label word for word. The general part
   has no source, and the page says so. The server drops a part that gives permission,
   orders or an unknown dose. The app itself handles emergencies and ingredient lists.
   Treatment questions get facts, and a doctor or pharmacist decides.
7. **What happens after cabinet details change?** Explain stored revisions, stale
   applicability/ingredient confirmation and which workflows require renewed review.
8. **How are malicious source/note strings displayed?** React text rendering avoids
   executing embedded markup; permission and schema/field validation remain server
   responsibilities. Explain revocation, cross-patient IDs and response failures.

## Your live modification task

Change only **B1 transcribed strengthText** from a 200 to an 80 bound in the practice
copy. Preserve the full server-resolved external product name and identity.

1. In `client/src/features/cabinet/limits.js`, change `STRENGTH_MAX_LENGTH` to 80. All
   three forms use it. The name limit stays 500 and the form limit stays 200.
2. In `server/features/cabinet/rules.js`, change `STRENGTH_MAX_LENGTH` to 80. Adding and
   editing both use it.
3. Change only CabinetItem.strengthText in `server/features/cabinet/models.js` to String with maxlength 80.
   Do not change PrescriptionInstruction.strengthText or immutable source passages.
4. Explain why both create and update paths need validation, and why the current
   db.update helper does not gain universal validation from this model edit.
5. Test 79/80 accepted, 81 rejected; rejected edits must preserve record, revision
   and history. Mongoose document insert must reject an 81-character field in
   the modified reference. Stored descriptions must never be silently truncated.
6. Build and test the actual strength input, refresh/restart, then rerun the source
   and cabinet regressions. Discuss handling of pre-existing longer descriptions.

Focused reference test, from the rehearsal source:

```powershell
$env:VIVA_EXPECT_LIMIT = '80'
node verification/step18/api.mjs server/test/viva-faraaz.test.js server/test/cabinet.test.js server/test/rxnorm.test.js server/test/information-cards.test.js server/test/ingredient-reviews.test.js server/test/educational-answers.test.js server/test/ask.test.js
```

`faraaz-reference.patch` is an answer key, already applied only in the supplied
reference copy. The canonical Source application is unchanged.

## Evidence you must record

Show your changed input, valid/invalid API requests, persisted field, unchanged
state after rejection, source provenance and passing tests. Hide session/CSRF
values. Record your own reviewed commit/Jira item and explanation. Historical
RxNorm/openFDA successes and Codex's reference run do not establish your viva pass.
