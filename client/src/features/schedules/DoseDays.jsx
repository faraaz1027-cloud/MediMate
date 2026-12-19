// A2: dose times, one row for each day. Long courses start shortened.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import { formatDate, formatTime } from "../../shared/dates.js";

const DAYS_SHOWN = 7;

export default function DoseDays({ times }) {
  const [isComplete, setIsComplete] = useState(false);
  const days = groupByDay(times);
  const shown = isComplete ? days : days.slice(0, DAYS_SHOWN);

  return (
    <div className="stack">
      <dl className="day-list">
        {shown.map(([day, clockTimes]) => (
          <div key={day}>
            <dt>{day}</dt>
            <dd>{clockTimes.join(", ")}</dd>
          </div>
        ))}
      </dl>
      {days.length > shown.length && (
        <Button kind="quiet" onClick={() => setIsComplete(true)}>
          Show all {days.length} days
        </Button>
      )}
    </div>
  );
}

// Returns a list such as [["17 Dec 2026", ["8:00 AM", "8:00 PM"]]].
function groupByDay(times) {
  const days = new Map();
  for (const time of times) {
    const day = formatDate(time);
    days.set(day, [...(days.get(day) || []), formatTime(time)]);
  }
  return [...days];
}
