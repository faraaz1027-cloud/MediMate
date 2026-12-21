import { useEffect } from "react";

const REFRESH_SECONDS = 60;

// Keeps a list up to date without a Refresh button. It loads again every
// minute, and when the person comes back to this window.
// Pass isPaused while more pages are open, because loading again closes them.
export function useRefresh(reload, isPaused = false) {
  useEffect(() => {
    if (isPaused) return undefined;
    const timer = setInterval(reload, REFRESH_SECONDS * 1000);
    window.addEventListener("focus", reload);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", reload);
    };
  }, [reload, isPaused]);
}
