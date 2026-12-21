// B4 Ask: the checks on every AI reply. Owner: Faraaz.
// The label part and the general part are checked on their own. A part that
// fails is never shown, but the other part still can be.
import { listMedicines } from "./ai-request.js";
import { commonMedicines } from "./rules.js";

const TEXT_MAX_LENGTH = 1200;

// Returns:
//   isUrgent, isPersonal   what the AI noticed about the question
//   labelText              the label part, or ""
//   quotes                 real quotes, also when only the AI's words failed
//   generalText            the general part, or ""
//   problems               one sentence for each check that failed
export function checkReply(reply, { question, medicines, labelPieces }) {
  const result = {
    isUrgent: reply?.isUrgent === true,
    isPersonal: reply?.isPersonal === true,
    labelText: "",
    quotes: [],
    generalText: "",
    problems: [],
  };
  // Amounts in these texts may be repeated. Other amounts may not.
  const givenText = [
    question,
    listMedicines(medicines),
    ...labelPieces.map((piece) => piece.text),
  ].join("\n");

  const labelText = readText(reply?.labelAnswer);
  if (labelText) {
    const quotes = findQuotes(reply.quotes, labelPieces);
    const problem =
      findSourceProblem(quotes, reply.medicines, medicines) ||
      findWordingProblem(labelText, givenText, quotes);
    if (problem) result.problems.push("labelAnswer: " + problem);
    else result.labelText = labelText;
    result.quotes = quotes || [];
  }

  const generalText = readText(reply?.generalAnswer);
  if (generalText) {
    const problem =
      findWordingProblem(generalText, givenText) ||
      findGeneralProblem(generalText);
    if (problem) result.problems.push("generalAnswer: " + problem);
    else result.generalText = generalText;
  }

  if (!labelText && !generalText) {
    result.problems.push("Both texts were empty. Fill at least one.");
  }
  return result;
}

function readText(value) {
  return typeof value === "string" ? tidySpaces(value) : "";
}

// --- Quotes and sources ------------------------------------------------------

// Returns the quotes as they are on the label, or null when one is not real.
function findQuotes(quotes, labelPieces) {
  if (!Array.isArray(quotes)) return null;
  const found = [];
  for (const { textNumber, quote } of quotes) {
    const quoteText = typeof quote === "string" ? makeComparable(quote) : "";
    // The AI sometimes leaves out a sentence in the middle. Then every sentence
    // must be real, and each one is shown as its own quote.
    const isWhole = findQuotedPiece(quoteText, textNumber, labelPieces);
    const parts = isWhole ? [quoteText] : quoteText.split(/(?<=\.) /);
    for (const part of parts) {
      const piece = findQuotedPiece(part, textNumber, labelPieces);
      if (!piece) return null;
      found.push({ ...piece, text: readFromLabel(part, piece) });
    }
  }
  return found;
}

// Finds the text that really holds a quote. The AI sometimes gives the wrong
// number for a real quote, so the other texts are searched as well.
function findQuotedPiece(quoteText, textNumber, labelPieces) {
  if (!quoteText) return undefined;
  const hasQuote = (piece) => makeComparable(piece.text).includes(quoteText);
  const namedPiece = labelPieces[textNumber - 1];
  if (namedPiece && hasQuote(namedPiece)) return namedPiece;
  return labelPieces.find(hasQuote);
}

// Returns the label's own characters, not the ones the AI typed.
function readFromLabel(quoteText, piece) {
  const start = makeComparable(piece.text).indexOf(quoteText);
  return tidySpaces(piece.text).slice(start, start + quoteText.length);
}

function findSourceProblem(quotes, medicineNumbers, medicines) {
  if (!quotes) {
    return "A quote was not in the label text, word for word. Copy one unbroken part.";
  }
  if (!Array.isArray(medicineNumbers)) return "medicines must be a list.";
  if (!medicineNumbers.every((number) => medicines[number - 1])) {
    return "medicines had a number that is not in the medicine list.";
  }
  // Every label answer points to something a person can check.
  if (quotes.length === 0 && medicineNumbers.length === 0) {
    return "It had no quote and no medicine. Add them, or use generalAnswer.";
  }
  return null;
}

// General knowledge has no source, so it has two more rules.
function findGeneralProblem(text) {
  const claimsLabel =
    /\b(labels?|leaflets?)\b[^.]{0,30}\b(says?|warns?|states?|specif(?:y|ies)|lists?|mentions?|advises?|recommends?)\b/i;
  if (claimsLabel.test(text)) {
    return "It said what a label says. That belongs in labelAnswer, with a quote.";
  }
  // A label may say "can be taken with food". Memory is not enough for that.
  const hiddenPermission =
    /\b(can|may|should|must) (\w+ )?be (taken|combined|mixed|stopped|skipped)\b/i;
  if (hiddenPermission.test(text)) {
    return "It gave permission for a medicine. Describe the facts instead.";
  }
  return null;
}

// --- Wording ------------------------------------------------------------------

// `quotes` are the label's own words. Repeating an order from them is fine:
// "take with food or milk".
function findWordingProblem(text, givenText, quotes = []) {
  if (text.length > TEXT_MAX_LENGTH) return "It was too long.";
  // "Ask a doctor whether you can take it" is always fine.
  const comparable = makeComparable(text).replace(askProfessional, "");
  const ownWords = removeQuotedWords(comparable, quotes);
  if (
    splitSentences(comparable).some(givesPermission) ||
    splitSentences(ownWords).some(givesOrder)
  ) {
    return "It gave permission or an order about a medicine. Describe the facts instead.";
  }
  if (splitSentences(comparable).some(saysSafe)) {
    return "It called something safe. Describe the known risks instead.";
  }
  const given = new Set(findAmounts(givenText));
  if (findAmounts(text).some((amount) => !given.has(amount))) {
    return "It gave an amount or a time that is not in the label text. Leave it out.";
  }
  return null;
}

