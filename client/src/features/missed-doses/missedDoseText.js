// The words for a missed dose. The server uses its own short codes.
export const statuses = {
  "overdue-unconfirmed": { label: "Needs follow-up", tone: "warning" },
  acknowledged: { label: "Seen", tone: "info" },
  resolved: { label: "Resolved", tone: "good" },
};

// What the caregiver can choose as the result of the check.
export const resultOptions = [
  { value: "contacted_patient", label: "I reached the patient" },
  { value: "unable_to_contact", label: "I could not reach the patient" },
  { value: "other", label: "Something else" },
];

export const resultNames = {
  contacted_patient: "The patient was reached",
  unable_to_contact: "The patient could not be reached",
  other: "Something else",
  // The app closes a missed dose by itself in these two cases.
  dose_recorded: "The dose was recorded",
  schedule_cancelled: "The schedule was stopped",
};

// What is known about the dose itself.
export const doseSentences = {
  pending: "No one has confirmed this dose.",
  taken: "This dose is recorded as taken.",
  skipped: "This dose is recorded as skipped.",
  cancelled: "This dose was cancelled.",
  unavailable: "The dose is no longer available.",
};
