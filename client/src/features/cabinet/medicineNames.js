// Makes RxNorm names easier to read. The full name is always kept and saved.
//
// "acetaminophen 325 MG / oxycodone hydrochloride 10 MG Oral Tablet [Percocet]"
// becomes the title "Percocet" and the details
// "Acetaminophen 325 mg and oxycodone hydrochloride 10 mg, oral tablet".

const formWords =
  /\b(?:(?:extended|delayed) release |(?:granules|powder|tablet|capsule) for )?(?:injection|injectable|oral|rectal|topical|chewable|sublingual|effervescent|disintegrating|nasal|ophthalmic|vaginal|transdermal|inhalation|metered)\b.*$/i;

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function writeSmallUnits(text) {
  return text.replace(/\b(MG|ML|MCG|HR|MEQ|UNT)\b/g, (unit) =>
    unit.toLowerCase(),
  );
}

// Names from RxNorm always have an amount, such as "500 MG".
const rxNormAmount = /\d\s?(MG|MCG|ML|MEQ|UNT|%)/;

export function readMedicineName(fullName) {
  // Show a name that a person typed exactly as they typed it.
  if (!rxNormAmount.test(fullName)) return { title: fullName, details: "" };

  const brand = /\[([^\]]+)\]\s*$/.exec(fullName)?.[1] || "";
  const withoutBrand = fullName.replace(/\s*\[[^\]]+\]\s*$/, "");
  const form = formWords.exec(withoutBrand)?.[0] || "";
  const contents = withoutBrand
    .slice(0, withoutBrand.length - form.length)
    .trim()
    .replaceAll(" / ", " and ");

  const readableContents = capitalize(writeSmallUnits(contents));
  const readableForm = form.toLowerCase();
  if (brand) {
    return {
      title: brand,
      details: [readableContents, readableForm].filter(Boolean).join(", "),
    };
  }
  return {
    title: readableContents || fullName,
    details: capitalize(readableForm),
  };
}

// The US lists use other names for these medicines.
const usNames = { paracetamol: "acetaminophen", salbutamol: "albuterol" };

// Returns a sentence when someone searched for one of them, or an empty text.
export function explainUsName(searchText) {
  const searched = searchText.toLowerCase();
  const found = Object.entries(usNames).find((names) =>
    names.some((name) => searched.includes(name)),
  );
  if (!found) return "";
  const [name, usName] = found;
  return `${capitalize(name)} is called ${usName} in the US. It is the same medicine.`;
}

// True when the strength is already part of the name that people see, so that
// nobody reads "Acetaminophen 500 mg, 500 mg".
export function isStrengthInName(name, strengthText) {
  if (!strengthText) return true;
  const title = readMedicineName(name).title.toLowerCase();
  return title.includes(strengthText.toLowerCase());
}

// "Napa, 500 mg" for a medicine in the cabinet, to choose from a list.
export function getCabinetName({ displayName, strengthText }) {
  const { title } = readMedicineName(displayName);
  const isShown = isStrengthInName(displayName, strengthText);
  return isShown ? title : `${title}, ${strengthText}`;
}

// "500 mg, tablet" below the name of a medicine in the cabinet.
export function describeCabinetItem({ displayName, strengthText, form }) {
  const strength = isStrengthInName(displayName, strengthText)
    ? ""
    : strengthText;
  const ownDetails = [strength, form].filter(Boolean).join(", ");
  return ownDetails || readMedicineName(displayName).details;
}

// "Percocet, Ibuprofen 200 mg" for a list of full names.
export function listMedicineTitles(fullNames) {
  return fullNames.map((name) => readMedicineName(name).title).join(", ");
}
