import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import { App } from "../src/app/App.tsx";
import { deps } from "../src/app/controller.ts";
import { strings } from "../src/strings.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test("renders the wordmark and image workspace at /convert", () => {
  window.history.replaceState(null, "", "/convert");
  deps.fetch = () => new Promise(() => undefined);
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => root.render(<App />));
  expect(container.querySelector("header a")?.textContent).toBe("asciilab.");
  expect(container.querySelector('[data-mount="image-workspace"]')).not.toBeNull();
  act(() => root.unmount());
});

test("/ renders the home page from its own chunk, without the converter", async () => {
  window.history.replaceState(null, "", "/");
  const container = document.createElement("div");
  const root = createRoot(container);
  await act(async () => root.render(<App />));
  await act(async () => {
    await vi.dynamicImportSettled();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(container.querySelector("h1")?.textContent).toBe(strings.home.h1);
  expect(container.querySelector('[data-mount="image-workspace"]')).toBeNull();
  act(() => root.unmount());
});
