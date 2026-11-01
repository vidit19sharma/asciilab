import { useSyncExternalStore } from "react";

export type ThemePref = "system" | "dark" | "light";
export type ResolvedTheme = "dark" | "light";

const KEY = "asciilab.theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function isThemePref(v: string | null): v is ThemePref {
  return v === "system" || v === "dark" || v === "light";
}

export function readThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return isThemePref(v) ? v : "system";
  } catch {
    return "system";
  }
}

export function writeThemePref(p: ThemePref): void {
  try {
    localStorage.setItem(KEY, p);
  } catch {
    // storage unavailable (private mode / disabled): preference lives for this page only
  }
}

export function resolveTheme(p: ThemePref, systemDark: boolean): ResolvedTheme {
  switch (p) {
    case "dark":
    case "light":
      return p;
    case "system":
      return systemDark ? "dark" : "light";
  }
}

function systemDark(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(DARK_QUERY).matches;
}

/** The theme on <html> right now (set before first paint by index.html's inline script). */
export function currentTheme(): ResolvedTheme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function applyTheme(p: ThemePref): void {
  document.documentElement.dataset.theme = resolveTheme(p, systemDark());
}

let current: { pref: ThemePref; resolved: ResolvedTheme } | undefined;
const listeners = new Set<() => void>();

function snapshot(): { pref: ThemePref; resolved: ResolvedTheme } {
  const pref = readThemePref();
  const resolved = resolveTheme(pref, systemDark());
  if (current?.pref !== pref || current.resolved !== resolved) current = { pref, resolved };
  return current;
}

function notify(): void {
  applyTheme(readThemePref());
  for (const cb of listeners) cb();
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  const mq = typeof window.matchMedia === "function" ? window.matchMedia(DARK_QUERY) : undefined;
  mq?.addEventListener("change", notify);
  return () => {
    listeners.delete(cb);
    mq?.removeEventListener("change", notify);
  };
}

/** A user switch cross-fades via a view transition where supported (index.css sets the timing). */
export function setPref(p: ThemePref): void {
  writeThemePref(p);
  if (typeof document.startViewTransition === "function") document.startViewTransition(notify);
  else notify();
}

export function useTheme(): {
  pref: ThemePref;
  resolved: ResolvedTheme;
  setPref: (p: ThemePref) => void;
} {
  const s = useSyncExternalStore(subscribe, snapshot, snapshot);
  return { pref: s.pref, resolved: s.resolved, setPref };
}
