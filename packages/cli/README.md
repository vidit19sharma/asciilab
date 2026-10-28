# asciilab

Convert images and text to ASCII / ANSI / braille / block art from the command line.
Built on [`@asciilab/engine`](https://github.com/vidit19sharma/asciilab/tree/main/packages/engine).

## Install

```sh
npx asciilab photo.jpg        # no install
npm i -g asciilab             # or install globally
```

Requires Node.js ≥ 22.18.

## Examples

```sh
asciilab photo.jpg                          # tone mode, terminal width, colour on a TTY
asciilab photo.jpg -m braille -w 100        # braille dots, 100 columns
asciilab photo.jpg -m blocks --block-set quadrant -c fg+bg
asciilab photo.jpg -c fg --depth 256 > art.ansi   # keep colour when piping to a file
asciilab photo.jpg -m braille -o art.png    # render to an image
asciilab text "Hello" -f slant              # FIGlet banner
curl -s https://example.com/cat.png | asciilab - -w 60   # read from stdin
```

## Usage

```
asciilab <image> [options]            convert an image ("-" reads stdin)
asciilab text "Hello" [options]       render a FIGlet banner
asciilab fonts                        list bundled FIGlet fonts
asciilab --help | --version
```

### Image options

| Option | Values | Default |
|---|---|---|
| `-m, --mode` | `tone` `edge` `braille` `blocks` `glyph` | `tone` |
| `-w, --width` | columns (positive integer) | terminal columns, or 80 when piped |
| `-a, --aspect` | cell width / height | `0.5` |
| `-r, --ramp` | preset (`standard` `long70` `blocks` `minimal` `binary`) or 2+ literal characters | `standard` |
| `-i, --invert` | flag | off |
| `--brightness` `--contrast` `--gamma` | number (negatives OK: `--brightness -0.2`) | `0` `0` `1` |
| `-d, --dither` | `none` `bayer2` `bayer4` `bayer8` `noise` `floyd-steinberg` `atkinson` | `none` |
| `-c, --color` | `none` `fg` `fg+bg` | `fg` on a TTY or with `--out`, `none` when piped |
| `--depth` | `16` `256` `truecolor` | from `$COLORTERM` / `$TERM`; `truecolor` with `--out` |
| `--bg` | `dark` `light` `transparent` | `dark` |
| `--block-set` | `half` `quadrant` `sextant` | `quadrant` |
| `--edge-threshold` `--edge-blend` | number | `0.25` `0.6` |
| `--work-factor` | number in 0..1 | `0.5` |
| `-o, --out` | file; format by extension `.txt` `.ansi` `.html` `.svg` `.png` | stdout |
| `--debug` | print stack traces | off |

### Text options

| Option | Values | Default |
|---|---|---|
| `-f, --font` | see `asciilab fonts` | `standard` |
| `-l, --layout` | `full` `fitted` `smushed` `controlled` | `controlled` |
| `-w, --width` | columns | terminal columns, or 80 when piped |
| `--align` | `left` `center` `right` | `left` |
| `-o, --out`, `--debug` | as above | |

## Exit codes

| Code | Meaning |
|---|---|
| 0 | success |
| 1 | runtime error (unreadable or undecodable input, write failure) |
| 2 | usage error (unknown option, invalid value) |

## PNG output

`.png` renders the SVG output with [sharp](https://sharp.pixelplumbing.com/), which uses
system fonts. Install **DejaVu Sans Mono** for exact cell metrics; otherwise any installed
monospace font is used as a fallback and columns may drift slightly.

## License

MIT
