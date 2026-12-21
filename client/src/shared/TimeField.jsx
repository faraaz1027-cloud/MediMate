import { useCallback, useId, useRef, useState } from "react";
import Button from "./Button.jsx";
import Icon from "./Icon.jsx";
import Popup from "./Popup.jsx";
import Wheel from "./Wheel.jsx";
import { joinClock, pad, splitClock } from "./dateMath.js";
import { useClosePopup } from "./useClosePopup.js";

// What the wheels show first when no time has been chosen yet.
const FIRST_TIME = "08:00";

const HOURS = Array.from({ length: 12 }, (_, index) => pad(index + 1));
const MINUTES = Array.from({ length: 60 }, (_, index) => pad(index));
const HALVES = ["AM", "PM"];

// A time that can be typed, or set by scrolling or dragging like an alarm.
// `value` is a 24-hour time such as "20:07", or an empty text.
export default function TimeField({
  label,
  name,
  value,
  onChange,
  required = false,
}) {
  const id = useId();
  const container = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const close = useCallback(() => setIsOpen(false), []);
  useClosePopup(container, isOpen, close);

  const clock = splitClock(value || FIRST_TIME);
  const change = (part) => onChange(joinClock({ ...clock, ...part }));

  function toggle() {
    // The wheels always show a time, so that time must also be the value.
    if (!isOpen && !value) onChange(FIRST_TIME);
    setIsOpen(!isOpen);
  }

  return (
    <div className="field time-field" ref={container}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="input-with-button">
        <input
          id={id}
          type="time"
          name={name}
          required={required}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          aria-label={`Set ${label} by scrolling`}
          aria-expanded={isOpen}
          onClick={toggle}
        >
          <Icon name="clock" />
        </button>
      </div>
      {isOpen && (
        <Popup label="Set the time" className="time-popup">
          <div className="wheels">
            <Wheel
              label="Hour"
              values={HOURS}
              value={clock.hour}
              onChange={(hour) => change({ hour })}
              isEndless
            />
            <Wheel
              label="Minute"
              values={MINUTES}
              value={clock.minute}
              onChange={(minute) => change({ minute })}
              isEndless
            />
            <Wheel
              label="AM or PM"
              values={HALVES}
              value={clock.half}
              onChange={(half) => change({ half })}
            />
          </div>
          <Button kind="quiet" onClick={close}>
            Done
          </Button>
        </Popup>
      )}
    </div>
  );
}
