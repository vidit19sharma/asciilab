import { beforeEach, expect, test } from "vitest";
import { readThemePref, resolveTheme, writeThemePref } from "../src/app/theme.ts";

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
