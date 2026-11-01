import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { INSPECTOR_KEY } from "../../src/state/inspector.ts";
import { appStore, DEFAULT_SETTINGS, DEMO_LOOK } from "../../src/state/store.ts";
import { serializeSettings, type UrlEnv, useUrlSync } from "../../src/state/urlState.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function fakeEnv(search: string): UrlEnv & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    location: { pathname: "/convert", search },
    history: {
      replaceState: (_d: unknown, _t: string, url?: string | URL | null) => calls.push(String(url)),
    },
  };
}

function Probe({ env }: { env: UrlEnv }): null {
  useUrlSync(env);
  return null;
}

function mount(env: UrlEnv): () => void {
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe env={env} />));
  return () => act(() => root.unmount());
}

beforeEach(() => {
  vi.useFakeTimers();
  appStore.getState().setSettings(DEFAULT_SETTINGS);
});
afterEach(() => vi.useRealTimers());

test("useUrlSync: entering /convert rewrites the URL with the current settings", () => {
  window.history.replaceState(null, "", "/convert");
  appStore.getState().setSettings({
    ...DEFAULT_SETTINGS,
    options: { ...DEFAULT_SETTINGS.options, cols: 80 },
  });
  const env = fakeEnv("?m=braille");
  const unmount = mount(env);
  const expected = serializeSettings(appStore.getState().settings);
  expect(expected).toContain("c=80");
  expect(env.calls).toEqual([`/convert${expected}`]);
  unmount();
});

test("useUrlSync: a settings change rewrites after the 100 ms debounce", () => {
  window.history.replaceState(null, "", "/convert");
  const env = fakeEnv("");
  const unmount = mount(env);
  const s = appStore.getState().settings;
  act(() =>
    appStore.getState().setSettings({ ...s, options: { ...s.options, invert: !s.options.invert } }),
  );
  expect(env.calls).toHaveLength(1);
  vi.advanceTimersByTime(100);
  expect(env.calls).toHaveLength(2);
  expect(env.calls[1]).toBe(`/convert${serializeSettings(appStore.getState().settings)}`);
  unmount();
});

const demoLook = (): void =>
  act(() => {
    appStore.getState().setOptions(DEMO_LOOK);
    appStore.getState().setRuntime({ demoLook: true, demoBackground: true });
  });

test("useUrlSync: the demo's starting look never reaches the URL", () => {
  const env = fakeEnv("");
  const unmount = mount(env);
  demoLook();
  vi.advanceTimersByTime(100);
  expect(env.calls.at(-1)).toBe("/convert");
  appStore.getState().setRuntime({ demoLook: false });
  unmount();
});

test("useUrlSync: demo → Invert off → URL `/convert`; Invert on again → `/convert?i=1`", () => {
  const env = fakeEnv("");
  const unmount = mount(env);
  demoLook();
  act(() => appStore.getState().setOptions({ invert: false }));
  vi.advanceTimersByTime(100);
  expect(env.calls.at(-1)).toBe("/convert");
  act(() => appStore.getState().setOptions({ invert: true }));
  vi.advanceTimersByTime(100);
  expect(env.calls.at(-1)).toBe("/convert?i=1");
  appStore.getState().setRuntime({ demoBackground: false });
  unmount();
});

test("useUrlSync: demo → Light is written with the demo's invert", () => {
  const env = fakeEnv("");
  const unmount = mount(env);
  demoLook();
  act(() => appStore.getState().setOptions({ background: "light" }));
  vi.advanceTimersByTime(100);
  expect(env.calls.at(-1)).toBe("/convert?i=1&bg=light");
  unmount();
});

test("useUrlSync: the same look set by the user is written", () => {
  const env = fakeEnv("");
  const unmount = mount(env);
  act(() => appStore.getState().setOptions(DEMO_LOOK));
  vi.advanceTimersByTime(100);
  expect(env.calls.at(-1)).toBe("/convert?i=1&bg=transparent");
  unmount();
});

test("useUrlSync: off /convert it neither parses nor writes", () => {
  window.history.replaceState(null, "", "/text");
  const env = fakeEnv("?c=80");
  const unmount = mount(env);
  vi.advanceTimersByTime(200);
  expect(env.calls).toEqual([]);
  expect(appStore.getState().settings).toEqual(DEFAULT_SETTINGS);
  unmount();
  window.history.replaceState(null, "", "/convert");
});

test("useUrlSync: a Pro-only link forces Pro for the session without persisting", () => {
  window.history.replaceState(null, "", "/convert");
  localStorage.clear();
  appStore.getState().setRuntime({ inspector: "simple" });
  const unmount = mount(fakeEnv("?b=0.3"));
  expect(appStore.getState().inspector).toBe("pro");
  expect(localStorage.getItem(INSPECTOR_KEY)).toBeNull();
  unmount();
});

test("useUrlSync: a Simple link keeps the current view", () => {
  window.history.replaceState(null, "", "/convert");
  appStore.getState().setRuntime({ inspector: "simple" });
  const unmount = mount(fakeEnv("?m=braille&d=atkinson"));
  expect(appStore.getState().inspector).toBe("simple");
  unmount();
});

test("useUrlSync: entering /convert with no query never forces Pro (in-app navigation)", () => {
  window.history.replaceState(null, "", "/convert");
  const s = appStore.getState().settings;
  appStore.getState().setSettings({ ...s, options: { ...s.options, gamma: 2 } });
  appStore.getState().setRuntime({ inspector: "simple" });
  const unmount = mount(fakeEnv(""));
  expect(appStore.getState().inspector).toBe("simple");
  unmount();
});
