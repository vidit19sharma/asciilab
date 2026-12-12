import { createCellBuffer } from "@asciilab/engine";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ExportBar } from "../../src/components/ExportBar.tsx";
import { gifDialogDeps } from "../../src/components/GifDialog.tsx";
import { appStore } from "../../src/state/store.ts";
import { strings } from "../../src/strings.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const real = { ...gifDialogDeps };
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  gifDialogDeps.hasSource = () => false;
  appStore.getState().setRuntime({ cells: null, flash: null });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Object.assign(gifDialogDeps, real);
  appStore.getState().setRuntime({ cells: null, flash: null });
});

const gifButton = (): HTMLButtonElement | null =>
  host.querySelector<HTMLButtonElement>(`button[aria-label="${strings.export.gif}"]`);
const downloadTrigger = (): HTMLButtonElement | null =>
  host.querySelector<HTMLButtonElement>("#download-trigger");
const dialog = (): HTMLElement | null => document.querySelector<HTMLElement>('[role="dialog"]');
const dialogName = (): string | null | undefined =>
  document.getElementById(dialog()?.getAttribute("aria-labelledby") ?? "")?.textContent;

/** Lets the lazy dialog chunk resolve and Radix's deferred focus moves run. */
async function settle(): Promise<void> {
  await act(async () => {
    await vi.dynamicImportSettled();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function art(): void {
  const cells = createCellBuffer(30, 10);
  cells.glyphs.fill(0x23);
  act(() => appStore.getState().setRuntime({ cells }));
}

async function pressEscape(): Promise<void> {
  act(() => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
  });
  await settle();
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

test("the button opens the Animated GIF dialog; Escape returns focus to the button", async () => {
  art();
  act(() => root.render(<ExportBar />));
  const button = gifButton();
  button?.focus();
  act(() => button?.click());
  await settle();
  expect(dialogName()).toBe("Animated GIF");
  await pressEscape();
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(button);
});

test("Download → .gif opens the same dialog and returns focus to Download", async () => {
  art();
  act(() => root.render(<ExportBar />));
  act(() => downloadTrigger()?.click());
  const gifItem = [...host.querySelectorAll<HTMLButtonElement>("[role='menuitem']")].find(
    (b) => b.textContent === ".gif",
  );
  act(() => gifItem?.click());
  await settle();
  expect(dialogName()).toBe("Animated GIF");
  expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
  await pressEscape();
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(downloadTrigger());
});
