# QA contact sheets

Regenerate with `pnpm -C apps/web qa:screenshots` (Chromium, 1280×800, dark). Cells: `cols×rows / render ms`; exports = `.txt` equals the preview and the 1× `.png` is `ceil(cols·cellW)×ceil(rows·cellH)`.

| Image | tone | edge | braille | blocks | glyph | Exports match |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| [Photo](01-photo.png) | 76×28 / 4 ms | 76×28 / 4 ms | 76×28 / 6 ms | 76×28 / 5 ms | 76×28 / 14 ms | PASS |
| [Logo](02-logo.png) | 76×38 / 3 ms | 76×38 / 3 ms | 76×38 / 5 ms | 76×38 / 4 ms | 76×38 / 15 ms | PASS |
| [Line art](03-line-art.png) | 76×38 / 3 ms | 76×38 / 4 ms | 76×38 / 6 ms | 76×38 / 4 ms | 76×38 / 18 ms | PASS |
| [Dark scene](04-dark-scene.png) | 76×24 / 3 ms | 76×24 / 4 ms | 76×24 / 5 ms | 76×24 / 4 ms | 76×24 / 12 ms | PASS |
| [Transparent PNG](05-transparent.png) | 76×38 / 4 ms | 76×38 / 4 ms | 76×38 / 6 ms | 76×38 / 5 ms | 76×38 / 14 ms | PASS |
| [Tiny icon](06-tiny-icon.png) | 76×38 / 1 ms | 76×38 / 2 ms | 76×38 / 3 ms | 76×38 / 2 ms | 76×38 / 12 ms | PASS |
| [Panorama](07-panorama.png) | 76×6 / 6 ms | 76×6 / 6 ms | 76×6 / 6 ms | 76×6 / 7 ms | 76×6 / 10 ms | PASS |
| [Portrait](08-portrait.png) | 76×68 / 3 ms | 76×68 / 5 ms | 76×68 / 7 ms | 76×68 / 6 ms | 76×68 / 24 ms | PASS |
| [High-contrast text screenshot](09-terminal.png) | 76×23 / 4 ms | 76×23 / 5 ms | 76×23 / 6 ms | 76×23 / 5 ms | 76×23 / 15 ms | PASS |
| [Noisy JPEG](10-noisy.png) | 76×28 / 4 ms | 76×28 / 4 ms | 76×28 / 6 ms | 76×28 / 5 ms | 76×28 / 14 ms | PASS |
