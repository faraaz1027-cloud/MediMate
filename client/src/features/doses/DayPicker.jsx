// C2: choose a day. Type it, pick it in the calendar, or go one day at a time.
import { useState } from "react";
import DateField from "../../shared/DateField.jsx";
import Icon from "../../shared/Icon.jsx";
import { addDays } from "../../shared/dateMath.js";

// While someone types a year, the field holds dates such as "0002-12-17".
const FIRST_DAY = "2000-01-01";

export default function DayPicker({ day, onChange }) {
  // What is in the field now. It is empty while a date is half typed.
  const [typedDay, setTypedDay] = useState(day);

  function choose(newDay) {
    setTypedDay(newDay);
    if (newDay >= FIRST_DAY) onChange(newDay);
  }

  return (
    <div className="day-picker">
      <button
        type="button"
        className="icon-button"
        aria-label="Previous day"
        onClick={() => choose(addDays(day, -1))}
      >
        <Icon name="chevron-left" />
      </button>
      <DateField label="Day" required value={typedDay} onChange={choose} />
      <button
        type="button"
        className="icon-button"
        aria-label="Next day"
        onClick={() => choose(addDays(day, 1))}
      >
        <Icon name="chevron-right" />
      </button>
    </div>
  );
}
