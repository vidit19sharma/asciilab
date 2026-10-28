import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../../src/app/App.tsx";

// The TextWorkspace chunk never arrives: App must hold the skeleton, not a blank region.
vi.mock("../../src/workspaces/TextWorkspace.tsx", () => new Promise<never>(() => undefined));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  history.pushState(null, "", "/text");
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  history.pushState(null, "", "/");
});

test("/text shows a busy layout skeleton while the workspace chunk is pending", async () => {
  await act(async () => root.render(<App />));
  const skeleton = container.querySelector('[data-testid="text-skeleton"]');
  expect(skeleton?.getAttribute("role")).toBe("status");
  expect(skeleton?.getAttribute("aria-busy")).toBe("true");
  expect(skeleton?.className).toContain("lg:grid-cols-[minmax(0,1fr)_340px]");
  expect(skeleton?.querySelector(".stage")?.className).toContain("min-h-[18rem]");
});
