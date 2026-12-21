import { useEffect, useRef } from "react";
import Button from "./Button.jsx";

// Asks before something that is hard to undo. This is the only place where a
// solid red button is used. Pass confirmKind="caution" when nothing is deleted.
export default function ConfirmDialog({
  title,
  children,
  confirmLabel,
  confirmKind = "delete-final",
  isBusy,
  isDisabled = false,
  onConfirm,
  onCancel,
}) {
  const dialog = useRef(null);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!isBusy) onCancel();
      }}
    >
      <h2 id="dialog-title">{title}</h2>
      {children}
      <div className="button-row">
        <Button
          kind={confirmKind}
          isBusy={isBusy}
          disabled={isDisabled}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
        <Button disabled={isBusy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </dialog>
  );
}
