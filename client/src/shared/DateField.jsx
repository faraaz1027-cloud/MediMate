import { useCallback, useId, useRef, useState } from "react";
import Calendar from "./Calendar.jsx";
import Icon from "./Icon.jsx";
import Popup from "./Popup.jsx";
import { useClosePopup } from "./useClosePopup.js";

// A date that can be typed, or chosen in a calendar.
// `value` is "2026-12-17", or an empty text. `max` is the last day allowed.
export default function DateField({
  label,
  name,
  value,
  onChange,
  required = false,
  max,
}) {
  const id = useId();
  const container = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const close = useCallback(() => setIsOpen(false), []);
  useClosePopup(container, isOpen, close);

  function choose(day) {
    onChange(day);
    close();
    container.current.querySelector("button").focus();
  }

  return (
    <div className="field date-field" ref={container}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="input-with-button">
        <input
          id={id}
          type="date"
          name={name}
          required={required}
          max={max}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          aria-label={`Open calendar for ${label}`}
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
        >
          <Icon name="calendar" />
        </button>
      </div>
      {isOpen && (
        <Popup label="Calendar" className="calendar">
          <Calendar
            value={value}
            max={max}
            canClear={!required}
            onChoose={choose}
          />
        </Popup>
      )}
    </div>
  );
}
