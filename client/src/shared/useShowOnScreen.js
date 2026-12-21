import { useEffect, useRef } from "react";

// Scrolls a new box into view. On a phone, the box opens below a long list, so
// people would not see that anything happened.
// Use: const box = useShowOnScreen(); <section ref={box}>
export function useShowOnScreen() {
  const box = useRef(null);
  useEffect(() => {
    box.current?.scrollIntoView?.({ block: "nearest" });
  }, []);
  return box;
}
