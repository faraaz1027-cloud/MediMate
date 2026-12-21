// Turns saved times into dates people can read, and typed dates into saved times.
//
// The server saves every time in UTC. People enter and see Bangladesh time, which
// is always 6 hours ahead. This file is the only place that converts the two.
export const TIME_ZONE = "Asia/Dhaka";
const BANGLADESH_OFFSET = "+06:00";

// "17 Dec 2026"
export function formatDate(value) {
  return new Date(value).toLocaleDateString("en-GB", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// "6:00 AM"
export function formatTime(value) {
  const time = new Date(value).toLocaleTimeString("en-US", {
    timeZone: TIME_ZONE,
    hour: "numeric",
    minute: "2-digit",
  });
  // Some browsers put a special narrow space before AM and PM.
  return time.replace("\u202f", " ");
}

// "17 Dec 2026, 6:00 AM"
export function formatDateTime(value) {
  return `${formatDate(value)}, ${formatTime(value)}`;
}

// "6:00 AM" when both times are on the same day, and otherwise the date as well.
// Without a second time, it compares with today.
export function formatTimeNear(value, nearValue = Date.now()) {
  const isSameDay = formatDate(value) === formatDate(nearValue);
  return isSameDay ? formatTime(value) : formatDateTime(value);
}

// The same with its small word: "at 6:00 AM" or "on 17 Dec 2026, 6:00 AM".
export function formatWhen(value, nearValue = Date.now()) {
  const isSameDay = formatDate(value) === formatDate(nearValue);
  return isSameDay ? `at ${formatTime(value)}` : `on ${formatDateTime(value)}`;
}

// The clock time "20:00" becomes "8:00 PM".
export function formatClock(clockTime) {
  return formatTime(`2000-01-01T${clockTime}:00${BANGLADESH_OFFSET}`);
}

// The date "2026-12-17" and time "06:00" become "2026-12-17T00:00:00.000Z".
// Returns an empty text until both are filled in.
export function toUtc({ date, time }) {
  const value = new Date(`${date}T${time}:00${BANGLADESH_OFFSET}`);
  return Number.isNaN(value.getTime()) ? "" : value.toISOString();
}

// The opposite: a saved time becomes the date and time for two input fields.
export function fromUtc(value) {
  const [date, time] = new Date(value)
    .toLocaleString("sv-SE", { timeZone: TIME_ZONE })
    .split(" ");
  return { date, time: time.slice(0, 5) };
}

// Today in Bangladesh, such as "2026-12-17".
export function getToday() {
  return fromUtc(Date.now()).date;
}

// The FDA writes dates as "20261002". This gives "2 Oct 2026".
export function formatFdaDate(value) {
  if (!/^\d{8}$/.test(value || "")) return "date not listed";
  const year = value.slice(0, 4);
  const month = value.slice(4, 6);
  const day = value.slice(6, 8);
  return formatDate(`${year}-${month}-${day}T12:00:00Z`);
}
