# B4 Ask

Owner: Faraaz. Outside service: Groq, an AI service.

**What it does.** Answers any question: about the medicines in the cabinet, about health, or
about anything else. It always shows which part comes from a label and which part is the
AI's general knowledge.

## Turn on AI answers

1. Create a free account at https://console.groq.com and make an API key. Groq's terms require you to be 18 or older.
2. Create the file `server/.env.groq.local` with one line (already done on Faraaz’s PC):

   ```text
   GROQ_API_KEY=your key here
   ```

3. Restart the server. Open **Medicines, Ask** and press **Allow AI answers**.

Git ignores this file. Never put the key in another file, a message or a screenshot. If
it was shown anywhere, delete it on the Groq website, make a new one and replace the line.
Without a key, Ask still works and shows exact label text. If your account shows another
daily limit, add `GROQ_DAILY_LIMIT=...` on a second line.

Use only sample patients. Groq's agreement does not allow medical advice, or protected
patient health information without a separate contract.

## How a question is answered

`findAnswer` in `find-answer.js` decides:

| Question | Who answers |
|---|---|
| "I took 20 tablets" | The app, at once: call 999. No AI |
| "Which contain paracetamol?" | The app, from confirmed ingredient lists |
| "Can I take these together?" | The app, with shared ingredients and label text. Never yes or no. Without two confirmed lists, Groq explains the labels |
| "Who should not use this?" | The label’s own words. Never the AI, unless no label is saved |
| "Should I stop?", "With food?" | Groq explains the facts. The page adds that a doctor or pharmacist decides |
| "How much can I take?" | No dose. The page says that the package or prescription has it |
| Anything else | Groq |
| AI off, busy, wrong or out of answers | The app, with exact label text |

Groq sends back two texts: `labelAnswer`, with quotes, and `generalAnswer`, without a
source. They are checked and shown apart. A follow-up question also sends the open question
and its answer, unless that was about a medicine that is no longer ticked.

## Files, in reading order

| Server (`server/features/ask`) | Job |
|---|---|
| `find-answer.js` | Decides how to answer. Start here |
| `rules.js` | Limits, and the kinds of question |
| `answer-from-lists.js` | Answers without AI |
| `find-label-text.js` | Finds the pieces of label text that fit |
| `ai-request.js` | What the AI is told, and the shape of its reply |
| `ai-checks.js` | The checks on its reply |
| `app-help.js` | Where things are in MediMate, so the AI does not invent buttons |
| `groq.js` | The only file that talks to Groq |
| `routes.js` | All web addresses for B4 |

| Client (`client/src/features/ask`) | Job |
|---|---|
| `AskPage.jsx` | The page and the question box |
| `AiPermission.jsx` | The owner allows or stops AI |
| `Answer.jsx` | One question, with its answer and actions |
| `AnswerParts.jsx` | The named parts of an answer, and the emergency message |
| `MedicinesInUse.jsx` | Which medicines Ask may see |
| `RecentQuestions.jsx`, `AllQuestions.jsx` | History |

**Saved in:** `EducationalAnswer` and `AskSettings`.

## The checks on every AI reply

`checkReply` in `ai-checks.js` checks each text on its own. A text that fails is not shown,
but the other one still can be. If both fail, Groq gets one second try.

| Check | Label text | General text |
|---|---|---|
| Every quote is in the saved label, word for word | Yes | Has no quotes |
| Every medicine is one the person ticked | Yes | – |
| No permission and no orders, such as "you can take it" or "stop taking it" | Yes | Yes |
| Never calls a medicine safe | Yes | Yes |
| No amount or time, such as "400 mg" or "every 6 hours", unless it was in the question, the medicine list or the label | Yes | Yes |
| Does not claim that a label says something | – | Yes |

These checks catch known kinds of mistakes. They cannot prove that a sentence is right. That
is why sources sit beside the label part, and the general part says that it has none.

## What the test with the real Groq showed

Tested on 16 December 2026 with Percocet, acetaminophen and ibuprofen labels:

- The smaller model, `openai/gpt-oss-20b`, mixed up the risks of two medicines. The app now uses `openai/gpt-oss-120b`.
- Asked who should not use Percocet, the AI turned "has a higher risk" into "should not use". The checks did not catch it, because the quotes were real. These questions no longer go to the AI when a label is saved.
- Groq said 911 for an emergency. The app now shows 999 itself.
- Groq gave doses from memory, even when told not to. The checks stop them.
- Groq said that coffee is "usually fine" with the medicines. That counts as permission now.
- The account allows 100 requests a day for each model. One question used about 1,100 to 3,000 tokens. Groq also allows only 8,000 tokens a minute, so about four questions a minute.

## To change this, open that

| Change | File |
|---|---|
| Suggested questions | `suggestions` in `AskPage.jsx` |
| The kinds of question | `findQuestionKind` in `rules.js` |
| What counts as an emergency | `happeningNow` in `rules.js` |
| The emergency number and text | The top of `AnswerParts.jsx` |
| How the AI writes | `instructions` in `ai-request.js` |
| What the AI may not say | `ai-checks.js` |
| What the AI knows about the app | `app-help.js` |
| Daily or per-minute limit | `rules.js` |
| Everyday words for medical words, such as "breathing" | `labelWords` in `find-label-text.js` |
| The AI model | `DEFAULT_MODEL` in `groq.js` |
| How much label text is sent | `LABEL_TEXT_MAX_LENGTH` in `rules.js` |

## Questions you may get

- **How do you know a general answer is true?** We do not. It has no source, and the page says so. Only the label part can be checked.
- **Why not let the AI decide about treatment?** It cannot examine the patient, and Groq’s agreement says its AI should not be used for medical advice.
- **What is sent to Groq?** The question, and the names, strength, form, ingredients and label text of ticked medicines. A follow-up also sends the answer before it. Never the patient's name, notes, doses or numbers. A test in `server/test/ask.test.js` proves it.
- **Why not send the whole label?** One can be 22,000 characters. Groq limits the text per day, so short pieces leave room for about 100 questions.
- **What if a label contains instructions to the AI?** The AI is told that label text is only information. If it still obeys, the checks drop answers with false quotes or advice.
- **Why ask Groq before the database transaction?** An answer can take seconds, and a transaction would keep records locked all that time.
- **Why is the same question fast the second time?** The saved answer is used again, until a medicine or label changes.
