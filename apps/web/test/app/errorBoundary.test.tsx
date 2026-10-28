import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ErrorBoundary } from "../../src/app/ErrorBoundary.tsx";
import { strings } from "../../src/strings.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let failing = true;

function Child(): string {
  if (failing) throw new Error("chunk failed");
  return "loaded";
}

beforeEach(() => {
  failing = true;
  // React logs caught render errors; keep the test output clean.
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

test("a throwing child renders the chunk-failed alert with a Retry button", () => {
  act(() =>
    root.render(
      <ErrorBoundary>
        <Child />
      </ErrorBoundary>,
    ),
  );
  expect(container.querySelector('[role="alert"]')?.textContent).toBe(strings.errors.chunkFailed);
  expect(container.querySelector("button")?.textContent).toBe(strings.actions.retry);
});

test("Retry calls onRetry and re-renders the child", () => {
  const onRetry = vi.fn(() => {
    failing = false;
  });
  act(() =>
    root.render(
      <ErrorBoundary onRetry={onRetry}>
        <Child />
      </ErrorBoundary>,
    ),
  );
  act(() => container.querySelector("button")?.click());
  expect(onRetry).toHaveBeenCalledOnce();
  expect(container.textContent).toBe("loaded");
  expect(container.querySelector('[role="alert"]')).toBeNull();
});
