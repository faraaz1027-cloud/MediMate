// B4 Ask: answers that come straight from the ingredient lists.
// Owner: Faraaz. The app works these out itself, so no AI can get them wrong.
import { findSharedIngredients } from "../ingredient-check/rules.js";

// Names that mean the same ingredient outside the United States.
const otherNames = { paracetamol: "acetaminophen", salbutamol: "albuterol" };

const ASK_A_PROFESSIONAL =
  "Ask a doctor or pharmacist before taking them together.";
const NOTHING_SHARED =
  "No shared ingredient was found in the confirmed lists. This does not mean they are safe together.";

// "A", "A and B", or "A, B and C".
function joinNames(names) {
  if (names.length < 2) return names.join("");
  return names.slice(0, -1).join(", ") + " and " + names.at(-1);
}

// The brand in "acetaminophen 325 MG / ... [Percocet]", or an empty text.
function getBrand(medicine) {
  return /\[([^\]]+)\]/.exec(medicine.name)?.[1] || "";
}

// RxNorm names are long. The brand name is enough when there is one.
function getShortName(medicine) {
  const name = getBrand(medicine) || medicine.name;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function isMentioned(question, name) {
  let text = question.toLowerCase();
  for (const [otherName, usualName] of Object.entries(otherNames)) {
    text = text.replaceAll(otherName, usualName);
  }
  return text.includes(name.toLowerCase());
}

// A medicine is mentioned by its brand name or by the first word of its name.
function isMedicineMentioned(question, medicine) {
  const brand = getBrand(medicine);
  if (brand && isMentioned(question, brand)) return true;
  const firstWord = medicine.name.split(/\s+/)[0];
  return firstWord.length > 3 && isMentioned(question, firstWord);
}

function describeUnknown(medicines) {
  const names = medicines
    .filter((medicine) => !medicine.ingredients)
    .map(getShortName);
  if (names.length === 0) return "";
  const verb = names.length === 1 ? "has" : "have";
  return `${joinNames(names)} ${verb} no confirmed ingredient list, so this is not complete.`;
}

// "Which of my medicines contain acetaminophen?"
// Returns null when the question does not name an ingredient in the lists.
export function answerAboutIngredient(question, medicines) {
  const known = medicines.filter((medicine) => medicine.ingredients);
  const asked = known
    .flatMap((medicine) => medicine.ingredients)
    .find((ingredient) => isMentioned(question, ingredient.displayName));
  if (!asked) return null;

  const matches = known.filter((medicine) =>
    medicine.ingredients.some((one) => one.externalId === asked.externalId),
  );
  const names = joinNames(matches.map(getShortName));
  const verb = matches.length === 1 ? "contains" : "contain";
  return {
    answerText: `${names} ${verb} ${asked.displayName}.`,
    warning: describeUnknown(medicines),
    medicines: matches,
  };
}

const foodOrDrink =
  /\b(alcohol|beer|wine|drink|coffee|tea|milk|juice|grapefruit|water|food|meals?|eat)\b/i;

// "Can I take Percocet with ibuprofen?" gets facts, never yes or no.
// Returns null when fewer than two medicines are involved, for example in
// "Can I take Percocet with alcohol?". The ingredient lists cannot help then.
export function answerAboutTogether(question, medicines) {
  const mentioned = medicines.filter((medicine) =>
    isMedicineMentioned(question, medicine),
  );
  if (medicines.length < 2 || mentioned.length === 1) return null;
  if (mentioned.length === 0 && foodOrDrink.test(question)) return null;
  // Without any name in the question, look at all chosen medicines.
  const compared = mentioned.length >= 2 ? mentioned : medicines;
  // Comparing needs at least two confirmed lists.
  if (compared.filter((medicine) => medicine.ingredients).length < 2) {
    return null;
  }
  const shared = findSharedIngredients(
    compared.map((medicine) => ({
      cabinetItemId: medicine.id,
      ingredients: medicine.ingredients || [],
    })),
  );

  const facts = shared.map((ingredient) => {
    const names = compared
      .filter((medicine) => ingredient.cabinetItemIds.includes(medicine.id))
      .map(getShortName);
    return `${joinNames(names)} contain the same ingredient: ${ingredient.displayName}.`;
  });
  if (facts.length === 0) facts.push(NOTHING_SHARED);

  return {
    answerText: [...facts, ASK_A_PROFESSIONAL].join(" "),
    warning: describeUnknown(compared),
    medicines: compared,
  };
}
