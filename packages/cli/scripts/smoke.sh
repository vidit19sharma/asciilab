#!/usr/bin/env bash
# Run after `pnpm build`. Packs engine + CLI, install the tarballs into a scratch npm project, run the published binary.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT

cd "$ROOT"
pnpm --filter @asciilab/engine pack --pack-destination "$T" >/dev/null
pnpm --filter asciilab pack --pack-destination "$T" >/dev/null

mkdir "$T/app"
cd "$T/app"
npm init -y >/dev/null
npm i --no-audit --no-fund --loglevel=error "$T"/*.tgz

# Solid white: every cell is the densest ramp glyph, so no trailing spaces get trimmed.
node -e 'require("sharp")({create:{width:64,height:64,channels:3,background:"#ffffff"}}).png().toFile("fixture.png")'

out="$(npx --no-install asciilab fixture.png -w 20)"
lines="$(printf '%s\n' "$out" | wc -l | tr -d ' ')"
widths="$(printf '%s\n' "$out" | awk '{ print length($0) }' | sort -u)"
[ "$lines" -ge 1 ] || { echo "SMOKE FAIL: no output lines" >&2; exit 1; }
[ "$widths" = "20" ] || { echo "SMOKE FAIL: widths '$widths' != 20" >&2; printf '%s\n' "$out" >&2; exit 1; }

banner="$(npx --no-install asciilab text Hi -f standard | head -1)"
[ -n "${banner// /}" ] || { echo "SMOKE FAIL: empty figlet banner" >&2; exit 1; }

help="$(npx --no-install asciilab --help)"
[[ "$help" == *'.-"""-.'* ]] || { echo "SMOKE FAIL: --help has no Glyph banner" >&2; exit 1; }

want="$(node -p 'require(process.argv[1]).version' "$ROOT/packages/cli/package.json")"
got="$(npx --no-install asciilab --version)"
[ "$got" = "$want" ] || { echo "SMOKE FAIL: version '$got' != '$want'" >&2; exit 1; }

echo "SMOKE OK ($lines lines × 20 cols, version $got)"
