// A2: turns a course into the exact time of every dose. Owner: Sadat.
//
// People think in local time ("8 in the morning"), and the database saves UTC.
// Temporal knows the clock changes of every country, so it does the sums.
import { Temporal } from "@js-temporal/polyfill";
import {
  COURSE_MAX_DAYS,
  COURSE_MAX_DOSES,
  TIMES_PER_DAY_MAX,
} from "./rules.js";

const DAY_IN_MS = 86400000;
const MINUTE_IN_MS = 60000;
const MINUTES_PER_DAY = 1440;

// --- All dose times of a course ------------------------------------------------

// Returns every time as text in UTC, oldest first. A dose at the start belongs to
// the course, and a dose at the end does not.
export function generateOccurrences(input) {
  const times =
    input.timingMode === "interval"
      ? getIntervalTimes(input)
      : getFixedTimes(input);
  return times
    .map((time) => time.toString({ smallestUnit: "millisecond" }))
    .sort();
}

// "Every 8 hours", counted from the anchor. The anchor can lie before the start.
function getIntervalTimes({
  effectiveFromUTC,
  endAtUTC,
  anchorAtUTC,
  intervalMinutes,
}) {
  const start = Date.parse(effectiveFromUTC);
  const end = Date.parse(endAtUTC);
  const anchor = Date.parse(anchorAtUTC);
  const step = intervalMinutes * MINUTE_IN_MS;
  const stepsBeforeStart = Math.max(0, Math.ceil((start - anchor) / step));

  const times = [];
  for (let time = anchor + stepsBeforeStart * step; time < end; time += step) {
    addTime(times, Temporal.Instant.fromEpochMilliseconds(time));
  }
  return times;
}

// "At 08:00 and 20:00", on every day of the course.
function getFixedTimes({ effectiveFromUTC, endAtUTC, timezone, localTimes }) {
  const start = Temporal.Instant.from(effectiveFromUTC);
  const end = Temporal.Instant.from(endAtUTC);
  const lastDay = end.toZonedDateTimeISO(timezone).toPlainDate();

  const times = [];
  let day = start.toZonedDateTimeISO(timezone).toPlainDate();
  while (Temporal.PlainDate.compare(day, lastDay) <= 0) {
    for (const clockTime of localTimes) {
      const time = toInstant(day, clockTime, timezone, { start, end });
      if (time) addTime(times, time);
    }
    day = day.add({ days: 1 });
  }
  return times;
}

// Returns null when the time is outside the course.
//
// When a country changes its clocks, a local time can happen twice or not at all.
// Guessing would be dangerous, so then the course is refused with an explanation.
// This never happens in Bangladesh.
function toInstant(day, clockTime, timezone, { start, end }) {
  const local = day.toPlainDateTime(Temporal.PlainTime.from(clockTime));
  const convert = (disambiguation) =>
    local.toZonedDateTime(timezone, { disambiguation }).toInstant();
  const { compare } = Temporal.Instant;

  // An unclear time outside the course does not matter.
  const isBefore = compare(convert("later"), start) < 0;
  const isAfter = compare(convert("earlier"), end) >= 0;
  if (isBefore || isAfter) return null;

  let time;
  try {
    time = convert("reject");
  } catch (error) {
    throw new RangeError(
      `${day} ${clockTime} in ${timezone}: ${error.message}`,
    );
  }
  const isInCourse = compare(time, start) >= 0 && compare(time, end) < 0;
  return isInCourse ? time : null;
}

function addTime(times, time) {
  times.push(time);
  if (times.length > COURSE_MAX_DOSES) {
    throw new RangeError(`Limit the course to ${COURSE_MAX_DOSES} events.`);
  }
}

// --- Read and check a course ---------------------------------------------------

