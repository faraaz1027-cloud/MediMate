// C1 Tasks: limits, allowed values and the steps of a task. Owner: Sahir.

export const TITLE_MAX_LENGTH = 200;
export const DESCRIPTION_MAX_LENGTH = 2000;
export const NOTE_MAX_LENGTH = 2000;

export const TASK_TYPES = ["general", "refill"];
export const TASK_STATUSES = ["open", "accepted", "completed", "cancelled"];
// Someone still has to do these.
export const ACTIVE_STATUSES = ["open", "accepted"];
// Who made the task: a person, or the app because of a missed dose (C3).
export const TASK_SOURCES = ["person", "missed-dose"];

// The steps of a task. `from` is the status it must have, `to` is the new one,
// and `event` is what the history calls it.
export const STEPS = {
  accept: { from: "open", to: "accepted", event: "accepted" },
  complete: { from: "accepted", to: "completed", event: "completed" },
  reopen: { from: "completed", to: "open", event: "reopened" },
};

export const MESSAGE_TRIES_MAX = 3;
// Only a message that certainly did not arrive may be sent again.
export const UNSENT_STATUSES = ["failed", "disabled", "suppressed"];

export const isActive = (task) => ACTIVE_STATUSES.includes(task.status);
