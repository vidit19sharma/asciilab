import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { INSPECTOR_KEY, readInspector, writeInspector } from "../../src/state/inspector.ts";
import { appStore } from "../../src/state/store.ts";

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

test("readInspector: missing or garbage → simple; 'pro' → pro", () => {
  expect(readInspector()).toBe("simple");
  localStorage.setItem(INSPECTOR_KEY, "expert");
  expect(readInspector()).toBe("simple");
  localStorage.setItem(INSPECTOR_KEY, "pro");
  expect(readInspector()).toBe("pro");
});

test("readInspector: storage that throws → simple; writeInspector does not throw", () => {
  const denied = (): never => {
    throw new Error("denied");
  };
  vi.stubGlobal("localStorage", { getItem: denied, setItem: denied });
  expect(readInspector()).toBe("simple");
  expect(() => writeInspector("pro")).not.toThrow();
});

test("setInspector updates the store and writes asciilab.inspector", () => {
  appStore.getState().setInspector("pro");
  expect(appStore.getState().inspector).toBe("pro");
  expect(localStorage.getItem("asciilab.inspector")).toBe("pro");
  appStore.getState().setInspector("simple");
  expect(localStorage.getItem("asciilab.inspector")).toBe("simple");
});

test("resetAll leaves the inspector view unchanged", () => {
  appStore.getState().setInspector("pro");
  appStore.getState().resetAll();
  expect(appStore.getState().inspector).toBe("pro");
  appStore.getState().setInspector("simple");
});
