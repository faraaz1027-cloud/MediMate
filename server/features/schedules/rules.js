// A2 Schedules: limits, and the check of a schedule against the prescription.
// Owner: Sadat.

export const COURSE_MAX_DAYS = 90;
export const COURSE_MAX_DOSES = 2000;
export const TIMES_PER_DAY_MAX = 24;
export const REASON_MAX_LENGTH = 500;

export const LIST_STATUSES = ["active", "paused"];
export const DOSE_VIEWS = ["upcoming", "history"];
export const UPCOMING_DAYS = 7;

// A plan has to be confirmed within this time.
export const PREVIEW_KEPT_MS = 15 * 60000;

const MINUTES_PER_DAY = 1440;

// --- Does the plan match the prescription? -------------------------------------

// A warning, not a stop: the person decides. Returns a list, empty when the plan
// matches, or when the words of the prescription are not clear.
export function timingWarning(input, frequencyText) {
  const expected = dosesPerDayFromText(frequencyText);
  if (!expected) return [];
  const planned =
    input.timingMode === "fixed_times"
      ? input.localTimes.length
      : MINUTES_PER_DAY / Number(input.intervalMinutes);
  if (Math.abs(planned - expected) < 0.01) return [];

  const shown = Number.isInteger(planned) ? planned : planned.toFixed(1);
  const doses = planned === 1 ? "dose" : "doses";
  return [
    `Check timing: this schedule gives about ${shown} ${doses} a day, but the prescription says "${frequencyText}" (${expected} a day).`,
  ];
}

const numberWords = {
  once: 1,
  twice: 2,
  thrice: 3,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
};

// How many doses a day does the prescription ask for? Returns null when the words
// are not clear, because a wrong warning is worse than none.
export function dosesPerDayFromText(frequencyText) {
  const text = String(frequencyText || "").toLowerCase();
  return (
    readTimesADay(text) ??
    readEveryHours(text) ??
    readPattern(text) ??
    readDaily(text)
  );
}

// "Twice daily", "3 times a day"
function readTimesADay(text) {
  const match = text.match(
    /\b(once|twice|thrice|(one|two|three|four|\d) times?)\s+(a |per )?(day|daily)\b/,
  );
  if (!match) return null;
  const [, word, number] = match;
  return numberWords[word] ?? numberWords[number] ?? Number(number);
}

// "Every 8 hours". Only when that gives the same number every day.
function readEveryHours(text) {
  const match = text.match(/\bevery\s+(\d+)\s*(hours?|hrs?)\b/);
  const hours = Number(match?.[1]);
  return hours > 0 && 24 % hours === 0 ? 24 / hours : null;
}

// "1+0+1" means morning, noon and night. Doctors in Bangladesh write this.
function readPattern(text) {
  const match = text.match(/\b(\d)\s*\+\s*(\d)\s*\+\s*(\d)\b/);
  if (!match) return null;
  return match.slice(1).filter((amount) => Number(amount) > 0).length;
}

// "Daily at 08:00 and 20:00", "morning and night", or just "daily".
function readDaily(text) {
  if (!/\b(daily|at night|at bedtime|in the morning)\b/.test(text)) return null;
  const clockTimes = new Set(readClockTimes(text));
  if (clockTimes.size > 0) return clockTimes.size;

  const partsOfDay = text.match(
    /\b(morning|noon|afternoon|evening|night|bedtime)\b/g,
  );
  if (!partsOfDay) return 1;
  // Night and bedtime are the same moment.
  return new Set(partsOfDay.map((part) => part.replace("bedtime", "night")))
    .size;
}

// Finds "8 am", "8:30 p.m." and "20:00", as minutes since midnight.
function readClockTimes(text) {
  const pattern =
    /\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b|\b([01]?\d|2[0-3]):([0-5]\d)\b/g;
  return [...text.matchAll(pattern)].map((match) => {
    const [, hour, minute, half, hour24, minute24] = match;
    if (!half) return Number(hour24) * 60 + Number(minute24);
    const afternoon = half === "p" ? 12 : 0;
    return ((Number(hour) % 12) + afternoon) * 60 + Number(minute || 0);
  });
}
