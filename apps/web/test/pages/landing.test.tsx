import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test } from "vitest";
import { Landing } from "../../src/pages/Landing.tsx";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test("FAQ JSON-LD mirrors the rendered <details> one-to-one", () => {
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => root.render(<Landing />));
  const summaries = [...container.querySelectorAll("details > summary")].map((s) => s.textContent);
  const ld = JSON.parse(
    container.querySelector('script[type="application/ld+json"]')?.textContent ?? "null",
  );
  expect(summaries).toHaveLength(10);
  expect(ld["@type"]).toBe("FAQPage");
  expect(ld.mainEntity.map((q: { name: string }) => q.name)).toEqual(summaries);
  act(() => root.unmount());
});

test("feature samples are non-empty engine renders", () => {
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => root.render(<Landing />));
  const pres = [...container.querySelectorAll("pre")];
  expect(pres).toHaveLength(3);
  for (const pre of pres) expect((pre.textContent ?? "").trim().length).toBeGreaterThan(50);
  act(() => root.unmount());
});
