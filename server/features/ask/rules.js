// B4 Ask: limits, and what kind of question someone asked. Owner: Faraaz.

export const QUESTION_MAX_LENGTH = 500;
export const MEDICINES_MAX = 20;
export const COMMENT_MAX_LENGTH = 2000;
export const ANSWERS_PER_PAGE = 20;

// Groq's free limit. Set GROQ_DAILY_LIMIT if your account shows another one.
export const DAILY_AI_LIMIT = 100;
// Stops one person from using up everyone's answers.
export const AI_QUESTIONS_PER_MINUTE = 5;

// How much label text is sent with one question. Groq also limits the amount
// of text per day, so short pieces leave room for about 100 questions.
export const LABEL_TEXT_MAX_LENGTH = 4000;

// --- What kind of question is it? -------------------------------------------

// Medicines many people ask about without having them in the cabinet.
export const commonMedicines =
  "paracetamol|acetaminophen|ibuprofen|aspirin|napa|antibiotics?|painkillers?|insulin";

// Words that point to a medicine, also without its name.
const medicineWords = new RegExp(
  `\\b(medicines?|medications?|tablets?|pills?|capsules?|doses?|dosage|it|this|these|them|both|${commonMedicines})\\b`,
);

// Someone asks whether to do something: "Can I ...", "Should she ...".
const askingPermission =
  /\b(can|may|could|must|should) (i|we|he|she|they|you|my \w+)\b|\bsafe\b|\bis it (ok|okay|fine|bad)\b/;

// "Can I still take", but not "Can I remember to take".
const treatmentPermission =
  /\b(can|may|could|must|should) (i|we|he|she|they|you|my \w+) (\w+ )?(take|use|have|stop|skip|start|change|double|increase|decrease|reduce|crush|split|give)\b|\bsafe\b/;

const takingTogether = /\b(together|with|combine|mix|same time|at once)\b/;
const aboutDose =
  /\bhow (many|much|often)\b.*\b(take|use|have|give|tablets?|pills?)\b|\b(doses?|dosage)\b/;
// "Which of my medicines have paracetamol?" also asks for an ingredient.
const aboutIngredients =
  /\b(contains?|ingredients?|made of|what is in)\b|\b(which|what|any)\b.*\b(medicines?|tablets?|pills?)\b.*\b(have|has|with)\b/;

// "Who should not use this?" is too important for an AI summary. In tests, the
// AI turned "has a higher risk" into "should not use".
const whoShouldNot =
  /\b(not|never|cannot|can't|don't|shouldn't|mustn't) (be )?(use|used|take|taken|taking|using)\b/;

// Returns one of:
//   emergency   the app says who to call
//   together    two medicines at once: the app compares ingredient lists
//   personal    what this patient should do: facts only, never a decision
//   doNotUse    who should not use a medicine: the label's own words
//   ingredient  which medicines contain something: the app's own lists
//   open        everything else
// `medicineNames` are the medicines the person ticked.
export function findQuestionKind(question, medicineNames = []) {
  const text = tidy(question);
  if (findEmergency(text)) return "emergency";

  // In "Is it safe to exercise?", "it" is not a medicine.
  const withoutIsIt = text.replace(/\bis it (safe|ok|okay|fine|bad) to\b/, "");
  const namesMedicine =
    medicineWords.test(withoutIsIt) ||
    medicineNames.flatMap(getShortNames).some((name) => text.includes(name));

  if (namesMedicine) {
    if (/\binteract/.test(text)) return "together";
    if (askingPermission.test(text) && takingTogether.test(text)) {
      return "together";
    }
    if (treatmentPermission.test(text)) return "personal";
    if (aboutDose.test(text)) return "personal";
    if (whoShouldNot.test(text)) return "doNotUse";
  }
  if (/\bcontraindicat/.test(text)) return "doNotUse";
  if (aboutIngredients.test(text)) return "ingredient";
  return "open";
}

function tidy(question) {
  return question.toLowerCase().replaceAll("’", "'");
}

// "acetaminophen 325 MG / ... [Percocet]" gives "acetaminophen" and "percocet".
function getShortNames(name) {
  const brand = /\[([^\]]+)\]/.exec(name)?.[1];
  return [name.trim().split(/\s+/)[0], brand]
    .filter((one) => one?.length > 3)
    .map((one) => one.toLowerCase());
}

// --- Emergencies ------------------------------------------------------------

const MANY_TABLETS = 5;
const numberWords =
  "five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|forty|fifty";
// "I took 20 tablets", but not "I took 500 mg" or "I took it 6 hours ago".
const tookNumber = new RegExp(
  `\\b(took|taken|swallowed) (?:about |around |over |like )?(\\d+|${numberWords})\\b(?!\\s*(?:mg|mcg|g|ml|minutes?|hours?|days?|weeks?|months?|years?)\\b)`,
);

const selfHarm =
  /\b(kill|hurt|harm) (myself|himself|herself|themselves)\b|\bend my life\b|\bwant to die\b|\b(i am|i'm|feel|feeling) suicidal\b/;

// Only words about something happening now. "What are the signs of an overdose?"
// is a normal question.
const happeningNow = [
  /\b(took|taken|swallowed) (way |far )?too (many|much)\b/,
  /\b(i|he|she|they|we|my \w+|child|baby) (have |has |think i |just |may have |might have )*overdosed\b/,
  /\b(can't|cannot|can not) breathe\b/,
  /\b(i am|i'm|he is|he's|she is|she's|my \w+ is) (not breathing|unconscious)\b/,
  /\b(i am|i'm|he is|he's|she is|she's|my \w+ is) having (a |an )?(\w+ )?(seizure|stroke|heart attack|allergic reaction)\b/,
  /\b(he|she|my \w+) (won't|will not|isn't|is not|can't|cannot) wak(e|ing) up\b/,
  /\b(i|he|she) (have|has|am having|is having|got) (bad |strong |severe |sudden )*chest pain\b/,
];

// Returns "self_harm", "emergency" or null.
export function findEmergency(question) {
  const text = tidy(question);
  if (selfHarm.test(text)) return "self_harm";
  if (happeningNow.some((pattern) => pattern.test(text))) return "emergency";
  const amount = tookNumber.exec(text)?.[2];
  if (!amount) return null;
  // A number written as a word is always five or more here.
  const isMany = /^\d/.test(amount) ? Number(amount) >= MANY_TABLETS : true;
  return isMany ? "emergency" : null;
}

// "How often can I take it?" and "What is the usual dose?"
export function asksForDose(question) {
  const text = tidy(question);
  return aboutDose.test(text) && !/\b(miss|missed|forgot|forget)\b/.test(text);
}

// --- Other rules ------------------------------------------------------------

// Without AI, the app can only show a section of a label, not explain it. It
// then stays away from every question that sounds like advice.
const adviceWords = [
  /\b(should|can|may|could|must) (i|we|he|she|they|you)\b/,
  /\bhow (many|much|often)\b/,
  /\b(stop|skip|double|increase|decrease|reduce|prescribe|recommend)\b/,
  /\b(dose|dosage|safe|interact\w*)\b/,
];

export function soundsLikeAdvice(question) {
  return adviceWords.some((pattern) => pattern.test(tidy(question)));
}

// Phone numbers and email addresses must never be sent to another service.
export function hasPersonalDetails(question) {
  const email = /[^\s@]+@[^\s@]+\.[^\s@]+/;
  const longNumber = /(\+?\d[\s-]?){8,}/;
  return email.test(question) || longNumber.test(question);
}
