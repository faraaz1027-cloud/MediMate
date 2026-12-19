// A1: how long each field may be. The server checks the same limits in
// server/features/prescriptions/rules.js, so change them in both places.
export const TITLE_MAX_LENGTH = 200;
export const NAME_MAX_LENGTH = 200;
export const INSTRUCTIONS_MAX_LENGTH = 2000;
// Strength, how often, and for how long.
export const DETAIL_MAX_LENGTH = 200;
export const CORRECTIONS_MAX_LENGTH = 5000;
export const MEDICINES_MAX = 30;
