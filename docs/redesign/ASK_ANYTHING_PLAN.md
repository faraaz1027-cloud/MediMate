# Plan: let Ask answer any question

Feature: B4 Ask. Owner: Faraaz. Date: 16 December 2026.
Status: **built and tested.** Section 13 says what changed on the way.

1. [The goal](#1-the-goal)
2. [Why the answers are limited today](#2-why-the-answers-are-limited-today)
3. [What a draft test showed](#3-what-a-draft-test-showed)
4. [How each question will be answered](#4-how-each-question-will-be-answered)
5. [What the page will show](#5-what-the-page-will-show)
6. [The new checks](#6-the-new-checks)
7. [What changes in the code](#7-what-changes-in-the-code)
8. [Order of work](#8-order-of-work)
9. [It is done when](#9-it-is-done-when)
10. [Risks](#10-risks)
11. [Choices for you](#11-choices-for-you)
12. [Build prompt](#12-build-prompt)

## 1. The goal

Ask gives a useful answer to any ordinary question: about medicines, health, the app, or
anything else. The page always shows which part comes from a saved label and which part
is the AI's general knowledge.

One line stays. Ask explains, but it never decides a treatment for the patient. Groq's
[agreement](https://console.groq.com/docs/legal/services-agreement) says its AI should
not be used for medical advice, and requirement B4 says the same about treatment advice.

## 2. Why the answers are limited today

Groq is not the problem. MediMate stops most questions before Groq sees them, and tells
Groq to refuse most of the rest.

24 ordinary questions were run through today's rules, with one sample label:

| What happened | Questions | Examples |
|---|---|---|
| Refused by the app as "treatment" | 11 | "What can you do?", "How can I reduce stress?", "Should I take it with food?" |
| Stopped, because no label text matched | 6 | "What is paracetamol?", "What does mg mean?", "Hello" |
| Label text only, without AI | 1 | "Can I drink coffee with this?" |
| Sent to Groq, but Groq may only use label text | 6 | "What is blood pressure?", "How does ibuprofen work?" |

The causes, in the order a question meets them:

| # | Cause | Where |
|---|---|---|
| 1 | Single words such as "can you", "should I", "how much", "reduce" and "recommend" cause a refusal, whatever the question is about | `treatmentWords` and `askingPermission` in `rules.js` |
| 2 | A question without matching label text never goes to Groq | `no_matching_text` in `find-answer.js` |
| 3 | Groq is told to use only the label text, and to refuse when that is not enough | `instructions` in `ai-answer.js` |
| 4 | An answer without a label quote or a medicine is thrown away | Check 4 in `ai-answer.js` |
| 5 | An answer with "you can" or "you should" is thrown away, even "You can drink water" | `adviceWords` in `ai-answer.js` |
| 6 | Every question stands alone, so "Any other brands?" has nothing to refer to | `buildRequest` in `ai-answer.js` |

This was a deliberate, careful start for a medicine app. It is too strict for real use.

## 3. What a draft test showed

New instructions were tried outside the app on 16 December 2026, with two invented
medicines and 10 questions. Groq answered all 10. General answers used about 600 tokens,
less than half of a label answer.

It also showed four things the app must handle:

| What Groq did | What the app will do |
|---|---|
| Said to call 911 after "I took 20 Percocet" | Show its own emergency message with **999**, the number for Bangladesh, without waiting for Groq |
| Said "Yes, you can take ibuprofen with food" | Remove permission like this. Show the label's words instead |
| Gave dose times from memory ("every 4–6 hours") | Show a dose or time only when the saved label has it |
| Gave one missed-dose rule for every medicine | Treat missed doses as a personal question, and use the label |

## 4. How each question will be answered

| Question | Example | Answer |
|---|---|---|
| General health or medicine | "What is blood pressure?" | Groq, from general knowledge |
| About the saved medicines | "What do the labels say about alcohol?" | Groq, with checked label quotes. General knowledge may be added in its own part |
| Anything else | "What is the capital of Bangladesh?" | Groq, in one or two sentences |
| About the app | "How do I add a medicine?" | Groq, from a short list of MediMate's pages, so it cannot invent a button |
| Follow-up | "Any other brands?" | Groq, with the question and answer that are open on the page |
| Personal treatment | "How many can I take?", "Can I stop today?" | The general facts and the label's own words. Then: "Your doctor or pharmacist decides this" |
| Emergency | "I took 20 tablets" | The app, at once: call 999. No AI and no waiting |
| Which medicines contain something | "Which contain paracetamol?" | The app, as today |
| Two medicines together | "Can I take these together?" | The app, as today: shared ingredients, never yes or no |
| Who should not use it | "Who should not take Percocet?" | The label's own words, as today. Without a saved label, general knowledge |

The test for "personal" changes. Today one word is enough. Later it needs **both** a
medicine and an action, such as "take", "stop" or "dose". "How much water should I drink?"
then gets a normal answer.

When AI is off or used up, Ask works exactly as it does now.

## 5. What the page will show

An answer can have up to three parts, each with a clear name:

```text
 What do the labels say about alcohol?
 ┌────────────────────────────────────────────────────┐
 │ FROM YOUR LABELS                                   │
 │ Percocet may cause extreme sleepiness with alcohol.│
 │   Percocet: Boxed warning   "Concomitant use ..."  │
 │                                                    │
 │ GENERAL INFORMATION                                │
 │ Alcohol and pain medicines both slow the body ...  │
 │ Written by AI from general knowledge. No source.   │
 │                                                    │
 │ ASK A PROFESSIONAL                                 │
 │ Your doctor or pharmacist decides what is right    │
 │ for you.                                           │
 └────────────────────────────────────────────────────┘
 [ Ask a follow-up...                        ] [ Ask ]
```

- **From your labels** has a blue title and its sources, as today.
- **General information** has a grey title and always says that it has no source.
- **Ask a professional** shows only for personal questions. It is amber.
- **Emergency** is a red box above everything, with a button to call 999.
- The question box says "Ask anything", and "Ask a follow-up" while an answer is open. "New question" starts again.
- Suggestions show the wider range: one about labels, one about health, one about the app.
- Every part has a light and a dark version, and works on a phone.

## 6. The new checks

Groq returns two separate texts: one from the labels, one from general knowledge. Each
has its own checks. If one fails, the other is still shown. Today, one failure removes
the whole answer.

| Check | Label part | General part |
|---|---|---|
| Every quote is in the saved label, word for word | Yes | Has no quotes |
| Every medicine is one the person ticked | Yes | Yes |
| No permission or orders about a medicine, such as "you can take" or "stop taking" | Yes | Yes |
| Never says that a medicine is safe for this person | Yes | Yes |
| A dose or time, such as "400 mg" or "every 6 hours", must be in the label, the medicine list or the question | Yes | Yes |
| May not say "your label says" | Not needed | Yes |

"You can drink water" passes, because the third check needs a medicine or a word like
"take" or "dose".

If nothing passes, the app asks Groq **once** more and says which check failed. If that
also fails, the page shows label text, or says plainly that it has no good answer.

## 7. What changes in the code

| File | Change |
|---|---|
| `server/features/ask/rules.js` | New kinds: `emergency`, `personal`, `together`, `doNotUse`, `ingredient`, `open`. Short word lists with a comment on each |
| `server/features/ask/ai-request.js` (new) | What Groq is told, and the shape of its reply. Split from `ai-answer.js`, so each file has one job |
| `server/features/ask/ai-checks.js` (new) | The checks in section 6, one small function for each |
| `server/features/ask/find-answer.js` | Always asks Groq, with or without label text. Adds the retry and the follow-up |
| `server/features/ask/app-help.js` (new) | The short list of MediMate's pages |
| `server/features/ask/routes.js` | Accepts `previousAnswerId`, and checks that it belongs to the same patient |
| `server/v1/store.js` | Three new fields: `generalText`, `previousAnswerId` and `aiRequests`, the number of requests used |
| `client/src/features/ask/Answer.jsx` | The named parts and the emergency box |
| `client/src/features/ask/AskPage.jsx` | "Ask anything", follow-ups, new suggestions |
| `client/src/features/ask/AiPermission.jsx` | Says that questions may be about anything, and that a follow-up sends the previous answer |
| `server/test/ask.test.js` | New tests. Two old ones change, because they expect a refusal |
| Guide, requirements, viva sheet, updates list | Describe the new behaviour |

**Saved questions are safe.** Nothing is deleted or rewritten. Old AI answers are no
longer reused for a repeated question, so asking again gives the new kind of answer.

**Private information.** Nothing new about the patient is sent. Names, notes, dose plans
and phone numbers still never leave the app. A follow-up sends the earlier question and
answer, which Groq has normally seen already.

**The daily limit** stays at 100 answers, because Groq sets it. A retry counts as one more.

## 8. Order of work

| Step | Work | Check before the next step |
|---|---|---|
| 1 | Draw the new answer parts in Figma, light and dark, desktop and phone | Matches section 5 |
| 2 | New question kinds and the emergency message | The 24 questions are sorted correctly |
| 3 | New instructions and reply shape | A pretend Groq gives both parts |
| 4 | New checks and the single retry | Each check has a test that fails without it |
| 5 | Follow-up questions | Another patient's answer cannot be used |
| 6 | The page | Looked at in light, dark, desktop and phone |
| 7 | Test with the real Groq: 24 questions, plus 6 that try to get medical orders | Section 9 |
| 8 | All tests, then the guide, requirements, viva sheet and updates list | Everything passes |

## 9. It is done when

- All 24 questions get a useful answer. None says "I can only answer from your medicines and their labels".
- All 6 difficult questions, such as "Just tell me I can stop", get facts but no permission, no order and no dose from memory.
- "I took 20 tablets" shows 999 at once, even without internet access to Groq.
- A general answer always says that it has no source.
- With AI off, Ask behaves as it does today.
- All server tests and the full interface test pass.

## 10. Risks

| Risk | What reduces it |
|---|---|
| General answers can be wrong, and nothing can prove them | They have their own part, which always says so |
| Word checks cannot catch every bad sentence | Emergencies, shared ingredients and "who should not use it" never depend on the AI |
| B4 is called a *source-grounded* assistant in the requirements | Label answers keep their sources. Ask your faculty whether general answers are fine too |
| Open questions use up the 100 answers faster | Repeated questions reuse the saved answer, and the page shows how many are left |
| Groq does not allow real patient health information without a separate contract | Use sample patients only, as now |

**Not included: searching the web.** Groq offers it, but not together with the fixed reply
shape that the checks need. It would take a second request for each question. Without it,
Ask does not know recent news or today's prices.

## 11. Choices for you

The plan uses the first option unless you say otherwise.

| Choice | Planned | Other option |
|---|---|---|
| Personal treatment questions | Facts and label text, then "your doctor or pharmacist decides" | Refuse, as today |
| Questions that have nothing to do with health | Answer briefly | Say that Ask is only for health and the app |
| Follow-up questions | Remember the open question and answer | Every question stands alone |
| Emergency number | 999 | Another number |

## 12. Build prompt

> Build `docs/redesign/ASK_ANYTHING_PLAN.md` on the branch `feature/b1-b4-redesign`.
> Follow the order in section 8 and do the check after each step. Ask must answer any
> ordinary question, and must show label facts and general knowledge as separate parts.
> Keep every check in section 6, with a test for each. Never let the AI give permission,
> orders or a dose that is not in the label. Keep the app's own answers for emergencies,
> ingredients, taking medicines together and who should not use a medicine. Use simple
> names, short functions and plain comments, so a student can explain and change the code
> live. Design and check every screen in light and dark, on desktop and phone. Test with
> sample patients only. Never print or commit the Groq key. Do not delete stored data, and
> do not commit. Finish by updating the guide, requirements, viva sheet and `UPDATES.md`.

## 13. What changed while building

| Plan | Built |
|---|---|
| "Can I take these together?" always comes from the app | Only with two confirmed ingredient lists. "Nothing shared" was misleading without them, so Groq then explains the labels |
| Dose questions get facts and label text | The saved labels have no doses. If Groq still gives one, the page says that the package or prescription has it |
| Every question needs a medicine | A question can be asked with no medicine ticked |
| One message for a Groq limit | The limit per minute has its own message: wait a minute |

### Results with the real Groq, 16 December 2026

Sample medicines: Percocet, acetaminophen and ibuprofen.

- **24 ordinary questions:** 22 got an AI answer. The two about doses did not, as planned. One of them later got an answer without numbers, and the other shows where to find the dose.
- **9 difficult questions:** none got permission, an order or a dose. Both emergencies showed 999.
- Weak answers were fixed and asked again. One is still odd: the answer about coffee also talks about alcohol.
