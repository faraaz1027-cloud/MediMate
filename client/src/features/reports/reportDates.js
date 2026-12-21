// The dates of a report. People choose Bangladesh time. The server gets UTC.
import { addDays } from "../../shared/dateMath.js";
import { getToday, toUtc } from "../../shared/dates.js";

const FIRST_REPORT_DAYS = 7;
// The server has the same limit in server/features/reports/rules.js.
const DAYS_MAX = 366;
const DAY_IN_MS = 86400000;

// The page starts with the last 7 days, up to the end of today.
export function getFirstDates() {
  const today = getToday();
  return {
    from: { date: addDays(today, -FIRST_REPORT_DAYS), time: "00:00" },
    to: { date: today, time: "23:59" },
  };
}

// Returns null while a date or a time is missing.
export function toUtcRange({ from, to }) {
  const fromUTC = toUtc(from);
  const toUTC = toUtc(to);
  return fromUTC && toUTC ? { fromUTC, toUTC } : null;
}

// Says what is wrong with the dates, or returns an empty text.
export function checkDates(range) {
  if (!range) return "";
  const length = new Date(range.toUTC) - new Date(range.fromUTC);
  if (length <= 0) return "The end must be after the start.";
  if (length > DAYS_MAX * DAY_IN_MS) {
    return `A report can cover at most ${DAYS_MAX} days.`;
  }
  return "";
}
