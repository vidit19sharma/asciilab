import { expect, test } from "vitest";
import { escapeHtml, toHtml } from "../../src/serialize/index.ts";
import { BLUE, buffer, RED, textBuffer } from "./build.ts";

const spans = (s: string): number => s.split("<span").length - 1;

test("escapeHtml escapes & < >", () => {
  expect(escapeHtml("a<&>b")).toBe("a&lt;&amp;&gt;b");
});

test("none mode: exact wrapper, escaped text, no spans, no trailing newline", () => {
  const out = toHtml(textBuffer(["<& ", ">  "]), { colorMode: "none" });
  expect(out).toBe('<pre class="asciilab">&lt;&amp; \n&gt;  </pre>');
});

test("same-colour cells merge into one span", () => {
  const out = toHtml(
    buffer([
      [
        { ch: "a", fg: RED },
        { ch: "b", fg: RED },
      ],
    ]),
  );
  expect(out).toBe(
    '<pre class="asciilab"><span style="color:#ff0000;background:#000000">ab</span></pre>',
  );
});

test("different colours make two spans; rows separated by \\n", () => {
  const out = toHtml(
    buffer([
      [
        { ch: "a", fg: RED },
        { ch: "b", fg: BLUE },
      ],
      [
        { ch: "c", fg: RED },
        { ch: "d", fg: RED },
      ],
    ]),
  );
  expect(spans(out)).toBe(3);
  expect(out.split("\n")).toHaveLength(2);
});

test("fg mode omits background", () => {
  const out = toHtml(buffer([[{ ch: "a", fg: RED, bg: BLUE }]]), { colorMode: "fg" });
  expect(out).not.toContain("background:");
  expect(out).toContain("color:#ff0000");
});

test("transparent cell has no background and breaks the run", () => {
  const out = toHtml(
    buffer([
      [
        { ch: "a", fg: RED },
        { ch: " ", fg: RED, transparent: true },
      ],
    ]),
  );
  expect(spans(out)).toBe(2);
  expect(out).toContain('<span style="color:#ff0000"> </span>');
});

test("inline:false emits a style block and reuses classes", () => {
  const out = toHtml(
    buffer([
      [
        { ch: "a", fg: RED },
        { ch: "b", fg: BLUE },
      ],
      [
        { ch: "c", fg: RED },
        { ch: "d", fg: RED },
      ],
    ]),
    { inline: false },
  );
  expect(out).toBe(
    "<style>.asciilab .c0{color:#ff0000;background:#000000}" +
      ".asciilab .c1{color:#0000ff;background:#000000}</style>" +
      '<pre class="asciilab"><span class="c0">a</span><span class="c1">b</span>\n' +
      '<span class="c0">cd</span></pre>',
  );
});

test("astral glyphs survive", () => {
  const out = toHtml(buffer([[{ ch: "\u{1FB00}" }, { ch: "\u{1FB3B}" }]]), { colorMode: "none" });
  expect(out).toContain("\u{1FB00}\u{1FB3B}");
});
