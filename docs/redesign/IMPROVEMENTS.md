# Test result and improvements

Whole app test of 17 December 2026, with sample data. Tested as the owner, as a caregiver
with most rights and as a caregiver with few rights, in light and dark, on desktop and phone.

1. [Verdict for each feature](#1-verdict-for-each-feature)
2. [Faults that were found and solved](#2-faults-that-were-found-and-solved)
3. [Improvements to choose from](#3-improvements-to-choose-from)
4. [Not tested](#4-not-tested)

## 1. Verdict for each feature

**Ready** = works, and a customer can use it without help. **Nearly** = works, but the
improvement with that number matters for a real customer.

| Feature | Verdict | Why |
|---|---|---|
| Sign-in and account | Nearly | Works, and the password can be shown. A forgotten password cannot be reset (4) |
| A1 Prescriptions | Ready | Three clear steps, and nothing is confirmed without a tick |
| A2 Schedules | Nearly | Works and warns about wrong times, but much has to be typed (5) |
| A3 Stock and refill lists | Ready | Doses from before the first count now have a clear choice (2) |
| A4 Pharmacies | Ready | Works with the real map. Searching by area name would help (3) |
| B1 My cabinet | Nearly | Works, but local brands such as Napa are not found (1) |
| B2 Label information | Ready | Works with the real openFDA, for US products |
| B3 Ingredient check | Nearly | Right for known products. It cannot check a local brand (1) |
| B4 Ask | Ready | Emergencies, quotes and the list of medicines work |
| C1 Tasks | Ready | Clear, also for a caregiver with few rights |
| C2 Doses | Ready | The clearest page of the app |
| C3 Missed doses | Ready | Works by itself now. Before, it needed a second program |
| C4 Reports | Ready | The PDF is readable and has no ID numbers |

**Professional look?** Yes. The pages share one style in light and dark. No text has too
little contrast, and nothing is cut off on a phone.

**Would a customer be satisfied?** For a class demonstration and for careful users, yes. For
customers in Bangladesh, improvement 1 comes first: most of them know the brand, not the generic
name.

## 2. Faults that were found and solved

| Fault | Now |
|---|---|
| Missed doses and reminders never worked with the normal start command | The server does both by itself |
| Reminders could be turned on without Telegram | The button waits until Telegram is connected |
| A wrong password showed the same error twice, and the rule was not shown | One error, and the rule is under the field |
| A medicine showed its strength twice, such as "500 mg, 500 mg" | Shown once |
| "dose(s)", "Registered user required" and other technical words | Plain words |
| Ask did not understand "Which of my medicines have acetaminophen?" | It does |
| Ask gave a misleading text when a medicine has no label | It says that there is no label |
| A page that a caregiver got access to appeared only after a reload | It appears by itself |
| The message after saving was as wide as the screen | A small message |
| Emergency SOS had the old design | Removed, as you chose. Saved records stay in the database |

## 3. Improvements to choose from

The most important ones are first. **2, 6, 7, 9 and the Show button of 4 were built on 17 December
2026**, after you chose them. The others are not built.

| # | What is wrong | Why it matters | How to solve it | Size |
|---|---|---|---|---|
| 1 | A typed brand such as Napa has no link to its generic name | Labels, the ingredient check and Ask then know nothing about it | Let the person link "Napa" to paracetamol, and show both names | Large |
| 2, built | Doses from before the first count stay "not subtracted yet" | The only choice was Subtract, which makes a good count wrong | Add "My count already includes these" | Small |
| 3 | Pharmacy search needs your location or coordinates | Nobody knows coordinates | Search by area, such as "Dhanmondi" | Medium |
| 4, half built | A forgotten password cannot be reset | The person loses the account | The "Show" button is built. A reset needs an e-mail service | Large |
| 5 | A schedule does not use "twice daily, 5 days" from the prescription | The times and the end have to be typed | Fill in a suggestion, and let the person check it | Medium |
| 6, built | Paracetamol is called acetaminophen in the US lists | People think that the search is wrong | Say so beside the result, and show tablets first | Small |
| 7, built | The list of patients on a phone is too narrow | With two patients, the names look alike | Give it its own line on a phone | Small |
| 8 | A caregiver has to send a code before you can add them | Extra steps outside the app | Invite by e-mail address | Medium |
| 9, built | Label texts start with their own title, such as "Purpose Pain reliever" | It looks like a mistake | Hide a title that repeats | Small |
| 10 | The app has only English text | Many patients prefer Bangla | A Bangla version of the menu and buttons | Large |
| 11 | Reminders need Telegram | Not everyone has it | Notifications of the browser | Large |

## 4. Not tested

- A real Telegram message. The tests use a pretend bot
- The real Groq in this round. It was tested on 16 December, and its code did not change since
- Reading a new prescription photo in this round
- The whole app with only the keyboard
- Real patients or real medicine data. Everything was done with samples
