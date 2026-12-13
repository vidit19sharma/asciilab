import { createCellBuffer } from "@asciilab/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { ExportBar } from "../../src/components/ExportBar.tsx";
import { animateDeps } from "../../src/components/GifExport.tsx";
import { appStore } from "../../src/state/store.ts";
import { strings } from "../../src/strings.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const real = { ...animateDeps };
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  animateDeps.hasSource = () => false;
  appStore.getState().setRuntime({ cells: null, flash: null });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Object.assign(animateDeps, real);
  appStore.getState().setRuntime({ cells: null, flash: null });
});

const gifButton = (): HTMLButtonElement | null =>
  host.querySelector<HTMLButtonElement>(`button[aria-label="${strings.export.gif}"]`);
const downloadTrigger = (): HTMLButtonElement | null =>
  host.querySelector<HTMLButtonElement>("#download-trigger");

function art(): void {
  const cells = createCellBuffer(30, 10);
  cells.glyphs.fill(0x23);
  act(() => appStore.getState().setRuntime({ cells }));
}

test("Animated GIF sits immediately left of Download and waits for art like the others", () => {
  act(() => root.render(<ExportBar />));
  expect(gifButton()?.disabled).toBe(true);
  expect(gifButton()?.nextElementSibling?.contains(downloadTrigger())).toBe(true);
  art();
  expect(gifButton()?.disabled).toBe(false);
});

test("docked (phones): the button joins the dock, immediately left of Download", () => {
  art();
  act(() => root.render(<ExportBar docked dock={<button type="button">Adjust</button>} />));
  const dock = host.querySelector(".export-dock");
  expect(dock?.contains(gifButton())).toBe(true);
  expect(gifButton()?.nextElementSibling?.contains(downloadTrigger())).toBe(true);
});

test("the button and Download → .gif reveal the Animate section; no dialog", () => {
  art();
  act(() => root.render(<ExportBar />));
  const before = appStore.getState().animateRequest;
  act(() => gifButton()?.click());
  act(() => downloadTrigger()?.click());
  const gifItem = [...host.querySelectorAll<HTMLButtonElement>("[role='menuitem']")].find(
    (b) => b.textContent === ".gif",
  );
  act(() => gifItem?.click());
  expect(appStore.getState().animateRequest).toBe(before + 2);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(gifButton()?.hasAttribute("aria-haspopup")).toBe(false);
});

test("docked: the dock steps aside (data-away + inert) while the Animate section is on screen", () => {
  art();
  act(() => root.render(<ExportBar docked dock={<button type="button">Adjust</button>} />));
  const dock = (): Element | null => host.querySelector(".export-dock");
  expect([dock()?.hasAttribute("data-away"), dock()?.hasAttribute("inert")]).toEqual([
    false,
    false,
  ]);
  act(() => appStore.getState().setRuntime({ animateInView: true }));
  expect([dock()?.hasAttribute("data-away"), dock()?.hasAttribute("inert")]).toEqual([true, true]);
  act(() => appStore.getState().setRuntime({ animateInView: false }));
  expect([dock()?.hasAttribute("data-away"), dock()?.hasAttribute("inert")]).toEqual([
    false,
    false,
  ]);
});
