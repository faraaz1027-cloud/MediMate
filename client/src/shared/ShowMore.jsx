import { useState } from "react";
import Button from "./Button.jsx";

// Extra information that stays closed until someone asks for it.
// The children are only created, and only load their data, when it opens.
// `isOpenAtStart` opens it at once, for a column that has room for it.
export default function ShowMore({
  label,
  openLabel = label,
  isOpenAtStart = false,
  children,
}) {
  const [isOpen, setIsOpen] = useState(isOpenAtStart);
  return (
    <section className="stack" aria-label={label}>
      <Button
        kind="quiet"
        icon={isOpen ? "chevron-down" : "chevron-right"}
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        {isOpen ? openLabel : label}
      </Button>
      {isOpen && children}
    </section>
  );
}
