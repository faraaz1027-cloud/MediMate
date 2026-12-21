import { useId, useState } from "react";

// A password that stays hidden until the person presses "Show".
// Everything else, such as `name` and `required`, goes to the input.
export default function PasswordField({ label, hint, ...inputProps }) {
  const id = useId();
  const hintId = id + "-hint";
  const [isShown, setIsShown] = useState(false);

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="input-with-button password-input">
        <input
          {...inputProps}
          id={id}
          type={isShown ? "text" : "password"}
          aria-describedby={hint ? hintId : undefined}
          autoCapitalize="none"
          spellCheck={false}
        />
        <button
          type="button"
          aria-label={isShown ? "Hide password" : "Show password"}
          onClick={() => setIsShown(!isShown)}
        >
          {isShown ? "Hide" : "Show"}
        </button>
      </div>
      {hint && (
        <span className="field-hint" id={hintId}>
          {hint}
        </span>
      )}
    </div>
  );
}
