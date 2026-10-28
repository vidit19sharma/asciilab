import { createCellBuffer, toHtml } from "@asciilab/engine";
import { expect, test } from "vitest";
import { stripPreWrapper } from "../../src/components/OutputPane.tsx";

test("stripPreWrapper removes the outer <pre> and keeps the inner spans", () => {
  const cells = createCellBuffer(2, 2);
  cells.glyphs.fill(0x41);
  cells.fg.set([255, 0, 0]);
  const html = toHtml(cells, { inline: true, colorMode: "fg" });
  const inner = stripPreWrapper(html);
  expect(html.startsWith('<pre class="asciilab"')).toBe(true);
  expect(inner).not.toContain("<pre");
  expect(inner).not.toContain("</pre>");
  expect(inner).toContain("<span");
  expect(inner.replace(/<[^>]+>/g, "")).toBe("AA\nAA");
});
