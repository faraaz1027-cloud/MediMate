// Turns printed-prescription OCR text into editable suggestions. Deliberately
// conservative: a medicine line has a name followed by a strength, or starts
// with a form such as "Tab." or "Inj."; unknown values stay blank, and every
// line still needs review.
// A strength may combine amounts: 500mg+125mg, 875/125 mg or 500 mg/5 ml.
const unitText = "(?:mcg|mg|ml|g|iu|%)";
const number = "\\d+(?:\\.\\d+)?";
const part = `${number}(?:\\s?[/+]\\s?${number})*\\s?${unitText}`;
const strength = `${part}(?:\\s?\\+\\s?${part}|\\s?/\\s?(?:${number}\\s?)?${unitText})*`;
// A name may carry its generic name in brackets ("Brand (Generic) - 5mg"), and
// OCR sometimes drops the opening bracket. Such brackets contain no digits.
const named =
  "[A-Za-z][A-Za-z0-9 +/'\\u2013\\u2014:-]*?(?:\\s*\\([^()\\d]*\\)|\\))?";
// Text such as "180 mg/dl" leaves an unmatched "/", so it is not a strength.
const medicine = new RegExp(
  `^(${named})(?:\\s*[-\\u2013\\u2014:]\\s*|\\s+|\\s*(?=\\())\\(?\\s*(${strength})(?![A-Za-z])\\s*\\)?(?!\\s?[/+]\\s?[A-Za-z0-9])(.*)$`,
  "i",
);
// Used only after a form abbreviation, when no strength can be read.
const nameOnly =
  /^([A-Z][A-Za-z0-9'+/-]*(?:\s+[A-Za-z0-9'+/-]+){0,3}?(?:\s*\([^()\d]*\))?)(?=\s*(?:$|\(|[|:]|[-–—]{1,3}(?:\s|$)))/;
// English that can be kept as an instruction; other trailing text (for example
// another script misread by English OCR) is left blank for the user to type.
const readable =
  /\b(?:take|apply|use|inhale|instil+|daily|days?|weeks?|weekly|months?|hours?|night|bedtime|morning|evening|meals?|food|before|after|continue|needed|sos|stat|once|twice|thrice|tablets?|capsules?|drops?|puffs?|tsf|tsp)\b|\d\s*\+\s*\d\s*\+\s*\d/i;
// Measurements written on a prescription are not medicines.
const measurement =
  /\b(?:sugar|glucose|cholesterol|ha?emoglobin|creatinine|pressure|weight|bmi|level|result)\b/i;
const listMarker = /^\s*(?:\d{1,2}\s*[.)]|[-*•])\s*/;
// OCR often reads the dot after "Tab" as a comma or colon.
const formPrefix =
  /^(?:tablet|capsule|syrup|tab|cap|syp|inj|ins)(?![A-Za-z])\s*[.,:]?\s*/i;
const abbreviation = /^(?:tab|cap|syp|inj|ins)(?![A-Za-z])/i;
const instructionStart =
  /^(?:(?:take|apply|use|inhale|instil+|one|two)\b|\d\s*\+\s*\d|\d+(?:\.\d+)?\s+(?:tablets?|tabs?|capsules?|caps?|ml|drops?|puffs?|tsf|tsp)\b)/i;
const dose =
  /(?:\b(?:take|apply|use|inhale|instil+)\s+|^)(\d+(?:\.\d+)?|one|two|three)\s+(tablets?|tabs?|capsules?|caps?|ml|drops?|puffs?|units?)\b/i;
const timing =
  /\b(?:(?:once|twice|thrice|(?:one|two|three|four|\d) times?)\s+(?:daily|a day|per day|weekly|a week)(?:\s+(?:at night|at bedtime|in the (?:morning|evening)))?|every\s+\d+\s+hours?|at (?:night|bedtime)|in the (?:morning|evening))\b|\b\d\s*\+\s*\d\s*\+\s*\d\b/i;
const duration = /\bfor\s+(\d+\s*(?:days?|weeks?|months?))\b/i;
const words = { one: "1", two: "2", three: "3" };

function unit(value) {
  const v = value.toLowerCase();
  if (v.startsWith("tab")) return "tablet";
  if (v.startsWith("cap")) return "capsule";
  if (v === "ml") return "mL";
  return v.replace(/s$/, "");
}

function readLine(row) {
  const unmarked = row.replace(/^[^A-Za-z0-9(]+/, "").replace(listMarker, "");
  const line = unmarked.replace(formPrefix, "");
  if (instructionStart.test(line)) return null;
  const full = line.match(medicine);
  if (full) {
    let [, name, amount, rest] = full;
    if (measurement.test(name)) return null;
    if (!name.includes("(")) name = name.replace(/\)/g, "");
    // "Brand 5 mg (Generic)" keeps the generic with the name.
    const generic = rest.match(/^\s*\([^()\d]*\)/);
    if (generic && !name.includes("(")) {
      name = `${name} ${generic[0].trim()}`;
      rest = rest.slice(generic[0].length);
    }
    return { name, amount, rest };
  }
  const short = abbreviation.test(unmarked) && line.match(nameOnly);
  if (
    !short ||
    measurement.test(short[1]) ||
    readable.test(short[1].replace(/\(.*/, "")) ||
    /\d\s?(?:mcg|mg|ml|g|iu)\b/i.test(short[1])
  )
    return null;
  return { name: short[1], amount: "", rest: line.slice(short[0].length) };
}

export function parsePrescriptionText(text) {
  const rows = String(text || "")
    .split(/\r?\n/)
    .map((row) => row.trim())
    .filter(Boolean)
    .map((row) => ({ row, match: readLine(row) }));
  const found = [];
  for (let i = 0; i < rows.length && found.length < 30; i++) {
    const { match } = rows[i];
    if (!match) continue;
    let instructions = match.rest.replace(/^[\s\-–—:,.|)]+/, "").trim();
    if (!readable.test(instructions)) instructions = "";
    const next = rows[i + 1];
    if (!instructions && next && !next.match && instructionStart.test(next.row))
      instructions = next.row;
    const amount = instructions.match(dose);
    found.push({
      lineNumber: found.length + 1,
      medicineText: match.name.replace(/[\s\-–—:]+$/, "").slice(0, 200),
      strengthText: match.amount.trim().slice(0, 200),
      instructionsText: instructions.slice(0, 2000),
      doseQuantity: amount
        ? words[amount[1].toLowerCase()] || amount[1]
        : "",
      doseUnit: amount ? unit(amount[2]) : "",
      frequencyText: instructions.match(timing)?.[0].slice(0, 200) || "",
      durationText: instructions.match(duration)?.[1].slice(0, 200) || "",
      clarificationRequired: true,
    });
  }
  return found;
}

// A line number identifies one medicine across versions, so a number freed by a
// removed medicine is never handed to a different one.
export function nextLineNumber(...groups) {
  return Math.max(0, ...groups.flat().map((line) => line.lineNumber)) + 1;
}

export function numberAgainst(parsed, previous) {
  const key = (line) => line.medicineText.trim().toLowerCase();
  const unused = [...previous];
  let next = nextLineNumber(previous);
  return parsed
    .map((line) => {
      const index = unused.findIndex((old) => key(old) === key(line));
      return {
        ...line,
        lineNumber:
          index < 0 ? next++ : unused.splice(index, 1)[0].lineNumber,
      };
    })
    .sort((a, b) => a.lineNumber - b.lineNumber);
}
