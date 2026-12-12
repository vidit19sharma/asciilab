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

/** What assistive tech reads: the text outside `aria-hidden` subtrees. */
function spokenText(el: Element): string {
  const copy = el.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return copy.textContent ?? "";
}

test("renders the [a.] asciilab lockup and image workspace at /convert", () => {
  window.history.replaceState(null, "", "/convert");
  deps.fetch = () => new Promise(() => undefined);
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => root.render(<App />));
  const home = container.querySelector("header a");
  expect(home?.getAttribute("href")).toBe("/");
  expect(home?.querySelector(".brand-mark")?.textContent).toBe("[a.]");
  expect(spokenText(home as Element)).toBe("asciilab");
  expect(container.querySelector('[data-mount="image-workspace"]')).not.toBeNull();
  act(() => root.unmount());
});

test("/convert leads its h1 with the static [a.] mark; /text keeps a plain h1", () => {
  deps.fetch = () => new Promise(() => undefined);
  const container = document.createElement("div");
  const root = createRoot(container);
  window.history.replaceState(null, "", "/convert");
  act(() => root.render(<App />));
  const mark = container.querySelector("main .hero-mark");
  expect(mark?.textContent).toBe("[a.]");
  expect(mark?.hasAttribute("data-animated")).toBe(false);
  expect(mark?.nextElementSibling).toBe(container.querySelector("main h1"));
  act(() => root.unmount());

  window.history.replaceState(null, "", "/text");
  const text = createRoot(container);
  act(() => text.render(<App />));
  expect(container.querySelector("main h1")).not.toBeNull();
  expect(container.querySelector("main .hero-mark")).toBeNull();
  act(() => text.unmount());
});

test("the header privacy dot is hidden below md (the footer keeps the link)", () => {
  window.history.replaceState(null, "", "/convert");
  deps.fetch = () => new Promise(() => undefined);
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => root.render(<App />));
  const privacy = container.querySelector<HTMLAnchorElement>('header a[href="/privacy"]');
  expect(privacy?.classList.contains("hidden")).toBe(true);
  expect(privacy?.classList.contains("md:inline-flex")).toBe(true);
  expect(container.querySelector('footer a[href="/privacy"]')).not.toBeNull();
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
