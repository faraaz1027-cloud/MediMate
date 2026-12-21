// Exact label text. A long text shows its start, and the rest opens on request.
// Used by B2 Label information and B4 Ask.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import { getStart } from "./labelSections.js";

export default function LabelText({ text }) {
  const [isOpen, setIsOpen] = useState(false);
  const start = getStart(text);
  const isLong = start !== text;
  return (
    <div className="label-text">
      <blockquote>{isOpen ? text : start}</blockquote>
      {isLong && (
        <Button
          kind="quiet"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
        >
          {isOpen ? "Show less" : "Show the rest"}
        </Button>
      )}
    </div>
  );
}
