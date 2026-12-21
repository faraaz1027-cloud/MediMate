// A1 Prescriptions: limits, allowed values, and reading what the form sends.
// Owner: Sadat.
import { isId } from "../../core/read-input.js";

export const TITLE_MAX_LENGTH = 200;
export const TEXT_MAX_LENGTH = 200; // name, strength, how often, how long
export const INSTRUCTIONS_MAX_LENGTH = 2000;
export const CORRECTIONS_MAX_LENGTH = 5000;
export const MEDICINES_MAX = 30;

export const LIST_STATUSES = ["active", "archived"];

// The units of one dose. The stock (A3) uses the same ones.
export const UNITS = [
  "tablet",
  "capsule",
  "mL",
  "mg",
  "g",
  "drop",
  "puff",
  "unit",
  "application",
];

// Up to 12 digits, with up to 6 after the point.
const AMOUNT_PATTERN = /^\d{1,12}(\.\d{1,6})?$/;

// Everything that can differ between two versions of a medicine.
export const LINE_FIELDS = [
  "cabinetItemId",
  "medicineText",
  "instructionsText",
  "strengthText",
  "doseQuantity",
  "doseUnit",
  "frequencyText",
  "durationText",
  "clarificationRequired",
];
const REQUIRED_LINE_FIELDS = [
  "lineNumber",
  "medicineText",
  "instructionsText",
  "clarificationRequired",
];
const OPTIONAL_TEXTS = ["strengthText", "frequencyText", "durationText"];

// The photo itself never leaves the browser. Only these facts about it arrive.
const IMAGE_TYPES = ["image/png", "image/jpeg"];
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const OCR_TEXT_MAX_LENGTH = 30000;

