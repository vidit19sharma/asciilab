# asciilab

## 1.0.0

### Major Changes

- 7d8c1d5: First public release of asciilab: a privacy-first image and text to text-art converter.
  Five render modes (tone, edge, braille, blocks, glyph-match) with Bayer, noise, Floyd-Steinberg and Atkinson dithering.
  Colour output in 16, 256 and truecolor depths, serialized to plain text, ANSI, HTML and SVG.
  Bundled FIGlet fonts for text banners, plus the `asciilab` CLI with PNG export.

### Patch Changes

- 248757d: Show the Glyph mascot banner at the top of `--help`.
- Updated dependencies [7d8c1d5]
  - @asciilab/engine@1.0.0
