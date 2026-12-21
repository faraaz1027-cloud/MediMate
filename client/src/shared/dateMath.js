// The arithmetic behind the calendar and the time wheels.
//
// A day is a text such as "2026-12-17" and a month is "2026-12". The sums use
// UTC only so that a day can never shift because of a time zone.
const DAY_IN_MS = 86400000;
const DAYS_IN_WEEK = 7;

export const WEEK_DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function toDate(day) {
  return new Date(`${day}T00:00:00Z`);
}

function toDay(date) {
  return date.toISOString().slice(0, 10);
}

// addDays("2026-12-31", 1) gives "2027-01-01".
export function addDays(day, count) {
  return toDay(new Date(toDate(day).getTime() + count * DAY_IN_MS));
}

// The same day in another month. 31 January plus one month is 28 February.
export function addMonths(day, count) {
  const date = toDate(day);
  const dayOfMonth = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + count);
  const month = toDay(date).slice(0, 7);
  return `${month}-${pad(Math.min(dayOfMonth, countDays(month)))}`;
}

function countDays(month) {
  const [year, number] = month.split("-").map(Number);
  // Day 0 of the next month is the last day of this month.
  return new Date(Date.UTC(year, number, 0)).getUTCDate();
}

// All squares of one month, starting on a Sunday. Squares before day 1 are null.
export function getMonthSquares(month) {
  const firstDay = `${month}-01`;
  const squares = Array(toDate(firstDay).getUTCDay() % DAYS_IN_WEEK).fill(null);
  for (let number = 1; number <= countDays(month); number += 1) {
    squares.push(`${month}-${pad(number)}`);
  }
  return squares;
}

// "December 2026"
export function nameMonth(month) {
  return toDate(`${month}-01`).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
}

// "Thursday 17 December 2026", read aloud for each day in the calendar.
export function nameDay(day) {
  return toDate(day).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function pad(number) {
  return String(number).padStart(2, "0");
}

// "20:07" becomes { hour: "08", minute: "07", half: "PM" }.
export function splitClock(clockTime) {
  const [hours, minute] = clockTime.split(":");
  const number = Number(hours);
  return {
    hour: pad(number % 12 || 12),
    minute,
    half: number < 12 ? "AM" : "PM",
  };
}

// The opposite: { hour: "08", minute: "07", half: "PM" } becomes "20:07".
export function joinClock({ hour, minute, half }) {
  const hours = (Number(hour) % 12) + (half === "PM" ? 12 : 0);
  return `${pad(hours)}:${minute}`;
}
