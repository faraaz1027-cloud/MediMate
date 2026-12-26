// B1 and B4: asks openFDA for the official text of a US medicine label.
// Owner: Faraaz.
//
// Only the RxNorm number of a medicine, or the ID of a label, is sent. Nothing
// about the patient.
import { createHash } from "node:crypto";
import { createWebReader } from "../../core/web-reader.js";

const API = "https://api.fda.gov/drug/label.json?";
const LABELS_PER_PAGE = 5;
const START_MAX = 100;
const LABEL_TEXT_MAX_LENGTH = 200000;

// Labels without a prescription can have their warnings in these parts, and only
// the word "Warnings" in the part "warnings".
export const separateWarningKeys = [
  "do_not_use",
  "ask_doctor",
  "ask_doctor_or_pharmacist",
  "when_using",
  "stop_use",
  "pregnancy_or_breast_feeding",
  "keep_out_of_reach_of_children",
];

// The parts of a label that the app shows, in this order.
export const passageKeys = [
  "active_ingredient",
  "dosage_forms_and_strengths",
  "purpose",
  "indications_and_usage",
  "boxed_warning",
  "contraindications",
  "warnings",
  "warnings_and_cautions",
  ...separateWarningKeys,
  "storage_and_handling",
];

// What the label says about the product itself.
const PRODUCT_FIELDS = [
  "brand_name",
  "generic_name",
  "manufacturer_name",
  "route",
  "substance_name",
  "product_ndc",
  "product_type",
];

export class OpenFDAError extends Error {
  constructor() {
    super(
      "openFDA is unavailable. Retry later; saved evidence and notes are retained.",
    );
    this.status = 503;
    this.code = "OPENFDA_UNAVAILABLE";
  }
}

// The tests give their own fetch and clock, and shorter times.
export function createOpenFDA({
  fetchImpl = fetch,
  timeoutMs = 8000,
  spacingMs = 300,
  clock = () => Date.now(),
  dailyLimit = 500,
} = {}) {
  const read = createWebReader({
    fetchImpl,
    timeoutMs,
    spacingMs,
    clock,
    dailyLimit,
    waitingMax: 20,
    answersMax: 100,
    bytesMax: 4 * 1024 * 1024,
    pauseWhenBusyMs: 60000,
    createError: () => new OpenFDAError(),
    // openFDA answers 404 when there is no label. That is a normal answer.
    acceptsStatus: ({ ok, status }) => ok || status === 404,
    readAnswer: readLabels,
  });

  async function readPage(fields, mustBeFresh) {
    const url = API + new URLSearchParams(fields);
    const { value, retrievedAt } = await read(url, { mustBeFresh });
    return { ...value, retrievedAt };
  }

  // Finds the labels of a medicine, newest first. `start` is how many to skip.
  async function search(rxcui, start = 0, mustBeFresh = false) {
    checkRxcui(rxcui);
    if (!Number.isInteger(start) || start < 0 || start > START_MAX) {
      throw new OpenFDAError();
    }
    const { labels, total, retrievedAt } = await readPage(
      {
        search: `openfda.rxcui:"${rxcui}"`,
        limit: String(LABELS_PER_PAGE),
        skip: String(start),
        sort: "effective_time:desc",
      },
      mustBeFresh,
    );
    const next = start + LABELS_PER_PAGE;
    return {
      candidates: labels
        .map((label) => projectLabel(label, rxcui, retrievedAt))
        .filter(Boolean),
      retrievedAt,
      nextOffset: next < total && start < START_MAX ? next : null,
      truncated: total > START_MAX + LABELS_PER_PAGE,
    };
  }

  // Finds one label again, just before it is saved. Returns null when it is gone.
  async function resolve(labelId, rxcui) {
    checkRxcui(rxcui);
    if (!labelIdValid(labelId)) throw new OpenFDAError();
    const { labels, retrievedAt } = await readPage(
      { search: `id:"${labelId}"`, limit: "1" },
      true,
    );
    const label = labels.find((one) => one.id === labelId);
    return label ? projectLabel(label, rxcui, retrievedAt) : null;
  }

  return { search, resolve };
}

