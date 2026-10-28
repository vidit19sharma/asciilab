import { act, type JSX } from "react";
import { createRoot } from "react-dom/client";
import { expect, test } from "vitest";
import { usePageMeta } from "../src/app/pageMeta.ts";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function Probe(props: { title: string; indexable: boolean }): JSX.Element {
  usePageMeta(props.title, props.indexable);
  return <span />;
}

function render(title: string, indexable = true): void {
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe title={title} indexable={indexable} />));
  act(() => root.unmount());
}

const canonical = (): HTMLLinkElement | null =>
  document.head.querySelector('link[rel="canonical"]');
const robots = (): HTMLMetaElement | null => document.head.querySelector('meta[name="robots"]');

test("not-indexable page drops canonical and adds noindex; next page restores", () => {
  window.history.replaceState(null, "", "/nope");
  render("Page not found", false);
  expect(canonical()).toBeNull();
  expect(robots()?.content).toBe("noindex");

  window.history.replaceState(null, "", "/about");
  render("About");
  expect(robots()).toBeNull();
  expect(canonical()?.getAttribute("href")).toBe(`${import.meta.env.VITE_SITE_URL}/about`);
  canonical()?.remove();
});

test("sets suffixed title and canonical href for the current path", () => {
  const link = document.createElement("link");
  link.rel = "canonical";
  document.head.appendChild(link);
  window.history.replaceState(null, "", "/privacy");
  render("Privacy");
  expect(document.title).toBe("Privacy — asciilab");
  expect(link.getAttribute("href")).toBe(`${import.meta.env.VITE_SITE_URL}/privacy`);
  link.remove();
});

test("bare asciilab title is not suffixed", () => {
  render("asciilab");
  expect(document.title).toBe("asciilab");
});
