// C4 Reports: limits of a report and of health notes. Owner: Sahir.

export const DAYS_MAX = 366;
export const NOTE_MAX_LENGTH = 2000;
export const REASON_MAX_LENGTH = 500;

// A PDF has at most this many records. A report that is too long stops with a
// message, because leaving something out silently would be dangerous.
export const DOSES_MAX = 500;
export const COUNTED_DOSES_MAX = 20000; // only counting them is much lighter
export const NOTES_MAX = 200;
export const ROWS_MAX = 500;
export const ALL_ROWS_MAX = 1000;
export const REPORT_MAX_BYTES = 1024 * 1024;

export const REPORT_KEPT_MS = 24 * 3600000;
export const PAGE_SIZE = 20;

// Without settings for missed doses (C3), a dose counts as "not confirmed" after
// this many minutes.
export const DELAY_FIRST_MINUTES = 30;
