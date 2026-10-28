import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test } from "vitest";
import { Landing } from "../../src/pages/Landing.tsx";
import { getSamples, getShowcase } from "../../src/pages/samples.ts";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function mount(): { container: HTMLDivElement; unmount: () => void } {
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => root.render(<Landing />));
  return { container, unmount: () => act(() => root.unmount()) };
}

test("FAQ JSON-LD mirrors the rendered <details> one-to-one", () => {
  const { container, unmount } = mount();
  const summaries = [...container.querySelectorAll("details > summary")].map((s) => s.textContent);
  const ld = JSON.parse(
    container.querySelector('script[type="application/ld+json"]')?.textContent ?? "null",
  );
  expect(summaries).toHaveLength(10);
  expect(ld["@type"]).toBe("FAQPage");
  expect(ld.mainEntity.map((q: { name: string }) => q.name)).toEqual(summaries);
  unmount();
});

test("the showcase rail is a keyboard-scrollable list of five labelled engine renders", () => {
  const { container, unmount } = mount();
  const rail = container.querySelector("ul.rail");
  expect(rail?.getAttribute("tabindex")).toBe("0");
  expect(rail?.getAttribute("aria-label")).toBeTruthy();
  const tiles = [...(rail?.querySelectorAll('[role="img"]') ?? [])];
  expect(tiles).toHaveLength(5);
  for (const tile of tiles) {
    expect(tile.getAttribute("aria-label")).toMatch(/rendered in \w+ mode$/);
    expect((tile.textContent ?? "").trim().length).toBeGreaterThan(200);
  }
  // Five modes of one scene must actually differ.
  expect(new Set(tiles.map((t) => t.textContent)).size).toBe(5);
  unmount();
});

test("the colour samples are real colour output, not monochrome text", () => {
  const { container, unmount } = mount();
  const dither = container.querySelector('pre[role="img"][aria-label*="Floyd"]');
  const hues = new Set(
    [...(dither?.querySelectorAll("span[style]") ?? [])].map((s) => s.getAttribute("style")),
  );
  expect(hues.size).toBeGreaterThan(10);
  const glyph = container.querySelector('[aria-label$="Glyph mode"]');
  expect(glyph?.querySelectorAll("span[style]").length).toBeGreaterThan(10);
  unmount();
});

test("samples render once and are reused across calls", () => {
  expect(getSamples()).toBe(getSamples());
  expect(getShowcase()).toBe(getShowcase());
});
