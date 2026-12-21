import { useEffect, useId, useRef, useState } from "react";

const ROW_HEIGHT = 40; // The same as .wheel-row in components.css.
const SCROLL_PER_ROW = 40; // One click of a mouse wheel is at least this much.
const LINE_HEIGHT = 16; // Some browsers count scrolling in lines of text.

// Two rows above and two below the chosen one. Three rows can be seen, and the
// others slide in while dragging.
const ROWS = [-2, -1, 0, 1, 2];

// One column of the time picker. Scroll, drag, tap a row, or use the arrow keys.
// `isEndless` starts again after the last value, as minutes do after 59.
export default function Wheel({
  label,
  values,
  value,
  onChange,
  isEndless = false,
}) {
  const id = useId();
  const element = useRef(null);
  const scrolled = useRef(0);
  const drag = useRef(null);
  // How far the rows are dragged away from their normal place.
  const [shift, setShift] = useState(0);
  const index = values.indexOf(value);

  function getValue(steps) {
    const place = index + steps;
    if (!isEndless) return values[place];
    return values[(place + values.length) % values.length];
  }

  function move(steps) {
    const next = getValue(steps);
    if (next !== undefined && next !== value) onChange(next);
  }

  // React cannot stop the page from scrolling, so this listens by itself.
  useEffect(() => {
    const node = element.current;
    function turn(event) {
      event.preventDefault();
      const isInLines = event.deltaMode === 1;
      scrolled.current += event.deltaY * (isInLines ? LINE_HEIGHT : 1);
      if (Math.abs(scrolled.current) < SCROLL_PER_ROW) return;
      move(Math.sign(scrolled.current));
      scrolled.current = 0;
    }
    node.addEventListener("wheel", turn, { passive: false });
    return () => node.removeEventListener("wheel", turn);
  });

  function startDrag(event) {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { y: event.clientY, isMoved: false };
  }

  function dragRows(event) {
    if (!drag.current) return;
    let distance = event.clientY - drag.current.y;
    if (Math.abs(distance) > 3) drag.current.isMoved = true;

    // Pulling the rows down brings earlier values into the middle.
    const direction = -Math.sign(distance);
    if (direction !== 0 && getValue(direction) === undefined) {
      // There is nothing further this way, so the rows stay where they are.
      drag.current.y = event.clientY;
      setShift(0);
      return;
    }
    if (Math.abs(distance) > ROW_HEIGHT / 2) {
      move(direction);
      drag.current.y -= direction * ROW_HEIGHT;
      distance = event.clientY - drag.current.y;
    }
    setShift(distance);
  }

  function endDrag(event) {
    if (drag.current && !drag.current.isMoved) {
      // A tap: go to the row that was tapped.
      const { top } = element.current.getBoundingClientRect();
      move(Math.floor((event.clientY - top) / ROW_HEIGHT) - 1);
    }
    drag.current = null;
    setShift(0);
  }

  function moveByKey(event) {
    const steps = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!steps) return;
    event.preventDefault();
    move(steps);
  }

  return (
    <div
      ref={element}
      className="wheel"
      role="listbox"
      aria-label={label}
      aria-activedescendant={id}
      tabIndex={0}
      onKeyDown={moveByKey}
      onPointerDown={startDrag}
      onPointerMove={dragRows}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div
        className="wheel-rows"
        style={{ transform: `translateY(${shift - ROW_HEIGHT}px)` }}
      >
        {ROWS.map((row) => (
          <div
            key={row}
            id={row === 0 ? id : undefined}
            className="wheel-row"
            role={row === 0 ? "option" : undefined}
            aria-selected={row === 0 ? true : undefined}
            aria-hidden={row === 0 ? undefined : true}
          >
            {getValue(row)}
          </div>
        ))}
      </div>
    </div>
  );
}
