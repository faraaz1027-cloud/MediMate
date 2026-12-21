import DateField from "./DateField.jsx";
import TimeField from "./TimeField.jsx";

// A date and a time, side by side, in Bangladesh time.
// `value` is { date, time }. Use toUtc(value) from dates.js before saving.
// `name` is the server's name for this value, so an error finds the right field.
// When it is not required, either both fields are filled in or both are empty.
export default function DateTimeFields({
  label,
  name,
  value,
  onChange,
  required = true,
  max,
  hint,
}) {
  return (
    <div className="field">
      <div className="moment-fields">
        <DateField
          label={`${label} date`}
          name={name}
          required={required || Boolean(value.time)}
          max={max}
          value={value.date}
          onChange={(date) => onChange({ ...value, date })}
        />
        <TimeField
          label={`${label} time`}
          required={required || Boolean(value.date)}
          value={value.time}
          onChange={(time) => onChange({ ...value, time })}
        />
      </div>
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}
