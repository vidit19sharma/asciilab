# FIGlet reference goldens

Generated 2026-10-28 with FIGlet 2.2.5 (Homebrew `figlet` 2.2.5, `figlet -v`: "Version: 2.2.5,
date: 31 May 2012"), against the bundled fonts in `data/fonts/` (not Homebrew's copies — its
`standard.flf` differs). From `packages/engine/`:

```sh
for f in standard slant small big banner block shadow script mini digital; do
  LC_ALL=C figlet -d data/fonts -f $f -w 200 "Hello, World! 123" \
    | sed -E 's/[[:space:]]+$//' > test/figlet/goldens/$f.txt
done
```

Trailing whitespace is trimmed per line; leading whitespace is kept. Never hand-edit.
