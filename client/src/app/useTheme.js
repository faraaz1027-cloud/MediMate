import { useEffect, useState } from "react";

const STORAGE_NAME = "medimate-theme";

function readSavedTheme() {
  try {
    return window.localStorage.getItem(STORAGE_NAME) === "dark";
  } catch {
    return false; // Some browsers block storage. Light mode is the default.
  }
}

// Light or dark mode. The choice is remembered on this device.
export function useTheme() {
  const [isDark, setIsDark] = useState(readSavedTheme);

  useEffect(() => {
    const theme = isDark ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(STORAGE_NAME, theme);
    } catch {
      // The theme still works. It is just not remembered.
    }
  }, [isDark]);

  return { isDark, toggleTheme: () => setIsDark((old) => !old) };
}
