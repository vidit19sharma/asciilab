import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test } from "vitest";
import { App } from "../src/app/App.tsx";
import { deps } from "../src/app/controller.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test("renders the wordmark and image workspace at /", () => {
  window.history.replaceState(null, "", "/");
  deps.fetch = () => new Promise(() => undefined);
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => root.render(<App />));
  expect(container.querySelector("header a")?.textContent).toBe("asciilab.");
  expect(container.querySelector('[data-mount="image-workspace"]')).not.toBeNull();
  act(() => root.unmount());
});
