import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { ShortcutsDialog } from "../../src/components/ShortcutsDialog.tsx";
import { SHORTCUT_TABLE } from "../../src/lib/shortcuts.ts";
import { appStore } from "../../src/state/store.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  appStore.getState().setRuntime({ helpOpen: false });
});

function mount(helpOpen: boolean): void {
  appStore.getState().setRuntime({ helpOpen });
  act(() => root.render(<ShortcutsDialog returnFocus={createRef<HTMLButtonElement>()} />));
}

const dialog = (): Element | null => document.querySelector('[role="dialog"]');

test("helpOpen shows a dialog listing every shortcut", () => {
  mount(true);
  const keys = [...(dialog()?.querySelectorAll("kbd") ?? [])].map((k) => k.textContent);
  expect(keys).toEqual(SHORTCUT_TABLE.map((r) => r.keys));
});

test("each shortcut is shown with its label", () => {
  mount(true);
  const labels = [...(dialog()?.querySelectorAll("dd") ?? [])].map((d) => d.textContent);
  expect(labels).toEqual(SHORTCUT_TABLE.map((r) => r.label));
});

test("helpOpen false renders no dialog", () => {
  mount(false);
  expect(dialog()).toBeNull();
});

test("the close button clears helpOpen", () => {
  mount(true);
  const close = [...(dialog()?.querySelectorAll("button") ?? [])].find(
    (b) => b.textContent === "Close",
  );
  act(() => close?.click());
  expect(appStore.getState().helpOpen).toBe(false);
});
