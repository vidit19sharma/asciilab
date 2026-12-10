// apps/web/test/mascot/footer.test.tsx
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { Footer } from "../../src/app/Footer.tsx";
import { GLYPH_MARK } from "../../src/mascot/frames.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const mount = (ui: ReactNode): void => act(() => root.render(ui));

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

test("the footer's home link is the [a.] asciilab lockup, no trailing dot", () => {
  mount(<Footer />);
  const home = host.querySelector('a[href="/"]');
  const mark = home?.querySelector(".brand-mark");
  expect(mark?.textContent).toBe("[a.]");
  expect(home?.textContent).toBe("[a.]asciilab");
});

test("the footer signs off with the typographic mark", () => {
  mount(<Footer />);
  const mark = host.querySelector<HTMLPreElement>("pre.mascot-mark");
  expect(mark?.getAttribute("aria-hidden")).toBe("true");
  expect(mark?.textContent).toBe(GLYPH_MARK);
});
