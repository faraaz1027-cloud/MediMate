import Icon from "./Icon.jsx";

// A message that stays on the page, next to what it is about.
// Tones: problem, warning, info. `action` can hold a button or link.
export default function Notice({ tone = "problem", title, children, action }) {
  return (
    <div
      className={`notice notice-${tone}`}
      role={tone === "problem" ? "alert" : undefined}
    >
      {tone !== "info" && <Icon name="alert" />}
      <div className="notice-text">
        {title && <strong>{title}</strong>}
        <div>{children}</div>
        {action}
      </div>
    </div>
  );
}
