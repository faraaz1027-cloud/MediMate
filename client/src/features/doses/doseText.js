// The words that describe a dose and what happened to it.
import { formatTimeNear, formatWhen } from "../../shared/dates.js";
import { describeMessage } from "../../shared/telegramText.js";

export const stateNames = {
  pending: "not recorded",
  taken: "taken",
  skipped: "skipped",
  cancelled: "cancelled",
};

export function getStatus(dose, isDue) {
  if (dose.state === "taken") return { label: "Taken", tone: "good" };
  if (dose.state === "skipped") return { label: "Skipped", tone: "problem" };
  if (dose.state === "cancelled") return { label: "Cancelled", tone: "info" };
  if (isDue) return { label: "Not recorded", tone: "warning" };
  return { label: "Later", tone: "info" };
}

// Everything that happened to a dose, oldest first, one sentence each.
export function getDoseStory({ dose, actions, reminders }) {
  const lines = [
    ...actions.map((action) => ({
      id: action.id,
      time: action.recordedAt,
      text: describeAction(action, dose),
      reason: action.reason,
    })),
    ...reminders.map((reminder) => ({
      id: reminder.id,
      time: reminder.attempts.at(-1)?.attemptedAt || reminder.runAtUTC,
      text: describeMessage({
        what: "Reminder",
        message: reminder,
        attempts: reminder.attempts,
        near: dose.dueAtUTC,
      }),
    })),
  ];
  return lines.sort((first, second) => first.time.localeCompare(second.time));
}

function describeAction(action, dose) {
  const when = formatWhen(action.recordedAt, dose.dueAtUTC);
  const who = action.actorName;
  if (action.action === "snoozed") {
    const newTime = formatTimeNear(action.reminderDueAtUTC, dose.dueAtUTC);
    return `${who} moved the reminder to ${newTime}`;
  }
  if (action.isCorrection) {
    const before = stateNames[action.previousState];
    const after = stateNames[action.newState];
    return `Changed from ${before} to ${after} ${when} by ${who}`;
  }
  return `Marked as ${stateNames[action.newState]} ${when} by ${who}`;
}
