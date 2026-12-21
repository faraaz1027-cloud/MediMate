// A2: fixed times of the day, or one dose every few hours.
import Button from "../../shared/Button.jsx";
import Field from "../../shared/Field.jsx";
import FilterChips from "../../shared/FilterChips.jsx";
import Icon from "../../shared/Icon.jsx";
import TimeField from "../../shared/TimeField.jsx";

const TIMES_MAX = 24;
const modeOptions = [
  { value: "fixed_times", label: "Same times every day" },
  { value: "interval", label: "Every few hours" },
];

export default function DoseTimes({
  timingMode,
  onChangeMode,
  times,
  onChangeTimes,
  hours,
  onChangeHours,
}) {
  return (
    <>
      <FilterChips
        label="How often"
        options={modeOptions}
        value={timingMode}
        onChange={onChangeMode}
      />
      {timingMode === "interval" ? (
        <Field
          label="Hours between doses"
          hint="The first dose is at the start time."
        >
          <input
            type="number"
            name="intervalMinutes"
            required
            min="0.1"
            step="any"
            value={hours}
            onChange={(event) => onChangeHours(event.target.value)}
          />
        </Field>
      ) : (
        <ClockTimes times={times} onChange={onChangeTimes} />
      )}
    </>
  );
}

function ClockTimes({ times, onChange }) {
  const changeOne = (index, value) =>
    onChange(times.map((time, place) => (place === index ? value : time)));
  const removeOne = (index) =>
    onChange(times.filter((_, place) => place !== index));

  return (
    <div className="dose-times">
      {times.map((time, index) => (
        // The rows have no other identity than their place in the list.
        <div className="dose-time" key={index}>
          <TimeField
            label={`Dose ${index + 1}`}
            // The server reports a problem with any time under this name.
            name={index === 0 ? "localTimes" : undefined}
            required
            value={time}
            onChange={(value) => changeOne(index, value)}
          />
          {times.length > 1 && (
            <button
              type="button"
              className="icon-button"
              aria-label={`Remove dose ${index + 1}`}
              onClick={() => removeOne(index)}
            >
              <Icon name="trash" />
            </button>
          )}
        </div>
      ))}
      {times.length < TIMES_MAX && (
        <Button
          kind="quiet"
          icon="plus"
          onClick={() => onChange([...times, ""])}
        >
          Add time
        </Button>
      )}
    </div>
  );
}
