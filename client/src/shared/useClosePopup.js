import { useEffect } from "react";

// Closes an open menu or box when the person presses Escape or clicks
// somewhere else. `container` holds both the box and the button that opens it.
export function useClosePopup(container, isOpen, onClose) {
  useEffect(() => {
    if (!isOpen) return undefined;
    function closeOnClickOutside(event) {
      if (!container.current?.contains(event.target)) onClose();
    }
    function closeOnEscape(event) {
      if (event.key !== "Escape") return;
      // Inside a dialog, Escape must close this box and not the dialog.
      event.preventDefault();
      onClose();
      container.current?.querySelector("[aria-expanded]")?.focus();
    }
    document.addEventListener("pointerdown", closeOnClickOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnClickOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [container, isOpen, onClose]);
}
