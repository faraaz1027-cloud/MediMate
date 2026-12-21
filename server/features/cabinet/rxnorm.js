// B1 and B4: asks RxNorm, the free medicine list of the US National Library of
// Medicine. Owner: Faraaz.
//
// Only the name or number of a medicine is sent. Nothing about the patient.
// RxNorm calls every medicine a "concept", and its number an "rxcui".
import { createWebReader } from "../../core/web-reader.js";

const API = "https://rxnav.nlm.nih.gov/REST/";
const NAME_MAX_LENGTH = 500;
const PARTS_MAX = 20;

// A product with its strength and form: SCD is without a brand, SBD is with one.
const PRODUCT_TYPES = ["SCD", "SBD"];

export class RxNormError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const createUnavailableError = () =>
  new RxNormError(
    503,
    "RXNORM_UNAVAILABLE",
    "RxNorm is unavailable. Retry or add a clearly labelled manual entry.",
  );

// The tests give their own fetch and clock, and shorter times.
export function createRxNorm({
  fetchImpl = fetch,
  timeoutMs = 8000,
  spacingMs = 110,
  clock = () => Date.now(),
} = {}) {
  const read = createWebReader({
    fetchImpl,
    timeoutMs,
    spacingMs,
    clock,
    waitingMax: 25,
    answersMax: 200,
    bytesMax: 2 * 1024 * 1024,
    createError: createUnavailableError,
  });

  // Finds products by name.
  async function search(searchText) {
    const { value, retrievedAt } = await read(
      `${API}drugs.json?name=${encodeURIComponent(searchText)}`,
      { checkBody: isSearchAnswer },
    );
    const products = new Map();
    for (const group of value.drugGroup.conceptGroup ?? []) {
      for (const concept of group.conceptProperties ?? []) {
        const product = readProduct(concept);
        if (product) products.set(product.externalId, product);
      }
    }
    return {
      candidates: sortByMatch([...products.values()], searchText),
      provider: "rxnorm",
      retrievedAt,
    };
  }

  // Finds one product by its number.
  async function resolve(externalId) {
    const path = `rxcui/${externalId}/properties.json`;
    const { value, retrievedAt } = await read(API + path);
    const product = readProduct(value.properties);
    if (product?.externalId !== externalId) {
      throw new RxNormError(
        422,
        "RXNORM_CANDIDATE_UNAVAILABLE",
        "Choose an active RxNorm clinical or branded drug, or add a manual entry.",
      );
    }
    return { ...product, provider: "rxnorm", retrievedAt };
  }

  // The ingredients with their numbers. B2 compares medicines with these.
  async function ingredients(externalId) {
    const { parts, ...source } = await readParts(externalId, ["IN"]);
    const found = new Map();
    for (const { rxcui, name } of parts) {
      if (!isRxcui(rxcui)) throw createUnavailableError();
      found.set(rxcui, { externalId: rxcui, displayName: name });
    }
    if (found.size > PARTS_MAX) throw createUnavailableError();
    return {
      externalId,
      ingredients: [...found.values()].sort((first, second) =>
        first.externalId.localeCompare(second.externalId),
      ),
      ...source,
      provider: "rxnorm_ingredients",
    };
  }

  // Names to show before someone chooses a product. IN is an ingredient, SCDC an
  // ingredient with its strength, and DF the form, such as "Oral Tablet".
  async function details(externalId) {
    const types = ["IN", "SCDC", "DF"];
    const { parts, ...source } = await readParts(externalId, types);
    const getNames = (type) => {
      const ofType = parts.filter((part) => part.tty === type);
      const names = new Set(ofType.map((part) => part.name));
      return [...names].sort((first, second) => first.localeCompare(second));
    };
    const found = {
      ingredients: getNames("IN"),
      strengths: getNames("SCDC"),
      forms: getNames("DF"),
    };
    if (Object.values(found).some((names) => names.length > PARTS_MAX)) {
      throw createUnavailableError();
    }
    return { ...found, ...source };
  }

  // Reads the parts that a product is made of. One part that is not understood
  // makes the whole answer useless: a missing ingredient could be dangerous.
  async function readParts(externalId, types) {
    if (!isRxcui(externalId)) throw createUnavailableError();
    const path = `rxcui/${externalId}/related.json?tty=${types.join("+")}`;
    const { value, retrievedAt } = await read(API + path);
    const { relatedGroup } = value;
    // RxNorm often leaves its own number empty here, but it is never another one.
    const isAboutThisProduct =
      relatedGroup && (relatedGroup.rxcui ?? externalId) === externalId;
    if (!isAboutThisProduct || !Array.isArray(relatedGroup.conceptGroup)) {
      throw createUnavailableError();
    }
    const parts = relatedGroup.conceptGroup.flatMap((group) => {
      const concepts = group?.conceptProperties ?? [];
      const isGood =
        types.includes(group?.tty) &&
        Array.isArray(concepts) &&
        concepts.every(
          (concept) => isActive(concept) && concept.tty === group.tty,
        );
      if (!isGood) throw createUnavailableError();
      return concepts;
    });
    return { parts, sourceUrl: API + path, retrievedAt };
  }

  return { search, resolve, ingredients, details };
}

// --- Read the answers ----------------------------------------------------------

const isRxcui = (value) =>
  typeof value === "string" && /^\d{1,12}$/.test(value);

// "N" means that RxNorm still uses this concept.
const isActive = (concept) =>
  concept?.suppress === "N" &&
  typeof concept.name === "string" &&
  concept.name.trim().length > 0 &&
  concept.name.length <= NAME_MAX_LENGTH;

const isObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

// Without a match, the list of groups is empty. That is a good answer too.
function isSearchAnswer({ drugGroup }) {
  if (!isObject(drugGroup)) return false;
  const groups = drugGroup.conceptGroup ?? [];
  const isGroup = (group) =>
    isObject(group) && Array.isArray(group.conceptProperties ?? []);
  return Array.isArray(groups) && groups.every(isGroup);
}

// Returns null for anything that is not a product that can be used.
function readProduct(concept) {
  const isProduct =
    isActive(concept) &&
    isRxcui(concept.rxcui) &&
    PRODUCT_TYPES.includes(concept.tty);
  if (!isProduct) return null;
  return {
    externalId: concept.rxcui,
    displayName: concept.name,
    termType: concept.tty,
    sourceUrl: `${API}rxcui/${concept.rxcui}/properties.json`,
  };
}

// The best match first: names that start with the search, then products with one
// ingredient, then products without a brand, then tablets.
function sortByMatch(products, searchText) {
  const searched = searchText.trim().toLowerCase();
  const getDistance = ({ displayName, termType }) => {
    const name = displayName.toLowerCase();
    const startsDifferently = name.startsWith(searched) ? 0 : 8;
    const hasMoreIngredients = name.includes(" / ") ? 4 : 0;
    const hasBrand = termType === "SBD" ? 2 : 0;
    const isOtherForm = name.includes("oral tablet") ? 0 : 1;
    return startsDifferently + hasMoreIngredients + hasBrand + isOtherForm;
  };
  return products.sort(
    (first, second) =>
      getDistance(first) - getDistance(second) ||
      // `numeric` puts 160 MG before 1000 MG.
      first.displayName.localeCompare(second.displayName, "en", {
        numeric: true,
      }) ||
      first.externalId.localeCompare(second.externalId),
  );
}
