// A tick box with its text beside it. The whole line can be pressed.
export default function CheckField({ checked, onChange, disabled, children }) {
  return (
    <label className="check-field">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{children}</span>
    </label>
  );
}
