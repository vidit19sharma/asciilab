import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { StatusLine } from "../../src/components/StatusLine.tsx";
import { appStore, type RuntimeState } from "../../src/state/store.ts";
import { strings } from "../../src/strings.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

const NOTICE = "Downscaled from 5000×100";
const ERROR = strings.errors.decode("corrupt.png");

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  appStore.getState().setRuntime({ tab: "image", status: "idle", notice: null, error: null });
});

function mount(tab: RuntimeState["tab"]): void {
  appStore.getState().setRuntime({ tab, status: "rendering", notice: NOTICE, error: ERROR });
  act(() => root.render(<StatusLine />));
}

const statusText = (): string =>
  container.querySelector('[data-testid="status"]')?.textContent ?? "";
const alertText = (): string => container.querySelector('[role="alert"]')?.textContent ?? "";

test("image-tab status, notice and error stay off the text tab", () => {
  mount("text");
  expect(statusText()).not.toContain(strings.status.rendering);
  expect(statusText()).not.toContain(NOTICE);
  expect(container.querySelector('[role="alert"]')).toBeNull();
});

test("the image tab shows its status, notice and error", () => {
  mount("image");
  expect(statusText()).toContain(strings.status.rendering);
  expect(statusText()).toContain(NOTICE);
  expect(alertText()).toBe(ERROR);
});
