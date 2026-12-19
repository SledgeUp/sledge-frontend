"use client";

import { useSyncExternalStore } from "react";
import { themePreferenceKey } from "../lib/theme";
import { InterfaceIcon } from "./interface-icon";

const systemDark = "(prefers-color-scheme: dark)";
const themeChange = "sledge-themechange";
const subscribeToHydration = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

function isDark() {
  const theme = document.documentElement.dataset.theme;
  return theme ? theme === "dark" : window.matchMedia(systemDark).matches;
}

function subscribe(onChange: () => void) {
  const system = window.matchMedia(systemDark);
  const syncPreference = (event: StorageEvent) => {
    if (event.key !== themePreferenceKey && event.key !== null) return;
    if (event.newValue === "dark" || event.newValue === "light") document.documentElement.dataset.theme = event.newValue;
    else delete document.documentElement.dataset.theme;
    onChange();
  };
  system.addEventListener("change", onChange);
  window.addEventListener("storage", syncPreference);
  window.addEventListener(themeChange, onChange);
  return () => {
    system.removeEventListener("change", onChange);
    window.removeEventListener("storage", syncPreference);
    window.removeEventListener(themeChange, onChange);
  };
}

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDark, serverSnapshot);
  const interactive = useSyncExternalStore(subscribeToHydration, clientSnapshot, serverSnapshot);
  return (
    <button type="button" className="theme-toggle" aria-label="Dark mode" aria-pressed={dark} disabled={!interactive}
      title={dark ? "Switch to light mode" : "Switch to dark mode"} onClick={() => {
        const theme = isDark() ? "light" : "dark";
        document.documentElement.dataset.theme = theme;
        try { window.localStorage.setItem(themePreferenceKey, theme); } catch { /* The current tab still changes theme. */ }
        window.dispatchEvent(new Event(themeChange));
      }}>
      <InterfaceIcon name={dark ? "sun" : "moon"} />
    </button>
  );
}
