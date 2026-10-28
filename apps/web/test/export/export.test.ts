import { afterEach, describe, expect, test, vi } from "vitest";
import { copyHtml, copyText } from "../../src/export/clipboard.ts";
import { exportBaseName, exportFileName } from "../../src/export/filename.ts";
import { documentStyle, wrapHtmlDocument } from "../../src/export/html.ts";
import { decidePngExport, planRaster } from "../../src/export/rasterize.ts";

const metrics = { cellW: 7.2, cellH: 14.4 };

describe("planRaster", () => {
  test("120×40 at 4× fits without clamping", () => {
    expect(planRaster(120, 40, metrics, 4)).toMatchObject({
      width: 3456,
      height: 2304,
      scale: 4,
      clamped: false,
    });
  });

  test("side limit: 600×10 at 4× (17 280 px wide) clamps to 2×", () => {
    expect(planRaster(600, 10, metrics, 4)).toMatchObject({ width: 8640, scale: 2, clamped: true });
  });

  test("area limit: 400×100 at 4× clamps to 2× (5760×2880 = 16.6 MP)", () => {
    expect(planRaster(400, 100, metrics, 4)).toMatchObject({
      width: 5760,
      height: 2880,
      scale: 2,
      clamped: true,
    });
  });

  test("400×400 at 4× falls through both limits to 1×", () => {
    expect(planRaster(400, 400, metrics, 4)).toMatchObject({ scale: 1, clamped: true });
  });

  test("400×9990 at 1× exceeds the side limit with nothing smaller: tooLarge", () => {
    expect(planRaster(400, 9990, metrics, 1)).toMatchObject({ tooLarge: true, clamped: true });
  });

  test("a frame that fits at the requested scale is not tooLarge", () => {
    expect(planRaster(120, 40, metrics, 1)).toMatchObject({ tooLarge: false, clamped: false });
  });
});

describe("decidePngExport", () => {
  test("ok / clamped / tooLarge", () => {
    expect(decidePngExport(planRaster(120, 40, metrics, 4))).toEqual({ kind: "ok" });
    expect(decidePngExport(planRaster(600, 10, metrics, 4))).toEqual({ kind: "clamped", scale: 2 });
    expect(decidePngExport(planRaster(400, 9990, metrics, 4))).toEqual({ kind: "tooLarge" });
  });
});

describe("filenames", () => {
  test("sanitises the source name and drops the extension", () => {
    expect(exportBaseName("My Photo (1).JPG")).toBe("my-photo-1");
  });

  test("falls back to asciilab without a source", () => {
    expect(exportBaseName(null)).toBe("asciilab");
    expect(exportFileName(exportBaseName(null), "png")).toBe("asciilab-asciilab.png");
  });
});

test("wrapHtmlDocument is a UTF-8 document carrying the fragment and background", () => {
  const doc = wrapHtmlDocument(
    '<pre class="asciilab">x</pre>',
    documentStyle("light", "monospace"),
  );
  expect(doc).toContain('<meta charset="utf-8">');
  expect(doc).toContain('<pre class="asciilab">x</pre>');
  expect(doc).toContain("background:#fff");
  expect(doc).toContain("line-height:1.2;");
});

describe("clipboard", () => {
  afterEach(() => vi.unstubAllGlobals());

  test("copyText reports denied when writeText rejects", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: () => Promise.reject(new Error("no")) } });
    expect(await copyText("x")).toBe("denied");
  });

  test("copyHtml falls back to writeText(plain) without ClipboardItem", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    vi.stubGlobal("ClipboardItem", undefined);
    expect(await copyHtml("<b>x</b>", "x")).toBe("ok");
    expect(writeText).toHaveBeenCalledWith("x");
  });
});
