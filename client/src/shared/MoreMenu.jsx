import { useCallback, useRef, useState } from "react";
import Icon from "./Icon.jsx";
import { useClosePopup } from "./useClosePopup.js";

// The "⋯" menu for actions that are not needed often.
// `actions` is a list of { label, onSelect, isDelete }.
export default function MoreMenu({ label, actions }) {
  const [isOpen, setIsOpen] = useState(false);
  const container = useRef(null);

  const close = useCallback(() => setIsOpen(false), []);
  useClosePopup(container, isOpen, close);

  return (
    <div className="more-menu" ref={container}>
      <button
        type="button"
        className="icon-button"
        aria-label={label}
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        <Icon name="more" />
      </button>
      {isOpen && (
        <div className="more-menu-list">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              className={action.isDelete ? "is-delete" : undefined}
              onClick={() => {
                setIsOpen(false);
                action.onSelect();
              }}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
