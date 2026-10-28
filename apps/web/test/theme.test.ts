import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readThemePref, resolveTheme, setPref, writeThemePref } from "../src/app/theme.ts";

beforeEach(() => localStorage.clear());

test("resolveTheme honors explicit prefs and follows system otherwise", () => {
  expect(resolveTheme("dark", false)).toBe("dark");
  expect(resolveTheme("light", true)).toBe("light");
  expect(resolveTheme("system", true)).toBe("dark");
  expect(resolveTheme("system", false)).toBe("light");
});

test("readThemePref defaults to system when unset or invalid", () => {
  expect(readThemePref()).toBe("system");
  localStorage.setItem("asciilab.theme", "neon");
  expect(readThemePref()).toBe("system");
});

test("writeThemePref round-trips through readThemePref", () => {
  writeThemePref("light");
  expect(readThemePref()).toBe("light");
  expect(localStorage.getItem("asciilab.theme")).toBe("light");
});

afterEach(() => {
  Reflect.deleteProperty(document, "startViewTransition");
});

test("setPref applies the theme inside a view transition when the browser has one", () => {
  const spy = vi.fn((cb: () => void) => cb());
  Object.defineProperty(document, "startViewTransition", { value: spy, configurable: true });
  setPref("light");
  expect(spy).toHaveBeenCalledTimes(1);
  expect(document.documentElement.dataset.theme).toBe("light");
});

test("setPref still applies the theme without view transitions", () => {
  expect("startViewTransition" in document).toBe(false);
  setPref("dark");
  expect(document.documentElement.dataset.theme).toBe("dark");
  setPref("light");
  expect(document.documentElement.dataset.theme).toBe("light");
});
