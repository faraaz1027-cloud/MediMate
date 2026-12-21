// B1 My cabinet: limits, allowed values and search filters. Owner: Faraaz.

export const NAME_MAX_LENGTH = 500;
export const STRENGTH_MAX_LENGTH = 200;
export const FORM_MAX_LENGTH = 200;
export const REASON_MAX_LENGTH = 500;

// How the person uses a medicine that is in the cabinet.
export const USE_STATUSES = ["active", "paused", "completed"];
export const LIST_STATUSES = [...USE_STATUSES, "archived"];

export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 100;
export const SEARCH_PAGE_MAX = 50;

// Generic or brand comes straight from RxNorm:
// SCD is a generic product and SBD is a branded one.
const TYPE_FILTERS = { generic: "SCD", brand: "SBD" };

// The form filter looks for these words in the official RxNorm name.
// It only filters the list. It is never saved as a fact about a medicine.
const FORM_FILTERS = {
  tablet: /\btablet\b/i,
  capsule: /\bcapsule\b/i,
  liquid: /\b(oral solution|oral suspension|syrup|elixir)\b/i,
  suppository: /\bsuppository\b/i,
};

export function isKnownFilter({ form, type }) {
  const isFormKnown = !form || Object.hasOwn(FORM_FILTERS, form);
  const isTypeKnown = !type || Object.hasOwn(TYPE_FILTERS, type);
  return isFormKnown && isTypeKnown;
}

export function filterMedicines(medicines, { form, type }) {
  return medicines.filter((medicine) => {
    const matchesForm = !form || FORM_FILTERS[form].test(medicine.displayName);
    const matchesType = !type || TYPE_FILTERS[type] === medicine.termType;
    return matchesForm && matchesType;
  });
}
