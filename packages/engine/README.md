# @asciilab/engine

Zero-dependency TypeScript engine that turns RGBA pixels into ASCII, ANSI, braille and block art.
ESM only, no DOM or Node APIs, deterministic output.

## Install

```sh
npm install @asciilab/engine
```

## Usage

The engine takes a `Frame` (`{ width, height, data: Uint8ClampedArray }`, sRGB RGBA). Decode the
image however your host likes — canvas `getImageData` in a browser, `sharp` or `@napi-rs/canvas`
in Node.

```ts
import { type Frame, render, toAnsi, toHtml, toText } from "@asciilab/engine";

// Browser: decode with a canvas.
const img = await createImageBitmap(await (await fetch("/cat.png")).blob());
const canvas = new OffscreenCanvas(img.width, img.height);
const ctx = canvas.getContext("2d")!;
ctx.drawImage(img, 0, 0);
const { width, height, data } = ctx.getImageData(0, 0, img.width, img.height);
const frame: Frame = { width, height, data };

const cells = render(frame, { mode: "tone", cols: 100, dither: "floyd-steinberg" });
console.log(toText(cells)); // plain text

const colored = render(frame, { mode: "blocks", cols: 100, colorMode: "fg+bg" });
process.stdout.write(toAnsi(colored, { depth: "truecolor" })); // terminal
document.querySelector("pre")!.innerHTML = toHtml(colored); // web
```

`render(frame, options, out?)` reuses `out` when its dimensions match, so video-style loops
allocate once. Invalid options throw `RangeError`.

## API

| Export | What it is |
| --- | --- |
| `render(frame, options, out?)` | Frame → `CellBuffer` |
| `DEFAULT_OPTIONS` | Frozen default `RenderOptions` |
| `resolveOptions(partial)` | Merge with defaults and validate; throws `RangeError` |
| `createCellBuffer(cols, rows)` | Empty `CellBuffer` |
| `rowsFor(width, height, cols, cellAspect)` | Output row count for a frame |
| `CELL_FLAG_TRANSPARENT` | `flags` bit set for transparent cells |
| `VERSION` | Engine version string |
| `MODES` | `tone`, `edge`, `braille`, `blocks`, `glyph` |
| `DITHERS` | Dither algorithm names (default `none`; braille and blocks are 1-bit, so pick a dither such as `floyd-steinberg` for shading) |
| `COLOR_MODES` | `none`, `fg`, `fg+bg` |
| `COLOR_DEPTHS` | `16`, `256`, `truecolor` |
| `BACKGROUNDS` | `dark`, `light`, `transparent` |
| `BLOCK_SETS` | `half`, `quadrant`, `sextant` |
| `LUMAS` | `rec709`, `rec601` |
| `RAMPS` | Preset character ramps, least ink first |
| `RAMP_STANDARD` | Default ramp `" .:-=+*#%@"` |
| `DEFAULT_GLYPH_SET` | Default glyph set for `glyph` mode |
| `calibrateRamp(glyphs, coverage)` | Sort glyphs by measured ink coverage |
| `toText(cells, options?)` | Plain text |
| `toAnsi(cells, options)` | ANSI SGR-coloured text |
| `toHtml(cells, options?)` | HTML spans |
| `toSvg(cells, options)` | Standalone SVG |
| `stripAnsi(s)` | Remove SGR sequences |
| `escapeHtml(s)` | Escape `&`, `<`, `>` |
| `parseFlf(text)` | Parse a FIGlet `.flf` font |
| `renderFiglet(text, font, options?)` | FIGlet banner as lines of text |
| `figletToCells(lines)` | FIGlet output → `CellBuffer` |
| `FONTS` | Bundled fonts, name → `.flf` source |
| `FONT_NAMES` | Bundled font names |

Types: `Frame`, `CellBuffer`, `RenderOptions`, `Mode`, `Dither`, `ColorMode`, `ColorDepth`,
`Background`, `BlockSet`, `Luma`, `RampPreset`, `FigFont`, `FigletLayout`, `FigletOptions`,
`FontName`, `TextOptions`, `AnsiOptions`, `HtmlOptions`, `SvgOptions`.

Full behaviour: [design spec](../../docs/superpowers/specs/2026-10-28-asciilab-design.md).

## License

MIT
