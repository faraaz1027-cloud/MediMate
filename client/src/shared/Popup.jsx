import { useLayoutEffect, useRef } from "react";

const SPACE_TO_EDGE = 12;

// A small box that opens under a button, such as the calendar. It stays inside
// the screen, also when its button is close to the right edge.
export default function Popup({ label, className = "", children }) {
  const box = useRef(null);

  useLayoutEffect(() => {
    const element = box.current;
    const screenWidth = document.documentElement.clientWidth;
    const { right } = element.getBoundingClientRect();
    const tooFar = right + SPACE_TO_EDGE - screenWidth;
    if (tooFar > 0) element.style.marginLeft = `${-tooFar}px`;
    element.scrollIntoView?.({ block: "nearest" });
  }, []);

  return (
    <div
      ref={box}
      className={`popup ${className}`}
      role="group"
      aria-label={label}
    >
      {children}
    </div>
  );
}
