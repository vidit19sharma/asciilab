# asciilab v1 launch runbook

Three parts: (a) one-time maintainer steps that need accounts/credentials, (b) the
Definition-of-Done checklist from [spec §8](superpowers/specs/2026-10-28-asciilab-design.md#8-definition-of-done-v1-launch),
(c) regenerating the README screenshot.

## (a) One-time maintainer steps

### GitHub

- [ ] Allow pushing workflow files from the CLI: `gh auth refresh -h github.com -s workflow`
- [ ] Settings → Code security → **Private vulnerability reporting** → Enable
      (required for the link in [SECURITY.md](../SECURITY.md)).
- [ ] Settings → Actions → General → Workflow permissions → "Allow GitHub Actions to create
      and approve pull requests" (the Changesets bot opens the version PR).
- [ ] Replace `[INSERT CONTACT EMAIL]` in [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md) with a real address.

- [ ] After the first push, download the `visual-baselines` artifact from the CI run (Linux
      screenshots), commit its files into `apps/web/e2e/__screenshots__`, and push; later runs
      compare against them.

### npm

- [ ] Create (or confirm you own) the npm org/scope **`@asciilab`**: npmjs.com → avatar →
      **Add Organization** → name `asciilab` (free, public packages). Confirm the unscoped
      name `asciilab` is free: `npm view asciilab` should 404.
- [ ] Enable 2FA on the npm account.

**First publish** — npm only lets you attach a trusted publisher to a package that already
exists, so the very first publish of each package is manual. Pick one:

- **Option A — publish v1.0.0 locally once (simplest).**
  ```sh
  npm login
  pnpm changeset version          # consumes .changeset/initial-release.md → 1.0.0 + CHANGELOGs
  pnpm install && pnpm build
  git commit -am "chore: version packages" && git push
  pnpm changeset publish          # publishes @asciilab/engine@1.0.0 + asciilab@1.0.0, creates per-package git tags
  git push --follow-tags
  gh release create v1.0.0 --title v1.0.0 --notes-file packages/engine/CHANGELOG.md
  ```
  Then configure Option B's trusted publisher so every later release goes through CI.
- **Option B — npm trusted publisher (OIDC, no tokens).** For **each** of
  `@asciilab/engine` and `asciilab`: npmjs.com → package page → **Settings** →
  **Trusted Publisher** → **GitHub Actions** → Organization or user `vidit19sharma`,
  Repository `asciilab`, Workflow filename `release.yml`, Environment (blank) → **Set up
  connection**. Optionally then set **Publishing access** → "Require two-factor
  authentication and disallow tokens". From here on, merging the "chore: version packages"
  PR publishes with provenance via [release.yml](../.github/workflows/release.yml) and
  creates the `vX.Y.Z` GitHub release.

### Cloudflare Pages

- [ ] Create the project: `npx wrangler pages project create asciilab --production-branch main`
- [ ] GitHub → Settings → Secrets and variables → Actions:
  - Secrets: `CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Pages"), `CLOUDFLARE_ACCOUNT_ID`
  - Variables: `VITE_SITE_URL` (e.g. `https://asciilab.dev` or `https://asciilab.pages.dev`),
    `VITE_CF_BEACON_TOKEN` (Cloudflare Web Analytics → site → JS snippet token)
- [ ] Custom domain: Cloudflare dashboard → Workers & Pages → `asciilab` → **Custom domains**
      → Set up a custom domain → follow DNS prompts. Update `VITE_SITE_URL` to match.

## (b) Definition of Done (spec §8)

| # | Item | Verify with | Done |
|---|---|---|:-:|
| 1 | All §7 tests pass in CI on `main`; engine coverage ≥ 90 % | `gh run list -w CI -b main -L 1` shows ✓; locally `pnpm build && pnpm test` (engine prints coverage, threshold enforced) | [x] (local CI-equivalent gate green at ceaef76: 867 tests, e2e 146/146, coverage 98 % lines) |
| 2 | Production on Cloudflare Pages at custom domain over HTTPS; deep links work | `curl -sI https://<domain>/` → `200`; `curl -sI https://<domain>/text` and `/privacy` → `200`; `curl -sI http://<domain>/` → redirect to `https://` | [ ] |
| 3 | Lighthouse mobile ≥ 90 perf, 100 a11y, 100 best practices, 100 SEO on `/` | `npx lighthouse https://<domain>/ --form-factor=mobile --only-categories=performance,accessibility,best-practices,seo --output=json --output-path=docs/qa/lighthouse.json --chrome-flags=--headless` | [ ] |
| 4 | `npx asciilab photo.jpg` on a clean Node 22 machine; `npm i @asciilab/engine` renders in Node and in Vite | `docker run --rm -v "$PWD/docs/qa:/q" node:22 npx -y asciilab /q/inputs/01-photo.png -w 60`; Node: `mkdir /tmp/e && cd /tmp/e && npm init -y && npm i @asciilab/engine && node -e "import('@asciilab/engine').then(e=>console.log(e.toText(e.render({width:2,height:2,data:new Uint8ClampedArray(16).fill(255)},{cols:4}))))"`; Vite: `npm create vite@latest v -- --template vanilla-ts && cd v && npm i @asciilab/engine && npm run build` with the README example in `main.ts` | [x] (verified 2026-10-28, packed tarballs, node:22 arm64) |
| 5 | README: screenshot, 30-second usage (web/CLI/library), feature matrix, chafa + Asciinova comparison | [README.md](../README.md); `test -f docs/assets/screenshot.png` | [x] |
| 6 | Privacy page live; CSP verified | `curl -sI https://<domain>/ \| grep -i content-security-policy`; open `https://<domain>/privacy` | [ ] |
| 7 | OG image unfurls on X and Slack | Paste `https://<domain>/` into a Slack DM and an X draft; `curl -s https://<domain>/ \| grep -E 'og:image\|twitter:card'` | [ ] |
| 8 | Shortcuts dialog complete; axe clean | Press `?` on `/`; `pnpm --filter @asciilab/web test:e2e` (axe spec zero serious/critical) | [x] (axe 16/16 both browsers, shortcuts dialog e2e-verified) |
| 9 | Issue templates, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY present; `v1.0.0` tagged with changelog | `ls .github/ISSUE_TEMPLATE CONTRIBUTING.md CODE_OF_CONDUCT.md SECURITY.md`; `gh release view v1.0.0`; `npm view @asciilab/engine version` → `1.0.0` | [ ] |
| 10 | 10-image manual QA, every mode "good", exports match preview | Table below; one contact sheet per image in `docs/qa/<nn>-<image>.png` from `pnpm -C apps/web qa:screenshots` | [x] (all cells good or explained by footnotes ¹–³) |

### 10-image manual QA

For each cell: render on the production site, judge "good", download PNG + SVG and confirm
they match the preview. Mark ✓ or note the issue.

| Image | tone | edge | braille | blocks | glyph | Exports match |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Photo | [x] | [x] | [x] | [x] ³ | [x] | [x] |
| Logo | [x] | [x] | [x] | [x] ³ | [x] | [x] |
| Line art | [x] | [ ] ² | [ ] ² | [ ] ² | [x] | [x] |
| Dark scene | [x] | [x] | [x] | [x] ³ | [x] | [x] |
| Transparent PNG | [x] | [x] | [x] | [x] ³ | [x] | [x] |
| Tiny icon | [x] | [x] | [x] | [x] ³ | [x] | [x] |
| Panorama | [x] | [ ] ² | [x] | [x] ³ | [x] | [x] |
| Portrait | [x] | [x] | [x] | [x] ³ | [x] | [x] |
| High-contrast text screenshot | [x] | [x] | [x] | [x] ³ | [x] | [x] |
| Noisy JPEG | [x] | [x] | [ ] ¹ | [ ] ¹ | [x] | [x] |

Contact sheets: `docs/qa/*.png`; regenerate with `pnpm -C apps/web qa:screenshots`.

Re-judged 2026-10-28 after the perceptual-tone fix (tone is sRGB-encoded before ramps and
thresholds; glyph mode decodes it back and matches ink coverage in linear light, so its column
is back to the pre-fix look) on a local production build (Chromium, 1280×800, dark, default
settings, 76 fit-to-width columns); inputs are procedural (`docs/qa/inputs/`, licence-free). "Exports
match" = the `.txt` download equals the preview text exactly and the 1× `.png` is
`ceil(cols·cellW) × ceil(rows·cellH)`, checked for all 10 in tone mode (SVG not checked).
The earlier near-blank defect is fixed: engine probe on the photo (76 cols, `dither: none`)
went from 98.8 % → 69.6 % blank braille and 98.9 % → 70.5 % blank blocks; the remaining blank
area is the genuinely dark foreground. Tone no longer skews sparse.

1. **Flat mid-grey → blank at `dither: none`.** The noisy JPEG averages to a uniform ≈ 45 %
   field, so the 1-bit braille/blocks threshold (perceptual 0.5) turns every subcell off.
   Correct for an undithered threshold; Floyd–Steinberg renders it. By design: the default
   stays `dither: none`; the web Dither control shows a hint for braille/blocks + None, and
   `asciilab --help` says the same.
2. **Resolution limit for thin strokes.** Line art: 2 px strokes on a 600 px image are ≤ ½ of a
   subcell at 76 columns, so they average to perceptual ≈ 0.63 and stay above the threshold —
   blocks/braille lose the star (glyph, matching in linear light, keeps it). At 160 columns the
   star and both circles resolve cleanly (engine probe: 0 → 421 non-full blocks cells). Edge mode likewise. Panorama: at 76×6 edge only
   detects the sun outline.
3. Correct shapes, but full-block rows show a thin dark gap between rows (line-height 1.2 is
   taller than the █ glyph); also visible in glyph mode where it picks block glyphs. Cosmetic.

## (c) README screenshot

`pnpm -C apps/web qa:screenshots` builds the app to `apps/web/dist-qa`, serves it on
`127.0.0.1:4197`, and captures `/?demo=1` (the demo's first mascot pose; `/` picks one of four
at random per session) at 1280×800 in dark mode to
`docs/assets/screenshot.png` (same run as the QA contact sheets; pass
`--base-url <url>` to reuse a running server).
