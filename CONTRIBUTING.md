# Contributing to asciilab

Thanks for helping. asciilab is free and open source (MIT); bug reports, fixes, fonts, and
docs are all welcome. By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Setup

Prerequisites: **Node.js ≥ 22.18** and **pnpm 10** (Node 26 ships without corepack).

```sh
npm i -g pnpm@10
git clone https://github.com/vidit19sharma/asciilab.git
cd asciilab
pnpm install
pnpm build   # engine `exports` point at dist/, so build once before typecheck/test
```

| Script | What it does |
|---|---|
| `pnpm lint` | Biome lint + format check |
| `pnpm format` | Biome autofix (lint + format + organize imports) |
| `pnpm typecheck` | `tsc` in every package |
| `pnpm test` | Vitest in every package (engine with coverage, ≥ 90 % lines) |
| `pnpm build` | Build every package (`tsdown` for engine/cli, Vite for web) |
| `pnpm --filter @asciilab/web dev` | Run the web app locally |
| `pnpm --filter @asciilab/web test:e2e` | Playwright end-to-end tests |
| `pnpm --filter asciilab smoke` | CLI smoke test against the built binary |
| `pnpm changeset` | Record a version bump |

## Repository map

| Path | What lives there |
|---|---|
| `packages/engine` | `@asciilab/engine` — pure TypeScript pipeline, serializers, FIGlet |
| `packages/engine/test/goldens` | Golden outputs for the render matrix |
| `packages/engine/scripts` | Generators for `data/glyph-atlas.json`, `data/coverage.json`, fonts |
| `packages/cli` | `asciilab` CLI (`args.ts`, `io.ts`, `cli.ts`) |
| `apps/web` | Vite + React web app; `e2e/` holds Playwright specs |
| `docs/superpowers/specs` | [Design spec](docs/superpowers/specs/2026-10-28-asciilab-design.md) — the source of truth for behaviour |
| `.changeset` | Pending release notes |

## Changesets

Any change under `packages/*` that users can observe needs a changeset:

```sh
pnpm changeset
```

Pick the packages and bump type (patch = fix, minor = feature, major = breaking) and write
one or two sentences for the changelog. `@asciilab/engine` and `asciilab` are versioned
together. The web app is not published and needs no changeset. On merge to `main`, the
release workflow opens a "chore: version packages" PR; merging that PR publishes to npm.

When Changesets bumps `@asciilab/engine`, update `VERSION` in `packages/engine/src/index.ts` to match (guarded by `test/version.test.ts`).

## Golden tests

Engine output is pinned by goldens in `packages/engine/test/goldens/`. If you intentionally
change output, regenerate and review the diff in your PR:

```sh
UPDATE_GOLDENS=1 pnpm --filter @asciilab/engine test:update-goldens
git diff packages/engine/test/goldens
```

Never regenerate goldens to make an unexplained failure go away.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/): `feat(engine): …`,
`fix(cli): …`, `docs: …`, `chore: …`. Keep commits focused.

## Rules

- **No `any`.** TypeScript is strict with `noUncheckedIndexedAccess`; no `@ts-ignore`.
- **Deterministic engine.** Same input + options → byte-identical output. No `Math.random`,
  no clocks, no environment sniffing in `packages/engine`.
- **Zero engine runtime dependencies.** `@asciilab/engine` has no `dependencies`; tooling
  goes in `devDependencies`.
- **No DOM or Node APIs in the engine.** Decoding and rasterizing belong to hosts.
- **Web copy lives in `apps/web/src/strings.ts`.** No user-facing string literals in components.
- **Privacy.** Nothing may upload images or send them to a server.

## Pull requests

Before opening a PR, run:

```sh
pnpm lint && pnpm typecheck && pnpm test
```

Fill in the PR template checklist. CI must be green before review.

## Security

Please do not file public issues for vulnerabilities; see [SECURITY.md](SECURITY.md).
