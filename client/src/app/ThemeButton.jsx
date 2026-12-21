// The sun or moon button that switches between light and dark.
import Icon from "../shared/Icon.jsx";

export default function ThemeButton({ isDark, onToggle }) {
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={isDark ? "Light mode" : "Dark mode"}
      onClick={onToggle}
    >
      <Icon name={isDark ? "sun" : "moon"} />
    </button>
  );
}
