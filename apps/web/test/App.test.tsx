import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test } from "vitest";
import { App } from "../src/App.tsx";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test("renders the asciilab heading", () => {
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => root.render(<App />));
  expect(container.querySelector("h1")?.textContent).toBe("asciilab");
  act(() => root.unmount());
});
