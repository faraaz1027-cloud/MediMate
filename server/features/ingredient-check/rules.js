// B3 Ingredient check: limits and how a result is decided. Owner: Faraaz.

export const MEDICINES_MIN = 2;
export const MEDICINES_MAX = 20;
export const NOTE_MAX_LENGTH = 2000;

export const RECENT_CHECKS = 3;
export const CHECKS_PER_PAGE = 20;

export const RESULTS = {
  sameIngredient: "overlap",
  noMatch: "no_overlap_in_confirmed_ingredients",
  notEnoughInformation: "insufficient_information",
};

// Finds ingredients that are in more than one medicine.
// `medicines` is a list of { cabinetItemId, ingredients }.
export function findSharedIngredients(medicines) {
  const byIngredient = new Map();
  for (const medicine of medicines) {
    for (const ingredient of medicine.ingredients) {
      const entry = byIngredient.get(ingredient.externalId) || {
        ...ingredient,
        cabinetItemIds: [],
      };
      entry.cabinetItemIds.push(medicine.cabinetItemId);
      byIngredient.set(ingredient.externalId, entry);
    }
  }
  return [...byIngredient.values()].filter(
    (entry) => entry.cabinetItemIds.length > 1,
  );
}

// One medicine without confirmed ingredients makes the whole check incomplete.
// Missing information must never look like "no match".
export function decideResult(medicines, sharedIngredients) {
  const isIncomplete = medicines.some((medicine) => medicine.reason);
  if (isIncomplete) return RESULTS.notEnoughInformation;
  if (sharedIngredients.length > 0) return RESULTS.sameIngredient;
  return RESULTS.noMatch;
}

// Keeps the newest check for each group of medicines, whatever their order.
// `checks` must be sorted with the newest first.
export function keepNewestPerGroup(checks, limit) {
  const seenGroups = new Set();
  const newest = [];
  for (const check of checks) {
    const group = check.cabinetItemIds.map(String).sort().join(",");
    if (seenGroups.has(group)) continue;
    seenGroups.add(group);
    newest.push(check);
    if (newest.length === limit) break;
  }
  return newest;
}
