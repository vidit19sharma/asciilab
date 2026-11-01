import { createCellBuffer } from "@asciilab/engine";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App, TextWorkspaceSkeleton } from "../../src/app/App.tsx";
import { clear, deps } from "../../src/app/controller.ts";
import { ExportBar } from "../../src/components/ExportBar.tsx";
import { OutputPane } from "../../src/components/OutputPane.tsx";
import { NotFound } from "../../src/pages/NotFound.tsx";
import { appStore, type RuntimeState } from "../../src/state/store.ts";
import { strings } from "../../src/strings.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const realFetch = deps.fetch;
const realMatchMedia = window.matchMedia;
let host: HTMLDivElement;
let root: Root;
const mount = (ui: ReactNode): void => act(() => root.render(ui));
const mascot = (): HTMLPreElement | null => host.querySelector<HTMLPreElement>("pre[data-mascot]");
const runtime = (patch: Partial<RuntimeState>): void =>
  act(() => appStore.getState().setRuntime(patch));
const bannerText = (text: string): void =>
  act(() => {
    const { settings, setSettings } = appStore.getState();
    setSettings({ banner: { ...settings.banner, text } });
  });
/** Only `min-width` queries answer `wide`; reduced motion stays off. */
function stubWide(wide: boolean): void {
  window.matchMedia = (q: string) =>
    ({
      matches: wide && q.includes("min-width"),
      media: q,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;
}

beforeEach(() => {
  clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  deps.fetch = realFetch;
  window.matchMedia = realMatchMedia;
  runtime({ status: "idle", tab: "image", flash: null, cells: null, error: null });
  vi.useRealTimers();
});

test("image stage: a 40-col mascot while there is no art, mood from the pipeline", () => {
  mount(<OutputPane />);
  expect(mascot()?.dataset.size).toBe("40");
  expect(mascot()?.dataset.mascot).toBe("waiting");
  runtime({ status: "loading" });
  expect(mascot()?.dataset.mascot).toBe("working");
  runtime({ status: "error", error: "x" });
  expect(mascot()?.dataset.mascot).toBe("error");
  runtime({ status: "ready", error: null, cells: createCellBuffer(3, 2) });
  expect(mascot()).toBeNull();
});

test("/text placeholder: waiting while the text is empty, sleeping after 30 s", () => {
  vi.useFakeTimers();
  runtime({ tab: "text" });
  bannerText("Hi");
  mount(<OutputPane variant="banner" />);
  expect(mascot()).toBeNull();
  bannerText("");
  expect(mascot()?.dataset.mascot).toBe("waiting");
  act(() => vi.advanceTimersByTime(30_000));
  expect(mascot()?.dataset.mascot).toBe("sleeping");
});

test("the /text loading skeleton shows Glyph working", () => {
  mount(<TextWorkspaceSkeleton />);
  expect(mascot()?.dataset.mascot).toBe("working");
});

test("copy success shows done above the toast; other flashes do not", () => {
  runtime({ cells: createCellBuffer(3, 2) });
  mount(<ExportBar />);
  runtime({ flash: strings.shortcuts.pasteHint });
  expect(mascot()).toBeNull();
  runtime({ flash: strings.export.copied });
  expect(mascot()?.dataset.mascot).toBe("done");
});

test("404: 48-col idle, sleeping after 10 s", () => {
  vi.useFakeTimers();
  mount(<NotFound />);
  expect(mascot()?.dataset.size).toBe("48");
  expect(mascot()?.dataset.mascot).toBe("idle");
  act(() => vi.advanceTimersByTime(10_000));
  expect(mascot()?.dataset.mascot).toBe("sleeping");
});

const hero = (): HTMLPreElement | null =>
  host.querySelector<HTMLPreElement>('pre[data-mascot][data-size="64"]');

test("home hero carries the 64-col idle mascot on wide screens", () => {
  stubWide(true);
  window.history.replaceState(null, "", "/");
  deps.fetch = () => new Promise(() => undefined);
  mount(<App />);
  expect(hero()?.dataset.mascot).toBe("idle");
});

test("home hero is not mounted below lg, so it never takes the animation lock", () => {
  stubWide(false);
  window.history.replaceState(null, "", "/");
  deps.fetch = () => new Promise(() => undefined);
  mount(<App />);
  expect(hero()).toBeNull();
});
