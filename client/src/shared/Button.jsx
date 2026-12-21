import Icon from "./Icon.jsx";

// Buttons are coloured by meaning:
//   go        blue    move forward: Search, Add, Ask
//   save      green   store or confirm: Save, Confirm
//   secondary outline everything else: Edit, Save draft
//   caution   amber   changes a plan: Pause, Archive
//   delete    red     remove something
//   quiet     text    open something extra
export default function Button({
  kind = "secondary",
  icon,
  type = "button",
  isBusy = false,
  disabled = false,
  children,
  ...rest
}) {
  return (
    <button
      type={type}
      className={`button button-${kind}`}
      disabled={disabled || isBusy}
      aria-busy={isBusy || undefined}
      {...rest}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
