import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { HomeHero } from "../../../src/pages/home/HomeHero.tsx";
import type { HomeRenders } from "../../../src/pages/home/useHomeRenders.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const base: HomeRenders = { src: "/demo/1.png", aspect: null, hero: null, modes: {} };

function mount(renders: HomeRenders): void {
  act(() => root.render(<HomeHero renders={renders} imgRef={createRef()} reduced={true} />));
}
const art = (): HTMLElement | null => host.querySelector<HTMLElement>(".hero-art");

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

test("before the render: the LCP image only, no clip marker, square box", () => {
  mount(base);
  const img = host.querySelector("img");
  expect(img?.getAttribute("src")).toBe("/demo/1.png");
  expect(img?.getAttribute("fetchpriority")).toBe("high");
  expect(art()?.querySelector("pre")).toBeNull();
  expect(art()?.hasAttribute("data-art")).toBe(false);
  expect(art()?.style.getPropertyValue("--ar")).toBe("1");
});

test("after the render: a hidden <pre>, the clip marker and its grid width", () => {
  mount({ ...base, aspect: 0.75, hero: "ab c\nd   " });
  expect(art()?.querySelector("pre")?.getAttribute("aria-hidden")).toBe("true");
  expect(art()?.hasAttribute("data-art")).toBe(true);
  expect(art()?.style.getPropertyValue("--cols")).toBe("4");
  expect(art()?.style.getPropertyValue("--ar")).toBe("0.75");
});

test("the [a.] mark leads the intro, before the eyebrow and the h1", () => {
  mount(base);
  const mark = host.querySelector(".brand-mark");
  expect(mark?.classList.contains("hero-mark")).toBe(true);
  expect(mark?.hasAttribute("data-animated")).toBe(true);
  expect(mark?.getAttribute("aria-hidden")).toBe("true");
  expect(mark?.textContent).toBe("[a.]");
  const intro = [...host.querySelectorAll(".brand-mark, p, h1")];
  expect(intro.slice(0, 3).map((e) => e.tagName)).toEqual(["SPAN", "P", "H1"]);
});

test("both CTAs are links, the converter first", () => {
  mount(base);
  const hrefs = [...host.querySelectorAll("a")].map((a) => a.getAttribute("href"));
  expect(hrefs).toEqual(["/convert", "/text"]);
});
