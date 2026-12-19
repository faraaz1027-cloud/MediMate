// A2: turns schedule data into words.
import { formatClock, formatDateTime, TIME_ZONE } from "../../shared/dates.js";

const MINUTES_PER_HOUR = 60;

export function formatInterval(minutes) {
  if (minutes % MINUTES_PER_HOUR !== 0) return `${minutes} minutes`;
  const hours = minutes / MINUTES_PER_HOUR;
  return hours === 1 ? "hour" : `${hours} hours`;
}

// "8:00 AM and 8:00 PM every day", or "every 6 hours"
export function describeTimes(version) {
  if (version.timingMode === "interval") {
    return `every ${formatInterval(version.intervalMinutes)}`;
  }
  const times = version.localTimes.map(formatClock);
  const last = times.pop();
  const list = times.length > 0 ? `${times.join(", ")} and ${last}` : last;
  // Schedules from before December 2026 can use the clock of another place.
  const place =
    version.timezone === TIME_ZONE ? "" : ` (${version.timezone} time)`;
  return `${list} every day${place}`;
}

// Returns { label, tone } for a Badge.
export function getScheduleState(schedule, version) {
  if (schedule.status === "paused") {
    const { pauseEffectiveFromUTC } = schedule;
    const isLater =
      pauseEffectiveFromUTC && new Date(pauseEffectiveFromUTC) > new Date();
    return isLater
      ? {
          label: `Pauses ${formatDateTime(pauseEffectiveFromUTC)}`,
          tone: "warning",
        }
      : { label: "Paused", tone: "warning" };
  }
  if (isFinished(version)) return { label: "Finished", tone: "info" };
  return { label: "Active", tone: "good" };
}

export function isFinished(version) {
  return new Date(version.endAtUTC) <= new Date();
}
