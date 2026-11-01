// apps/web/test/mascot/useMascotMood.test.tsx
import { act, type JSX } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { moodFor, useDozed, useMascotMood } from "../../src/mascot/useMascotMood.ts";
import { appStore, type Status } from "../../src/state/store.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  appStore.getState().setRuntime({ status: "idle", tab: "image" });
  vi.useRealTimers();
});

test.each<[Status, string]>([
  ["idle", "idle"],
  ["loading", "working"],
  ["rendering", "working"],
  ["ready", "idle"],
  ["error", "error"],
])("status %s → mood %s", (status, mood) => {
  expect(moodFor(status)).toBe(mood);
});

function MoodProbe(): JSX.Element {
  return <span>{useMascotMood()}</span>;
}

test("useMascotMood follows the image pipeline and ignores it on /text", () => {
  act(() => root.render(<MoodProbe />));
  act(() => appStore.getState().setRuntime({ status: "rendering" }));
  expect(host.textContent).toBe("working");
  act(() => appStore.getState().setRuntime({ status: "error" }));
  expect(host.textContent).toBe("error");
  act(() => appStore.getState().setRuntime({ tab: "text" }));
  expect(host.textContent).toBe("idle");
});

test("useMascotMood plays done for 900 ms after each celebration", () => {
  vi.useFakeTimers();
  act(() => root.render(<MoodProbe />));
  expect(host.textContent).toBe("idle");
  act(() => appStore.getState().setRuntime({ celebrations: appStore.getState().celebrations + 1 }));
  expect(host.textContent).toBe("done");
  act(() => {
    vi.advanceTimersByTime(899);
  });
  expect(host.textContent).toBe("done");
  act(() => {
    vi.advanceTimersByTime(1);
  });
  expect(host.textContent).toBe("idle");
});

function DozeProbe(): JSX.Element {
  return <span>{String(useDozed(1000))}</span>;
}

test("useDozed flips once the delay has passed since mount", () => {
  vi.useFakeTimers();
  act(() => root.render(<DozeProbe />));
  act(() => {
    vi.advanceTimersByTime(999);
  });
  expect(host.textContent).toBe("false");
  act(() => {
    vi.advanceTimersByTime(1);
  });
  expect(host.textContent).toBe("true");
});

test("remounting resets useDozed", () => {
  vi.useFakeTimers();
  act(() => root.render(<DozeProbe key="a" />));
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(host.textContent).toBe("true");
  act(() => root.render(<DozeProbe key="b" />));
  expect(host.textContent).toBe("false");
});
