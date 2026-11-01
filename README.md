# asciilab

```text
   .-"""-.
  /  o o  \
 |   .:.   |
 |  :%@%:  |
  \/\/^\/\/
```

**Turn images and text into ASCII, ANSI, braille, block and FIGlet art. Free, open source, and private.**

[![CI](https://github.com/vidit19sharma/asciilab/actions/workflows/ci.yml/badge.svg)](https://github.com/vidit19sharma/asciilab/actions/workflows/ci.yml)
[![npm @asciilab/engine](https://img.shields.io/npm/v/@asciilab/engine?label=%40asciilab%2Fengine)](https://www.npmjs.com/package/@asciilab/engine)
[![npm asciilab](https://img.shields.io/npm/v/asciilab?label=asciilab)](https://www.npmjs.com/package/asciilab)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![asciilab — image to ASCII art in the browser](docs/assets/screenshot.png)

**Runs on your device. Nothing is uploaded.** The web app is a static site that converts
images in your browser; the CLI and library run locally too.

## 30-second usage

### Web

Open **https://asciilab.pages.dev**, drop an image (or paste one, or pick a file), choose a
mode, and copy or download the result. Share links encode settings only, never image bytes.

### CLI

```sh
npx asciilab photo.jpg                       # tone mode, fits your terminal, colour on a TTY
npx asciilab photo.jpg -m braille -w 100     # braille dots, 100 columns
npx asciilab photo.jpg -c fg --depth 256 > art.ansi   # 256-colour ANSI to a file
npx asciilab photo.jpg -m blocks -o out.png  # render to an image (.txt .ansi .html .svg .png)
npx asciilab text "Hi" -f slant              # FIGlet banner
```

Requires Node.js ≥ 22.18. Run `asciilab --help` for every option, or see the
[CLI README](packages/cli/README.md).

### Library

```sh
npm install @asciilab/engine
```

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

Zero runtime dependencies, ESM only, no DOM or Node APIs, deterministic output. Full API in
the [engine README](packages/engine/README.md).

## Features

| Mode | What it does | Colour: none | fg | fg+bg |
|---|---|:-:|:-:|:-:|
| **Tone** | Brightness → character ramp (5 presets or your own, optionally calibrated) | ✓ | ✓ | as fg¹ |
| **Edge** | Sobel edges → directional `- / \| \ _`, dimmed tone elsewhere | ✓ | ✓ | as fg¹ |
| **Braille** | 2×4 dots per cell (U+2800–28FF) | ✓ | ✓ | ✓ |
| **Blocks** | Half, quadrant or sextant blocks | ✓ | ✓² | ✓ |
| **Glyph** | chafa-style shape matching against a glyph atlas | ✓ | ✓ | ✓ |

¹ One sample per cell, so there is no separate background colour.
² Dark saturated colours threshold to "off"; use `fg+bg` for colour-faithful blocks.

- **Dithering (7):** none, Bayer 2×2 / 4×4 / 8×8, seeded noise, Floyd-Steinberg, Atkinson.
  Braille and blocks are 1-bit: without a dither (the default) flat mid-tones go blank, so pick
  one such as Floyd-Steinberg for shading.
- **Colour depths:** 16 (VGA), 256 (xterm), truecolor.
- **Tone controls:** brightness, contrast, gamma, invert, Rec. 709 / 601 luma, dark / light /
  transparent background.
- **Text banners:** 10 bundled FIGlet fonts, full / fitted / smushed / controlled layouts.
- **Exports that keep your mode and colours:** `.txt`, `.ansi`, `.html`, `.svg`, `.png`
  (web: 1× / 2× / 4×, opaque or transparent), plus copy as text / ANSI / HTML.

## How it compares

| | asciilab | chafa | Asciinova |
|---|:-:|:-:|:-:|
| Runs in the browser, nothing uploaded | ✓ | ✗ terminal | — |
| Five render modes (tone, edge, braille, blocks, glyph) | ✓ | — | — |
| Dithering (ordered, noise, error diffusion) | ✓ | — | — |
| 16 / 256 / truecolor | ✓ | — | — |
| Exports that preserve the chosen mode | ✓ | — | — |
| Free and open source, no paid tier | ✓ | — | ✗ AI-generation focus |
| CLI | ✓ | ✓ | — |
| Library | ✓ npm | — | — |

As of 2026-10. "—" means not evaluated here; check each project for its own feature list.
chafa is the quality bar for terminal graphics and asciilab's glyph mode follows its
approach; asciilab aims to be its web equivalent, plus text banners and exports. Asciinova
has pivoted to paid AI image generation. Corrections welcome via an issue.

## Packages

| Package | Path | Description |
|---|---|---|
| [`@asciilab/engine`](packages/engine/README.md) | `packages/engine` | Zero-dependency TypeScript rendering engine (npm) |
| [`asciilab`](packages/cli/README.md) | `packages/cli` | Command-line interface (npm) |
| `@asciilab/web` | `apps/web` | Web app (Vite + React), deployed to Cloudflare Pages |

## Development

```sh
npm i -g pnpm@10          # Node ≥ 22.18
pnpm install
pnpm build
pnpm lint && pnpm typecheck && pnpm test
pnpm --filter @asciilab/web dev
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full workflow (changesets, goldens, e2e) and
the [design spec](docs/superpowers/specs/2026-10-28-asciilab-design.md) for behaviour
details. Security issues: [SECURITY.md](SECURITY.md).

### Deploy

`.github/workflows/deploy.yml` publishes `apps/web/dist` to Cloudflare Pages (preview per PR,
production on `main`). One-time setup: `npx wrangler pages project create asciilab
--production-branch main`, then add repo secrets `CLOUDFLARE_API_TOKEN` (Pages: Edit) and
`CLOUDFLARE_ACCOUNT_ID`, and repo variables `VITE_SITE_URL` (e.g. `https://asciilab.dev`, no
trailing slash) and `VITE_CF_BEACON_TOKEN` (optional). Lighthouse: `VITE_ANALYTICS=0 pnpm -C
apps/web build && pnpm -C apps/web lighthouse`.

Visual baselines: the first Linux CI run uploads a `visual-baselines` artifact with the
missing screenshots; download it and commit the files into `apps/web/e2e/__screenshots__`.
Later runs compare against them.

## License

[MIT](LICENSE)