// Returns { input, events }: the checked course, and all its dose times.
export function normalizeSchedule(body, stopWithFieldError, now) {
  const effectiveFromUTC = readTime("effectiveFromUTC");
  const endAtUTC = readTime("endAtUTC");
  const start = Date.parse(effectiveFromUTC);
  const end = Date.parse(endAtUTC);
  if (start < now.getTime()) {
    stopWithFieldError(
      "effectiveFromUTC",
      "Choose a future start; past events cannot be rewritten.",
    );
  }
  if (end <= start || end - start > COURSE_MAX_DAYS * DAY_IN_MS) {
    stopWithFieldError(
      "endAtUTC",
      `Choose an exclusive end after start, within ${COURSE_MAX_DAYS} elapsed days.`,
    );
  }
  checkTimeZone();
  checkAmount();
  if (body.reviewedAgainstSource !== true) {
    stopWithFieldError(
      "reviewedAgainstSource",
      "Review timing, quantity, medicine and duration against the confirmed source.",
    );
  }

  const input = {
    effectiveFromUTC,
    endAtUTC,
    timezone: body.timezone,
    timingMode: body.timingMode,
    doseQuantity: body.doseQuantity,
    doseUnit: body.doseUnit,
    ...readTiming(),
  };
  return { input, events: getDoseTimes(input) };

  // The browser may leave out seconds. The saved time always has them.
  function readTime(name) {
    const pattern =
      /^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?Z$/;
    if (typeof body[name] !== "string" || !pattern.test(body[name])) {
      stopWithFieldError(name, "Enter an explicit UTC timestamp ending in Z.");
    }
    try {
      const time = Temporal.Instant.from(body[name]);
      return time.toString({ smallestUnit: "millisecond" });
    } catch {
      return stopWithFieldError(name, "Enter a valid UTC timestamp.");
    }
  }

  function checkTimeZone() {
    const { timezone } = body;
    // "+06:00" is not a name, and would ignore changes of the clock.
    if (typeof timezone !== "string" || /^[+-]/.test(timezone)) {
      stopWithFieldError("timezone", "Use a named IANA timezone.");
    }
    try {
      Temporal.Instant.from(effectiveFromUTC).toZonedDateTimeISO(timezone);
    } catch {
      stopWithFieldError(
        "timezone",
        "Use a valid IANA timezone, for example Asia/Dhaka.",
      );
    }
  }

  function checkAmount() {
    const { doseQuantity } = body;
    const isAmount =
      typeof doseQuantity === "string" &&
      /^\d{1,12}(\.\d{1,6})?$/.test(doseQuantity) &&
      Number(doseQuantity) > 0;
    if (!isAmount) {
      stopWithFieldError(
        "doseQuantity",
        "Use the positive decimal quantity from the confirmed instruction.",
      );
    }
  }

  // A course has fixed times or an interval, never both.
  function readTiming() {
    const { timingMode, localTimes, intervalMinutes, anchorAtUTC } = body;
    if (timingMode === "fixed_times") {
      if (intervalMinutes !== undefined || anchorAtUTC !== undefined) {
        stopWithFieldError(
          "timingMode",
          "Fixed times cannot include interval fields.",
        );
      }
      return { localTimes: readClockTimes(localTimes) };
    }
    if (timingMode !== "interval") {
      stopWithFieldError("timingMode", "Choose fixed_times or interval.");
    }
    if (localTimes !== undefined) {
      stopWithFieldError(
        "timingMode",
        "An interval cannot include fixed local times.",
      );
    }
    const isWhole = Number.isSafeInteger(intervalMinutes);
    const longest = COURSE_MAX_DAYS * MINUTES_PER_DAY;
    if (!isWhole || intervalMinutes < 1 || intervalMinutes > longest) {
      stopWithFieldError(
        "intervalMinutes",
        `Enter a positive whole number of minutes within ${COURSE_MAX_DAYS} days.`,
      );
    }
    const anchor = readTime("anchorAtUTC");
    if (Date.parse(anchor) > start) {
      stopWithFieldError(
        "anchorAtUTC",
        "Anchor must be at or before the effective start.",
      );
    }
    return { intervalMinutes, anchorAtUTC: anchor };
  }

  function readClockTimes(times) {
    const isClockTime = (time) =>
      typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
    const isList =
      Array.isArray(times) &&
      times.length > 0 &&
      times.length <= TIMES_PER_DAY_MAX;
    const isGood =
      isList &&
      times.every(isClockTime) &&
      new Set(times).size === times.length; // no time twice
    if (!isGood) {
      stopWithFieldError(
        "localTimes",
        `Enter 1–${TIMES_PER_DAY_MAX} unique HH:mm times.`,
      );
    }
    return [...times].sort();
  }

  function getDoseTimes(checkedInput) {
    let events = [];
    try {
      events = generateOccurrences(checkedInput);
    } catch (error) {
      const isInterval = checkedInput.timingMode === "interval";
      stopWithFieldError(
        isInterval ? "intervalMinutes" : "localTimes",
        `Course cannot be generated: ambiguous/nonexistent local time or event limit. ${error.message}`,
      );
    }
    if (events.length === 0) {
      stopWithFieldError(
        "endAtUTC",
        "No dose falls in this course. Review the time and boundaries.",
      );
    }
    return events;
  }
}
