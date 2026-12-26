// B2: plain names for the sections of an FDA label, in the order they are shown.

export const labelSections = [
  { title: "Serious warnings", keys: ["boxed_warning"], isSerious: true },
  { title: "What it is for", keys: ["purpose", "indications_and_usage"] },
  { title: "Do not use if", keys: ["contraindications", "do_not_use"] },
  { title: "Warnings", keys: ["warnings", "warnings_and_cautions"] },
  {
    title: "Ask a doctor first",
    keys: ["ask_doctor", "ask_doctor_or_pharmacist"],
  },
  { title: "While using it", keys: ["when_using"] },
  { title: "When to stop", keys: ["stop_use"] },
  {
    title: "Pregnancy and breastfeeding",
    keys: ["pregnancy_or_breast_feeding"],
  },
  { title: "Children", keys: ["keep_out_of_reach_of_children"] },
  { title: "Active ingredients", keys: ["active_ingredient"] },
  { title: "Forms and strengths", keys: ["dosage_forms_and_strengths"] },
  { title: "Storage", keys: ["storage_and_handling"] },
];

// "boxed_warning" becomes "Serious warnings".
export function getSectionTitle(key) {
  const section = labelSections.find((one) => one.keys.includes(key));
  return section?.title || key.replaceAll("_", " ");
}

// Many texts start with their own title, such as "Purpose Pain reliever".
const ownTitles = {
  purpose: /^purposes?\b/i,
  indications_and_usage:
    /^(uses\b|use\(s\)|use(?= •)|indications (and|&) usage\b)/i,
  contraindications: /^contraindications\b/i,
  warnings: /^warnings\b/i,
  warnings_and_cautions: /^warnings and precautions\b/i,
  active_ingredient: /^active ingredients?(\(s\))?/i,
  dosage_forms_and_strengths: /^dosage forms (and|&) strengths\b/i,
};

// Leaves that title out, because the page shows a title already. The other words
// stay exactly the same. Serious warnings are never shortened.
export function hideOwnTitle(key, text) {
  const ownTitle = ownTitles[key];
  if (!ownTitle) return text;
  // The title can have a number before it and "SECTION" after it.
  const withoutNumber = text.replace(/^\d+ /, "");
  if (!ownTitle.test(withoutNumber)) return text;
  const rest = withoutNumber
    .replace(ownTitle, "")
    .replace(/^ SECTION\b/, "")
    .replace(/^[\s:]+/, "");
  // "Purpose of this medicine…" is a sentence, not a title.
  const isSentence = /^(of|for|in|to|with|and|is|are|include)\b/.test(rest);
  return rest && !isSentence ? rest : text;
}

// Returns only the sections this label has, each with its texts.
export function groupBySection(passages) {
  const sections = labelSections
    .map((section) => ({
      ...section,
      texts: passages
        .filter((passage) => section.keys.includes(passage.key))
        .map((passage) => hideOwnTitle(passage.key, passage.text)),
    }))
    .filter((section) => section.texts.length > 0);

  // "Other warnings" is clearer when there are serious warnings as well.
  const hasSerious = sections.some((section) => section.isSerious);
  return sections.map((section) =>
    hasSerious && section.title === "Warnings"
      ? { ...section, title: "Other warnings" }
      : section,
  );
}

const START_LENGTH = 600;

// The start of a long text, cut where a sentence ends. Nothing is reworded.
export function getStart(text, length = START_LENGTH) {
  // Do not hide just a few words behind a button.
  if (text.length <= length * 1.3) return text;
  const sentenceEnd = text.lastIndexOf(". ", length);
  if (sentenceEnd > length / 3) return text.slice(0, sentenceEnd + 1);
  return text.slice(0, text.lastIndexOf(" ", length)) + " …";
}

const routeNames = {
  ORAL: "By mouth",
  TOPICAL: "On the skin",
  RECTAL: "In the rectum",
  OPHTHALMIC: "In the eye",
  NASAL: "In the nose",
  "RESPIRATORY (INHALATION)": "Breathed in",
};

// "PERCOCET" becomes "Percocet". Mixed names stay as they are.
function tidyCapitals(text) {
  if (text !== text.toUpperCase()) return text;
  return text.charAt(0) + text.slice(1).toLowerCase();
}

// Gathers the facts about a label that people need to recognise it.
export function describeLabel(label) {
  const { metadata } = label;
  const genericName = tidyCapitals(metadata.generic_name[0] || "");
  return {
    name: tidyCapitals(metadata.brand_name[0] || "") || genericName,
    genericName,
    maker: metadata.manufacturer_name.join(", ") || "Maker not listed",
    route:
      metadata.route
        .map((route) => routeNames[route] || tidyCapitals(route))
        .join(", ") || "Not listed",
    packageCodes: metadata.product_ndc.join(", ") || "Not listed",
  };
}
