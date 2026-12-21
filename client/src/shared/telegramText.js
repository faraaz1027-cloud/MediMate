// Says in one sentence what happened to a Telegram message.
import { formatWhen } from "./dates.js";

const reasons = {
  NOT_CONFIGURED: "Telegram is not set up",
  NOT_LINKED: "this person has not connected Telegram",
  ACCESS_REVOKED: "this person no longer has access",
  TASK_CHANGED: "the task changed first",
  ALREADY_ACKNOWLEDGED: "the task was already seen",
  FOLLOWUP_ACKNOWLEDGED: "the missed dose was already seen",
  FOLLOWUP_RESOLVED: "the missed dose was already checked",
  FOLLOWUP_INACTIVE: "the missed dose no longer needs a check",
  DOSE_CHANGED: "the dose was recorded or changed first",
  CONSENT_CHANGED: "the reminder settings changed",
  RECORD_INACTIVE: "the medicine or its schedule was stopped",
  WINDOW_EXPIRED: "it was too late",
  RATE_LIMITED: "Telegram was too busy",
  RECIPIENT_BLOCKED: "this person blocked the bot",
  PROVIDER_REJECTED: "Telegram refused it",
};

// `what` is "Telegram message" or "Reminder". `attempts` are the times the app
// tried to send it. `near` is a time on the day that the page is about. Without
// it, that day is today.
export function describeMessage({ what, message, attempts, near }) {
  const { status, errorCode } = message;
  if (status === "sent") {
    const sentAt = attempts.find(
      (attempt) => attempt.status === "accepted_by_channel",
    )?.attemptedAt;
    return sentAt ? `${what} sent ${formatWhen(sentAt, near)}` : `${what} sent`;
  }
  if (status === "pending" || status === "processing") {
    return `${what} is waiting to be sent`;
  }
  // The connection broke while sending, so nobody can know.
  if (status === "unknown") {
    return `${what} may not have arrived. It is not sent twice`;
  }
  const reason = reasons[errorCode];
  return reason ? `${what} not sent: ${reason}` : `${what} not sent`;
}
