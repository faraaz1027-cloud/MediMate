// The units a dose or a stock count can have. The server accepts only these.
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

const countedUnits = [
  "tablet",
  "capsule",
  "drop",
  "puff",
  "unit",
  "application",
];

// Up to 12 digits, with up to 6 after the point. Used as an input's `pattern`.
export const AMOUNT_PATTERN = "[0-9]{1,12}([.][0-9]{1,6})?";

// "1 tablet", "2 tablets" or "5 mL"
export function formatAmount(amount, unit) {
  const isPlural = Number(amount) !== 1 && countedUnits.includes(unit);
  return `${amount} ${unit}${isPlural ? "s" : ""}`;
}