export function createPrescriptionReader(core, stopWithFieldError) {
  const { parseId, checkAllowedFields, readText } = core;

  const readTitle = (value) => readText(value, "title", TITLE_MAX_LENGTH);

  // Reads all medicines of a prescription. Each one is called a "line".
  function readLines(value) {
    const isList = Array.isArray(value) && value.length > 0;
    if (!isList || value.length > MEDICINES_MAX) {
      stopWithFieldError(
        "instructions",
        `Enter 1–${MEDICINES_MAX} instructions.`,
      );
    }
    const usedNumbers = new Set();
    return value.map((line, index) => {
      checkAllowedFields(
        line,
        ["lineNumber", ...LINE_FIELDS],
        REQUIRED_LINE_FIELDS,
      );
      const { lineNumber } = line;
      const isNumberFree = !usedNumbers.has(lineNumber);
      if (!Number.isInteger(lineNumber) || lineNumber < 1 || !isNumberFree) {
        stopWithFieldError(
          "instructions",
          "Line numbers must be positive and unique.",
        );
      }
      usedNumbers.add(lineNumber);
      return readLine(line, `instructions.${index}`);
    });
  }

  // `path` is where this line is in the form, such as "instructions.0".
  function readLine(line, path) {
    if (typeof line.clarificationRequired !== "boolean") {
      stopWithFieldError("clarificationRequired", "Review state is required.");
    }
    const read = {
      lineNumber: line.lineNumber,
      medicineText: readText(
        line.medicineText,
        `${path}.medicineText`,
        TEXT_MAX_LENGTH,
      ),
      instructionsText: readText(
        line.instructionsText,
        `${path}.instructionsText`,
        INSTRUCTIONS_MAX_LENGTH,
      ),
      clarificationRequired: line.clarificationRequired,
    };
    for (const name of OPTIONAL_TEXTS) {
      if (line[name] === undefined) continue;
      read[name] = readText(line[name], `${path}.${name}`, TEXT_MAX_LENGTH);
    }
    if (line.cabinetItemId !== undefined) {
      if (!isId(line.cabinetItemId)) {
        stopWithFieldError(
          `${path}.cabinetItemId`,
          "Choose a saved medicine or leave the reference empty.",
        );
      }
      read.cabinetItemId = parseId(line.cabinetItemId);
    }
    return { ...read, ...readAmount(line, `${path}.doseQuantity`) };
  }

  // A draft may have no amount yet. An amount always needs its unit.
  function readAmount({ doseQuantity, doseUnit }, path) {
    if (doseQuantity === undefined) {
      if (doseUnit !== undefined) {
        stopWithFieldError(path, "Quantity is required with unit.");
      }
      return {};
    }
    const isAmount =
      typeof doseQuantity === "string" &&
      AMOUNT_PATTERN.test(doseQuantity) &&
      Number(doseQuantity) > 0;
    if (!isAmount || !doseUnit) {
      stopWithFieldError(
        path,
        "Enter a positive decimal dose quantity and unit.",
      );
    }
    return { doseQuantity, doseUnit: readText(doseUnit, "doseUnit", 30) };
  }

  // Facts about the photo, and what the browser read in it.
  function readImageDetails(value) {
    if (value === undefined) return undefined;
    const names = [
      "fileName",
      "mimeType",
      "sizeBytes",
      "sha256",
      "ocrText",
      "ocrStatus",
    ];
    checkAllowedFields(value, [...names, "confidence"], names);
    const isImage =
      IMAGE_TYPES.includes(value.mimeType) &&
      Number.isInteger(value.sizeBytes) &&
      value.sizeBytes >= 1 &&
      value.sizeBytes <= IMAGE_MAX_BYTES &&
      typeof value.sha256 === "string" &&
      /^[a-f0-9]{64}$/.test(value.sha256) &&
      ["succeeded", "failed"].includes(value.ocrStatus);
    if (!isImage) {
      stopWithFieldError("source", "Invalid source image metadata.");
    }
    const { ocrText, confidence } = value;
    const isText =
      typeof ocrText === "string" && ocrText.length <= OCR_TEXT_MAX_LENGTH;
    const isPercentage =
      confidence === undefined ||
      (Number.isFinite(confidence) && confidence >= 0 && confidence <= 100);
    if (!isText || !isPercentage) {
      stopWithFieldError("source", "Invalid OCR suggestion metadata.");
    }
    return { ...value, fileName: readText(value.fileName, "fileName", 200) };
  }

  // A prescription can only be confirmed when every line is complete, because a
  // schedule is made from it.
  function checkComplete(lines) {
    if (lines.length === 0) {
      stopWithFieldError(
        "instructions",
        "At least one reviewed instruction is required.",
      );
    }
    lines.forEach((line, index) => {
      const path = `instructions.${index}`;
      if (line.clarificationRequired) {
        stopWithFieldError(
          `${path}.clarificationRequired`,
          "Resolve every clarification before confirmation.",
        );
      }
      if (!(Number(line.doseQuantity) > 0)) {
        stopWithFieldError(
          `${path}.doseQuantity`,
          "Every line requires a positive quantity.",
        );
      }
      if (!UNITS.includes(line.doseUnit)) {
        stopWithFieldError(`${path}.doseUnit`, "Select a supported dose unit.");
      }
      for (const name of ["frequencyText", "durationText"]) {
        if (line[name]?.trim()) continue;
        stopWithFieldError(
          `${path}.${name}`,
          "Reviewed timing and duration are required on every line.",
        );
      }
    });
  }

  // The person ticks every medicine. `ticked` has their line numbers.
  function checkAllTicked(lines, ticked) {
    const numbers = new Set(ticked);
    const missing = lines
      .map((line) => line.lineNumber)
      .filter((number) => !numbers.has(number));
    if (missing.length === 0 && numbers.size === lines.length) return;
    const details = missing.length
      ? ` (not ticked: line ${missing.join(", ")}).`
      : ".";
    stopWithFieldError(
      "reviewedLineNumbers",
      "Review and tick every medicine line before confirmation" + details,
    );
  }

  return {
    readTitle,
    readLines,
    readImageDetails,
    checkComplete,
    checkAllTicked,
  };
}
