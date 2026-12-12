import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { BrandMark } from "../../src/brand/BrandMark.tsx";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

test("[a.] is four decorative spans in order, the dot in the accent", () => {
  act(() => root.render(<BrandMark />));
  const mark = host.firstElementChild;
  expect(mark?.className).toBe("brand-mark");
  expect(mark?.getAttribute("aria-hidden")).toBe("true");
  const glyphs = [...(mark?.children ?? [])];
  expect(glyphs.map((g) => [g.tagName, g.textContent])).toEqual([
    ["SPAN", "["],
    ["SPAN", "a"],
    ["SPAN", "."],
    ["SPAN", "]"],
  ]);
  expect(glyphs.filter((g) => g.classList.contains("text-accent"))).toEqual([glyphs[2]]);
});

test("a placement adds its own class beside brand-mark", () => {
  act(() => root.render(<BrandMark className="hero-mark" />));
  expect(host.firstElementChild?.className).toBe("brand-mark hero-mark");
});

test("the mark is static unless its placement opts in to the type-in", () => {
  act(() => root.render(<BrandMark className="hero-mark" />));
  expect(host.firstElementChild?.hasAttribute("data-animated")).toBe(false);
  act(() => root.render(<BrandMark className="hero-mark" animated />));
  expect(host.firstElementChild?.getAttribute("data-animated")).toBe("");
});