// --- Read the answers ----------------------------------------------------------

export const labelIdValid = (value) =>
  typeof value === "string" &&
  /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);

function checkRxcui(value) {
  const isRxcui = typeof value === "string" && /^\d{1,12}$/.test(value);
  if (!isRxcui) throw new OpenFDAError();
}

const isObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

function readLabels(body, status) {
  if (status === 404) {
    const isNothingFound =
      body.error?.code === "NOT_FOUND" &&
      body.error.message === "No matches found!";
    if (!isNothingFound) throw new OpenFDAError();
    return { labels: [], total: 0 };
  }
  const labels = body.results;
  const total = body.meta?.results?.total;
  const isGood =
    Array.isArray(labels) &&
    labels.length <= LABELS_PER_PAGE &&
    labels.every(isObject) &&
    Number.isSafeInteger(total) &&
    total >= 0;
  if (!isGood) throw new OpenFDAError();
  return { labels, total };
}

const isText = (value, pattern) =>
  typeof value === "string" && pattern.test(value);

const isShortTextList = (value) =>
  Array.isArray(value) &&
  value.length <= 200 &&
  value.every((text) => typeof text === "string" && text.length <= 1000);

// Takes only the parts that the app uses, after checking each of them. Returns
// null for a label that is incomplete, or that is about another medicine.
export function projectLabel(raw, rxcui, retrievedAt) {
  const product = raw?.openfda;
  const isLabel =
    labelIdValid(raw?.id) &&
    labelIdValid(raw.set_id) &&
    isText(raw.version, /^\d{1,8}$/) &&
    isText(raw.effective_time, /^\d{8}$/) &&
    isShortTextList(product?.rxcui) &&
    product.rxcui.includes(rxcui);
  if (!isLabel) return null;

  const isFieldGood = (name) =>
    product[name] === undefined || isShortTextList(product[name]);
  const hasName = product.brand_name?.length || product.generic_name?.length;
  if (!PRODUCT_FIELDS.every(isFieldGood) || !hasName) return null;

  const passages = readPassages(raw);
  if (!passages) return null;
  return {
    labelId: raw.id,
    setId: raw.set_id,
    version: raw.version,
    effectiveTime: raw.effective_time,
    rxcui,
    metadata: Object.fromEntries(
      PRODUCT_FIELDS.map((name) => [name, product[name] || []]),
    ),
    passages,
    retrievedAt,
    sourceUrl: `${API}search=${encodeURIComponent(`id:"${raw.id}"`)}`,
    // Shows later whether the FDA changed this label.
    contentHash: createHash("sha256").update(JSON.stringify(raw)).digest("hex"),
  };
}

const tidySpaces = (text) => text.replace(/\s+/g, " ").trim();

// Many labels have the same text twice: in "warnings" and in its own part.
function isRepeated(key, text, passages) {
  return (
    separateWarningKeys.includes(key) &&
    passages.some(
      (passage) =>
        passage.key === "warnings" &&
        tidySpaces(passage.text).includes(tidySpaces(text)),
    )
  );
}

// Only the title "Warnings", with no warning after it.
const isTitleOnly = (key, text) =>
  key === "warnings" && /^warnings?:?$/i.test(text.trim());

// The texts of a label, each with the part it comes from.
function readPassages(raw) {
  const passages = [];
  for (const key of passageKeys) {
    const { [key]: texts = [] } = raw;
    const isTextList =
      Array.isArray(texts) &&
      texts.length <= 100 &&
      texts.every((text) => typeof text === "string");
    if (!isTextList) return null;
    texts.forEach((text, index) => {
      const isUseful =
        text.trim() &&
        !isTitleOnly(key, text) &&
        !isRepeated(key, text, passages);
      if (isUseful) passages.push({ key, index, text });
    });
  }
  const length = passages.reduce((sum, { text }) => sum + text.length, 0);
  const isUsable = length > 0 && length <= LABEL_TEXT_MAX_LENGTH;
  return isUsable ? passages : null;
}
