// @vitest-environment happy-dom
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { GLYPHS } from "../../scripts/brand-glyphs.ts";
import { ACCENT, faviconSvg, INK, iconSvg, layout, TILE } from "../../scripts/brand-icons.ts";
import { writeIcons } from "../../scripts/gen-icons.ts";
import { writeOg } from "../../scripts/gen-og.ts";

const parse = (svg: string): Element =>
  new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
const fills = (root: Element): [string, string | null][] =>
  [...root.querySelectorAll("path")].map((p) => [
    p.getAttribute("d") ?? "",
    p.getAttribute("fill"),
  ]);

describe("favicon.svg: [.] on the dark tile (16 px decision, home spec §14.5)", () => {
  const root = parse(faviconSvg());

  test("is well-formed, square and titled", () => {
    expect(root.tagName).toBe("svg");
    expect(root.querySelector("parsererror")).toBeNull();
    const [, , w, h] = (root.getAttribute("viewBox") ?? "").split(" ").map(Number);
    expect(w).toBeGreaterThan(0);
    expect(w).toBe(h);
    expect(root.querySelector("title")?.textContent).toBe("asciilab");
    expect(root.querySelector("rect")?.getAttribute("fill")).toBe(TILE);
  });

  test("draws the font's brackets in ink and its dot in the accent, no a", () => {
    expect(fills(root)).toEqual([
      [GLYPHS["["].d, INK],
      [GLYPHS["."].d, ACCENT],
      [GLYPHS["]"].d, INK],
    ]);
  });

  test("the committed public/favicon.svg is exactly what the builder makes", () => {
    const file = readFileSync(join(import.meta.dirname, "../../public/favicon.svg"), "utf8");
    expect(file).toBe(`${faviconSvg()}\n`);
  });
});

describe("the full [a.] icon (favicon-32.png, apple-touch-icon.png)", () => {
  test("draws [ a . ] in order, only the dot in the accent", () => {
    expect(fills(parse(iconSvg()))).toEqual([
      [GLYPHS["["].d, INK],
      [GLYPHS.a.d, INK],
      [GLYPHS["."].d, ACCENT],
      [GLYPHS["]"].d, INK],
    ]);
  });

  test("is spaced like the live mark: the origins the index.css margins produce", () => {
    const css = readFileSync(join(import.meta.dirname, "../../src/index.css"), "utf8");
    const margins = [1, 2, 3].map((n) => {
      const rule = new RegExp(
        `\\.brand-mark > :nth-child\\(${n}\\) \\{\\s*margin-inline-end: (-[\\d.]+)em`,
      );
      return Number(css.match(rule)?.[1]);
    });
    let x = 0;
    const live = [0, ...margins.map((m) => (x += 600 + m * 1000))];
    const icon = layout(["[", "a", ".", "]"]).map((g) => g.x);
    for (const [i, origin] of icon.entries())
      expect(Math.abs(origin - (live[i] ?? 0))).toBeLessThan(1);
  });
});

// The PNGs are Chromium rasters, so they are byte-stable only on the OS that made them: macOS
// renders text and edges differently from Linux, and CI runs unit tests before installing browsers.
describe.skipIf(process.platform !== "darwin")("the committed brand PNGs", () => {
  test("regenerating every brand asset reproduces public/ byte for byte", async () => {
    const dir = mkdtempSync(join(tmpdir(), "asciilab-brand-"));
    try {
      await Promise.all([writeIcons(dir), writeOg(dir)]);
      const files = readdirSync(dir).sort();
      expect(files).toEqual(["apple-touch-icon.png", "favicon-32.png", "favicon.svg", "og.png"]);
      for (const file of files) {
        const fresh = readFileSync(join(dir, file));
        const committed = readFileSync(join(import.meta.dirname, "../../public", file));
        expect(
          fresh.equals(committed),
          `public/${file} is stale: pnpm -C apps/web gen:icons && pnpm -C apps/web gen:og`,
        ).toBe(true);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
