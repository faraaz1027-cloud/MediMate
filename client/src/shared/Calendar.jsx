import { useEffect, useRef, useState } from "react";
import Button from "./Button.jsx";
import Icon from "./Icon.jsx";
import {
  WEEK_DAYS,
  addDays,
  addMonths,
  getMonthSquares,
  nameDay,
  nameMonth,
} from "./dateMath.js";
import { getToday } from "./dates.js";

// How far each key moves through the days.
const daysPerKey = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

// One month of days. DateField shows it in a small box under the date.
export default function Calendar({ value, max, canClear, onChoose }) {
  const today = getToday();
  // The day that the keyboard is on. It also decides which month is shown.
  const [activeDay, setActiveDay] = useState(value || today);
  const month = activeDay.slice(0, 7);
  const grid = useRef(null);
  // True when the keyboard moved, so that the new day gets the focus.
  const isMovedByKey = useRef(true);

  useEffect(() => {
    if (!isMovedByKey.current) return;
    isMovedByKey.current = false;
    grid.current.querySelector('[tabindex="0"]')?.focus();
  }, [activeDay]);

  const isTooLate = (day) => Boolean(max) && day > max;

  function moveByKey(event) {
    const step = daysPerKey[event.key];
    if (!step) return;
    event.preventDefault();
    const nextDay = addDays(activeDay, step);
    if (isTooLate(nextDay)) return;
    isMovedByKey.current = true;
    setActiveDay(nextDay);
  }

  return (
    <>
      <div className="calendar-head">
        <button
          type="button"
          className="icon-button"
          aria-label="Previous month"
          onClick={() => setActiveDay(addMonths(activeDay, -1))}
        >
          <Icon name="chevron-left" />
        </button>
        <strong aria-live="polite">{nameMonth(month)}</strong>
        <button
          type="button"
          className="icon-button"
          aria-label="Next month"
          onClick={() => setActiveDay(addMonths(activeDay, 1))}
        >
          <Icon name="chevron-right" />
        </button>
      </div>
      <div className="calendar-grid" ref={grid} onKeyDown={moveByKey}>
        {WEEK_DAYS.map((name) => (
          <span key={name} className="calendar-week-day" aria-hidden="true">
            {name}
          </span>
        ))}
        {getMonthSquares(month).map((day, index) =>
          day ? (
            <button
              key={day}
              type="button"
              className="calendar-day"
              aria-label={nameDay(day)}
              aria-pressed={day === value}
              aria-current={day === today ? "date" : undefined}
              tabIndex={day === activeDay ? 0 : -1}
              disabled={isTooLate(day)}
              onClick={() => onChoose(day)}
            >
              {Number(day.slice(8))}
            </button>
          ) : (
            <span key={`empty-${index}`} />
          ),
        )}
      </div>
      <div className="calendar-foot">
        <Button
          kind="quiet"
          disabled={isTooLate(today)}
          onClick={() => onChoose(today)}
        >
          Today
        </Button>
        {canClear && value && (
          <Button kind="quiet" onClick={() => onChoose("")}>
            Clear
          </Button>
        )}
      </div>
    </>
  );
}
