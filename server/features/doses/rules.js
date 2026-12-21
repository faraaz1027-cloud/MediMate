// C2 Doses: limits and allowed values. Owner: Sahir.

export const DOSE_STATES = ["pending", "taken", "skipped", "cancelled"];
export const RECORDED_STATES = ["taken", "skipped"];
// What someone can choose when a record was wrong.
export const CORRECTED_STATES = ["pending", "taken", "skipped"];

export const REASON_MAX_LENGTH = 500;
export const SNOOZE_MINUTES = 10;
export const SNOOZES_MAX = 3;
export const DAYS_MAX = 31; // the longest range of one list

// A reminder that is later than this is not sent any more.
export const REMINDER_WINDOW_MS = 60 * 60000;
export const REMINDER_TRIES_MAX = 3;
// Only a reminder that certainly did not arrive may be sent again.
export const UNSENT_STATUSES = ["failed", "disabled", "suppressed"];
