import { useState, useEffect, useCallback } from "react";
const STORAGE_KEY = "animeverse_theme";
function useTheme(onPersistRemote) {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
    }
  }, [theme]);
  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      onPersistRemote?.(next);
      return next;
    });
  }, [onPersistRemote]);
  return { theme, setTheme, toggleTheme };
}
export {
  useTheme
};