// "You should ask your doctor before using it", up to the next comma or "but".
const askProfessional =
  /\b(you (should|must|can|need to|may want to) )?(ask|tell|see|contact|check with|talk to|talk with|speak to|speak with|consult) (a|an|your|the) (doctor|pharmacist|prescriber|nurse|health professional)((?!\bbut\b)[^.,;!?])*/gi;

// These words are about medicines by themselves: "Take two", "You can skip one".
const clearActions =
  "take|skip|double|crush|swallow|(?:stop|start|keep|continue) (?:taking|using)";
// These are only about medicines when a medicine follows: "Stop the tablets",
// but not "Use a pill box" or "Reduce stress".
const medicineAfter = `(?:\\w+ ){0,2}(?:medicines?|medications?|tablets?|pills?(?! (?:box|organi[sz]er|case))|capsules?|doses?|it|them|${commonMedicines})\\b`;
const actions = `(?:(?:${clearActions})\\b|(?:use|stop|start|change|increase|reduce|lower|continue|split) ${medicineAfter})`;

// "You can take it", "You should usually skip it".
const permission = new RegExp(
  `\\byou (?:can|may|could|should|must|need to|have to|don't need to|do not need to) (?:(?:not|also|still|just|only|always|usually|normally|generally|probably|safely|then) )*${actions}`,
  "i",
);
// "Take two tablets", "Yes, stop taking it": an order at the start of a part.
const order = new RegExp(
  `(?:^|[,;:] )(?:(?:then|just|simply|please|yes|usually) )*${actions}`,
  "i",
);
const allowing = /\b(fine|ok|okay|all right) (to|for|with)\b/i;
// The rule for a missed dose differs for each medicine.
const missedDoseRule = /\bas soon as\b.{0,20}\bremember/i;
// "Take a walk" has nothing to do with medicines.
const harmlessTake =
  /\b(take|taking) (a |an |some |short |deep |slow )*(walks?|breaks?|naps?|notes?|care|time|breaths?|rest|shower|bath|photo|picture)\b/gi;

function givesPermission(sentence) {
  const words = sentence.replace(harmlessTake, "");
  return [permission, allowing, missedDoseRule].some((rule) =>
    rule.test(words),
  );
}

function givesOrder(sentence) {
  return order.test(sentence.replace(harmlessTake, ""));
}

// "It is safe" is refused. "This does not mean it is safe" and "a safe place"
// are not.
const safeClaim =
  /\b(is|are|be|considered|generally|usually|completely|perfectly) (\w+ )?safe\b|\bsafe (to|for|with|in|during|when|if)\b/i;
const notSafe = /\b(not|never|whether|no)\b|n't\b/i;

function saysSafe(sentence) {
  return safeClaim.test(sentence) && !notSafe.test(sentence);
}

const numberWords = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  eight: 8,
  ten: 10,
  twelve: 12,
};
const units = "mg|mcg|ml|tablet|pill|capsule";

// Finds amounts and times, such as "400 mg", "every 6 hours" or "twice a day".
// Each one is written the same way, so that two texts can be compared.
function findAmounts(text) {
  const tidied = makeComparable(text)
    .toLowerCase()
    .replace(/(\d),(?=\d{3})/g, "$1")
    .replace(/\bonce\b/g, "1 times")
    .replace(/\btwice\b/g, "2 times")
    .replace(/\b[a-z]+\b/g, (word) => numberWords[word] ?? word);
  const range = "(\\d+(?:\\.\\d+)?)(?: ?(?:-|to|or) ?(\\d+(?:\\.\\d+)?))?";

  const amounts = [];
  const add = (pattern, name) => {
    for (const [, first, second, unit] of tidied.matchAll(pattern)) {
      for (const number of [first, second].filter(Boolean)) {
        amounts.push(`${Number(number)} ${name || unit}`);
      }
    }
  };
  add(new RegExp(`${range}[ -]?(${units})s?\\b`, "g"));
  add(new RegExp(`\\bevery ${range} ?(hour|day)s?\\b`, "g"), "apart");
  add(
    new RegExp(`${range} times (?:a |per |each )?(day|daily)\\b`, "g"),
    "a day",
  );
  return amounts;
}

// --- Small helpers -------------------------------------------------------------

function tidySpaces(text) {
  return text.replace(/\s+/g, " ").trim();
}

// The AI may type another kind of space, hyphen or quotation mark than the
// label has. Every letter, number and word must still match.
function makeComparable(text) {
  return tidySpaces(text)
    .replace(/[‐-―]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"');
}

function splitSentences(text) {
  return text.split(/(?<=[.!?]) /);
}

const SAME_WORDS = 4;

// Leaves out every run of four or more words that a quote has as well.
function removeQuotedWords(text, quotes) {
  const quoted = quotes.map((quote) =>
    makeComparable(quote.text).toLowerCase(),
  );
  const words = text.split(" ");
  const isQuoted = words.map(() => false);
  for (let start = 0; start + SAME_WORDS <= words.length; start++) {
    const run = words
      .slice(start, start + SAME_WORDS)
      .join(" ")
      .toLowerCase();
    if (quoted.some((quote) => quote.includes(run))) {
      isQuoted.fill(true, start, start + SAME_WORDS);
    }
  }
  return words.filter((_word, index) => !isQuoted[index]).join(" ");
}
