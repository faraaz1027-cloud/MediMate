// A1: each medicine on a prescription is one "line". Small helpers for lines.
import { formatAmount } from "../../shared/units.js";
import { isStrengthInName } from "../cabinet/medicineNames.js";

// The server always needs these, even when they are empty.
const requiredFields = [
  "lineNumber",
  "medicineText",
  "instructionsText",
  "clarificationRequired",
];
// The server accepts these only when they are filled in.
const optionalFields = [
  "cabinetItemId",
  "strengthText",
  "doseQuantity",
  "doseUnit",
  "frequencyText",
  "durationText",
];

export function createLine(lineNumber = 1) {
  return {
    lineNumber,
    medicineText: "",
    cabinetItemId: "",
    instructionsText: "",
    strengthText: "",
    doseQuantity: "",
    doseUnit: "",
    frequencyText: "",
    durationText: "",
    // True means: a person still has to check this medicine. Lines that were
    // read from a photo start as true.
    clarificationRequired: false,
  };
}

// Fills the gaps of a saved or suggested line, so every input has a value.
export function completeLine(line) {
  return { ...createLine(line.lineNumber), ...line };
}

// Keeps only the fields that the server accepts.
export function toRequestLine(line) {
  const filled = optionalFields.filter((field) => line[field]);
  return Object.fromEntries(
    [...requiredFields, ...filled].map((field) => [field, line[field]]),
  );
}

// What must still be done before this medicine can be confirmed.
export function getOpenPoints(line) {
  const points = [];
  if (!(Number(line.doseQuantity) > 0) || !line.doseUnit) {
    points.push("the amount each time");
  }
  if (!line.frequencyText?.trim()) points.push("how often");
  if (!line.durationText?.trim()) points.push("for how long");
  if (line.clarificationRequired) points.push("your check");
  return points;
}

// "Paracetamol 500 mg"
export function getMedicineTitle(line) {
  const { medicineText, strengthText } = line;
  if (isStrengthInName(medicineText, strengthText)) return medicineText;
  return `${medicineText} ${strengthText}`;
}

// "1 tablet, twice daily, 5 days"
export function describeDose(line) {
  const amount =
    line.doseQuantity && line.doseUnit
      ? formatAmount(line.doseQuantity, line.doseUnit)
      : "";
  return [amount, line.frequencyText, line.durationText]
    .filter(Boolean)
    .join(", ");
}
