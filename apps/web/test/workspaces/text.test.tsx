import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { BannerControls } from "../../src/components/BannerControls.tsx";
import { appStore, DEFAULT_SETTINGS } from "../../src/state/store.ts";
import { TextWorkspace } from "../../src/workspaces/TextWorkspace.tsx";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
const st = () => appStore.getState();
const setBanner = (patch: Partial<typeof DEFAULT_SETTINGS.banner>): void =>
  act(() => st().setSettings({ banner: { ...st().settings.banner, ...patch } }));

beforeEach(() => {
  st().resetAll();
  appStore.setState({ tab: "image", bannerCells: null });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

test("mounting TextWorkspace renders the default banner into bannerCells on the text tab", () => {
  act(() => root.render(<TextWorkspace />));
  expect(st().tab).toBe("text");
  expect(st().bannerCells?.rows).toBeGreaterThan(1);
  expect(container.querySelector("#output")?.textContent).toContain("_");
});

test("changing the banner text re-renders the cells", () => {
  act(() => root.render(<TextWorkspace />));
  const before = st().bannerCells?.cols;
  setBanner({ text: "Hi" });
  expect(st().bannerCells?.cols).toBeLessThan(before ?? 0);
});

test("unmounting TextWorkspace returns to the image tab", () => {
  act(() => root.render(<TextWorkspace />));
  act(() => root.unmount());
  root = createRoot(container);
  expect(st().tab).toBe("image");
});

test("BannerControls Reset restores the default banner", () => {
  act(() => root.render(<BannerControls />));
  setBanner({ text: "x", font: "slant", width: 33, align: "right" });
  const reset = [...container.querySelectorAll("button")].find((b) => b.textContent === "Reset");
  act(() => reset?.click());
  expect(st().settings.banner).toEqual(DEFAULT_SETTINGS.banner);
});

test("a file dropped anywhere on /text is not navigated to", () => {
  act(() => root.render(<TextWorkspace />));
  const drop = new Event("drop", { cancelable: true });
  window.dispatchEvent(drop);
  expect(drop.defaultPrevented).toBe(true);
});
