import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { appStore, DEFAULT_SETTINGS } from "../../src/state/store.ts";
import { serializeSettings, type UrlEnv, useUrlSync } from "../../src/state/urlState.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function fakeEnv(search: string): UrlEnv & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    location: { pathname: "/", search },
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

test("useUrlSync: entering / rewrites the URL with the current settings", () => {
  window.history.replaceState(null, "", "/");
  appStore.getState().setSettings({
    ...DEFAULT_SETTINGS,
    options: { ...DEFAULT_SETTINGS.options, cols: 80 },
  });
  const env = fakeEnv("?m=braille");
  const unmount = mount(env);
  const expected = serializeSettings(appStore.getState().settings);
  expect(expected).toContain("c=80");
  expect(env.calls).toEqual([`/${expected}`]);
  unmount();
});

test("useUrlSync: a settings change rewrites after the 100 ms debounce", () => {
  window.history.replaceState(null, "", "/");
  const env = fakeEnv("");
  const unmount = mount(env);
  const s = appStore.getState().settings;
  act(() =>
    appStore.getState().setSettings({ ...s, options: { ...s.options, invert: !s.options.invert } }),
  );
  expect(env.calls).toHaveLength(1);
  vi.advanceTimersByTime(100);
  expect(env.calls).toHaveLength(2);
  expect(env.calls[1]).toBe(`/${serializeSettings(appStore.getState().settings)}`);
  unmount();
});

test("useUrlSync: off / it neither parses nor writes", () => {
  window.history.replaceState(null, "", "/text");
  const env = fakeEnv("?c=80");
  const unmount = mount(env);
  vi.advanceTimersByTime(200);
  expect(env.calls).toEqual([]);
  expect(appStore.getState().settings).toEqual(DEFAULT_SETTINGS);
  unmount();
  window.history.replaceState(null, "", "/");
});
