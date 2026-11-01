import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { Route } from "../../src/app/router.ts";
import { useShortcuts } from "../../src/app/useShortcuts.ts";
import { appStore, DEFAULT_SETTINGS } from "../../src/state/store.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

function Probe(props: { route: Route }): null {
  useShortcuts(props.route);
  return null;
}

const mount = (route: Route): void => act(() => root.render(createElement(Probe, { route })));
const press = (key: string): void => {
  window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
};

beforeEach(() => {
  appStore.getState().resetAll();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  appStore.getState().resetAll();
});

test("render shortcuts on /text leave the image settings alone", () => {
  mount({ kind: "text" });
  for (const key of ["2", "]", "i"]) press(key);
  expect(appStore.getState().settings.options).toEqual(DEFAULT_SETTINGS.options);
});

test("render shortcuts on / change the image settings", () => {
  mount({ kind: "image" });
  press("2");
  expect(appStore.getState().settings.options.mode).toBe("edge");
});

test("R on / resets render settings but keeps banner, font and font size", () => {
  const s = appStore.getState();
  s.setSettings({
    font: "courier",
    fontSize: 16,
    banner: { ...DEFAULT_SETTINGS.banner, text: "hello" },
    aspectAuto: false,
    options: { ...DEFAULT_SETTINGS.options, mode: "braille", cols: 60, invert: true },
  });
  mount({ kind: "image" });
  press("r");
  const after = appStore.getState().settings;
  expect(after.options).toEqual(DEFAULT_SETTINGS.options);
  expect(after.aspectAuto).toBe(DEFAULT_SETTINGS.aspectAuto);
  expect(after.banner.text).toBe("hello");
  expect(after.font).toBe("courier");
  expect(after.fontSize).toBe(16);
});

test("on the home page only ? works", () => {
  mount({ kind: "home" });
  press("2");
  expect(appStore.getState().settings.options.mode).toBe(DEFAULT_SETTINGS.options.mode);
  press("?");
  expect(appStore.getState().helpOpen).toBe(true);
});
