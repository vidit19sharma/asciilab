import { act, type JSX } from "react";
import { createRoot } from "react-dom/client";
import { expect, test } from "vitest";
import { usePageMeta } from "../src/app/pageMeta.ts";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function Probe(props: { title: string }): JSX.Element {
  usePageMeta(props.title);
  return <span />;
}

function render(title: string): void {
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe title={title} />));
  act(() => root.unmount());
}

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
