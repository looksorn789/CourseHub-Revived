import { useSyncExternalStore } from "react";

/*
 * Dark mode is the "dark" class on <html>, remembered on this device.
 * public/index.html applies the saved choice before the app loads; the colors
 * are in darkPalette.js and index.css.
 */
const KEY = "theme"; // also read in public/index.html
const listeners = new Set();

const isDark = () => document.documentElement.classList.contains("dark");

function apply(dark) {
  document.documentElement.classList.toggle("dark", dark);
  // The browser's own bar on phones matches the header.
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#242629" : "#ffffff");
  listeners.forEach((notify) => notify());
}

function setDarkMode(dark) {
  try {
    localStorage.setItem(KEY, dark ? "dark" : "light");
  } catch {
    // Storage is blocked: the choice lasts until the page is reloaded.
  }
  apply(dark);
}

// Changed in another tab.
window.addEventListener("storage", (e) => {
  if (e.key === KEY) apply(e.newValue === "dark");
});

const subscribe = (notify) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

/** @returns {[boolean, (dark: boolean) => void]} */
export const useDarkMode = () => [useSyncExternalStore(subscribe, isDark), setDarkMode];
