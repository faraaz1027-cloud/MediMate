import { useCallback, useRef, useState } from "react";
import Icon from "./Icon.jsx";
import Popup from "./Popup.jsx";
import { useClosePopup } from "./useClosePopup.js";

// An (i) button with an explanation that most people do not need every day.
export default function Help({ label, children }) {
  const container = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const close = useCallback(() => setIsOpen(false), []);
  useClosePopup(container, isOpen, close);

  return (
    <span className="help" ref={container}>
      <button
        type="button"
        className="icon-button"
        aria-label={label}
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        <Icon name="info" />
      </button>
      {isOpen && (
        <Popup label={label} className="help-text">
          {children}
        </Popup>
      )}
    </span>
  );
}
