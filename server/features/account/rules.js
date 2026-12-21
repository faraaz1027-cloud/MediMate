// Account: limits and checks for names, passwords and time zones.
import { stopWithError } from "../../core/errors.js";

export const NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

// After this many wrong passwords, signing in pauses for five minutes.
export const WRONG_PASSWORDS_MAX = 5;
export const WRONG_PASSWORDS_PAUSE_MS = 5 * 60000;

export const CAREGIVERS_MAX = 100;

// Accepts names such as "Asia/Dhaka". The computer knows the full list.
export function checkTimeZone(value) {
  const isName = typeof value === "string" && value.length <= 100;
  if (!isName || !isKnownTimeZone(value)) {
    stopWithError(422, "VALIDATION_ERROR", "Valid IANA timezone required.", [
      {
        path: "timezone",
        message: "Enter a valid IANA timezone, for example Asia/Dhaka.",
      },
    ]);
  }
  return value;
}

function isKnownTimeZone(name) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}
