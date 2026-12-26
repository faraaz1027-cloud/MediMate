// B4 Ask: finds the parts of saved labels that match a question.
// Owner: Faraaz. Nothing in this file uses AI.
import { separateWarningKeys } from "../label-info/openfda.js";
import { LABEL_TEXT_MAX_LENGTH, soundsLikeAdvice } from "./rules.js";

const PIECE_LENGTH = 700;

// Words that point to one section of the label. The first match wins.
const topics = [
  {
    key: "warnings",
    words:
      /\b(warn\w*|caution\w*|danger\w*|risks?|side effects?|overdose|avoid|precautions?|liver|allerg\w*|pregnan\w*|alcohol)\b/,
  },
  {
    key: "storage_and_handling",
    words: /\b(stor\w*|keep|kept|temperature|refrigerat\w*|fridge)\b/,
  },
  {
    key: "purpose",
    words: /\b(purpose|used for|use for|what is it for|indications?|treats?)\b/,
  },
  {
    key: "active_ingredient",
    words: /\b(ingredients?|contains?|made of|what is in)\b/,
  },
];

// Labels do not all use the same section names.
const relatedSections = {
  warnings: [
    "boxed_warning",
    "warnings",
    "warnings_and_cautions",
    ...separateWarningKeys,
  ],
  storage_and_handling: ["storage_and_handling"],
  purpose: ["purpose", "indications_and_usage"],
  active_ingredient: ["active_ingredient", "dosage_forms_and_strengths"],
};

// Labels use medical words. These are the everyday words people type.
const labelWords = {
  breathing: ["respiratory", "breath"],
  drowsy: ["drowsiness", "sedation", "somnolence"],
  heart: ["cardiac", "cardiovascular"],
  kidney: ["renal"],
  kidneys: ["renal", "kidney"],
  liver: ["hepatic", "hepatotoxicity"],
  pregnant: ["pregnancy"],
  sleepy: ["drowsiness", "sedation", "somnolence"],
  stomach: ["gastrointestinal"],
};

// Common words that say nothing about the subject of a question.
const smallWords = new Set([
  ..."the and are was its this that these those what which how does did".split(
    " ",
  ),
  ..."say says label labels medicine medicines medication for with about".split(
    " ",
  ),
  ..."should any there can have has from mention mentions who when where why".split(
    " ",
  ),
  ..."tell give you they them will would one all each problem problems".split(
    " ",
  ),
]);

export function findTopic(question) {
  const text = question.toLowerCase();
  return topics.find((topic) => topic.words.test(text))?.key || null;
}

// The answer without AI, for one medicine: exact text from one section.
export function findExactText(question, passages) {
  if (soundsLikeAdvice(question)) {
    return notAnswered("personal_advice");
  }
  const topic = findTopic(question);
  if (!topic) return notAnswered("unsupported_question");

  const findIn = (keys) =>
    passages.filter(
      (passage) =>
        keys.includes(passage.key) &&
        typeof passage.text === "string" &&
        passage.text.trim(),
    );
  const matches = findIn([topic]);
  if (matches.length === 0) {
    // Each of these parts is about something else, so they do not disagree.
    const separate = topic === "warnings" ? findIn(separateWarningKeys) : [];
    if (separate.length === 0) return notAnswered("passage_missing");
    return {
      outcome: "answered",
      reason: "exact_source_excerpt",
      passages: separate,
    };
  }

  // Different texts may disagree. Show them all and let a person judge.
  const differentTexts = new Set(matches.map((passage) => passage.text));
  if (differentTexts.size > 1) {
    return {
      outcome: "insufficient_evidence",
      reason: "multiple_passages_require_review",
      passages: matches,
    };
  }
  return {
    outcome: "answered",
    reason: "exact_source_excerpt",
    passages: matches,
  };
}

function notAnswered(reason) {
  return { outcome: "insufficient_evidence", reason, passages: [] };
}

// Picks the short pieces of label text that fit the question best.
// `labels` is a list of { medicineName, source, passages }.
export function pickLabelText(question, labels) {
  const words = question
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2 && !smallWords.has(word));
  const wantedSections = relatedSections[findTopic(question)] || [];

  const pieces = [];
  for (const { medicineName, source, passages } of labels) {
    for (const { key, index, text: fullText } of passages) {
      for (const text of splitText(fullText)) {
        const score = scorePiece(text, key, words, wantedSections);
        if (score > 0) {
          pieces.push({ medicineName, source, key, index, text, score });
        }
      }
    }
  }
  pieces.sort((first, second) => second.score - first.score);

  // Start with the best piece of every label. Otherwise one very long label
  // could push out the others.
  const bestOfEach = labels
    .map((label) => pieces.find((piece) => piece.source === label.source))
    .filter(Boolean);
  const others = pieces.filter((piece) => !bestOfEach.includes(piece));

  // Take the best pieces until the limit is reached.
  const picked = [];
  let length = 0;
  for (const piece of [...bestOfEach, ...others]) {
    if (length + piece.text.length > LABEL_TEXT_MAX_LENGTH) continue;
    picked.push(piece);
    length += piece.text.length;
  }
  return picked;
}

// Picks the label's own words about who should not use a medicine.
// Prescription labels have a section for it. Other labels say "Do not use"
// inside their warnings.
export function pickDoNotUseText(labels) {
  const picked = [];
  for (const { medicineName, source, passages } of labels) {
    const pieces = passages.flatMap(({ key, index, text: fullText }) =>
      splitText(fullText).map((text) => ({
        medicineName,
        source,
        key,
        index,
        text,
      })),
    );
    const section = pieces.filter((piece) =>
      ["contraindications", "do_not_use"].includes(piece.key),
    );
    const sentences = pieces.filter(
      (piece) =>
        relatedSections.warnings.includes(piece.key) &&
        /do not use/i.test(piece.text),
    );
    picked.push(...(section.length > 0 ? section : sentences.slice(0, 2)));
  }
  return picked;
}

// One point for each question word found, and two for the right section.
function scorePiece(text, sectionKey, words, wantedSections) {
  // Look at the start of words, so "store" also finds "stored".
  const textWords = text.toLowerCase().split(/[^a-z0-9]+/);
  const isFound = (word) => {
    const sameMeaning = [word, ...(labelWords[word] || [])];
    return textWords.some((one) =>
      sameMeaning.some((wanted) => one.startsWith(wanted)),
    );
  };
  const foundWords = words.filter(isFound).length;
  return foundWords + (wantedSections.includes(sectionKey) ? 2 : 0);
}

// Cuts long text into pieces that end where a sentence ends.
export function splitText(text) {
  const pieces = [];
  let rest = text.trim();
  while (rest.length > PIECE_LENGTH) {
    const sentenceEnd = rest.lastIndexOf(". ", PIECE_LENGTH - 1);
    const wordEnd = rest.lastIndexOf(" ", PIECE_LENGTH);
    let cut = PIECE_LENGTH;
    if (sentenceEnd > PIECE_LENGTH / 3) cut = sentenceEnd + 1;
    else if (wordEnd > 0) cut = wordEnd;
    pieces.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) pieces.push(rest);
  return pieces;
}
