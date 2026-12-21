// C3 Missed doses: limits and allowed values. Owner: Sahir.

// How long to wait after the dose time before anyone is asked to check.
export const DELAY_MIN_MINUTES = 10;
export const DELAY_MAX_MINUTES = 1440; // 24 hours
export const DELAY_FIRST_MINUTES = 30;

export const STATUSES = ["overdue-unconfirmed", "acknowledged", "resolved"];
// Someone still has to do something about these.
export const OPEN_STATUSES = ["overdue-unconfirmed", "acknowledged"];

// What the caregiver can save as the result of a check.
export const OUTCOMES = ["contacted_patient", "unable_to_contact", "other"];

export const NOTE_MAX_LENGTH = 2000;
export const PAGE_SIZE = 20;
export const CAREGIVERS_MAX = 100;
