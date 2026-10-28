# asciilab

Privacy-first image & text to ASCII / ANSI / braille / block art converter. Runs entirely in your browser — nothing is uploaded.

> Status: in development. See the [design spec](docs/superpowers/specs/2026-10-28-asciilab-design.md).

## Packages

| Package | Description |
|---|---|
| `apps/web` | Web app (Vite + React) |
| `packages/engine` | `@asciilab/engine` — zero-dependency TypeScript rendering engine |
| `packages/cli` | `asciilab` — command-line interface |

## Development

Prerequisites: Node.js ≥ 22 and pnpm 10 (Node 26 ships without corepack):

```sh
npm i -g pnpm@10
pnpm install
```

| Script | What it does |
|---|---|
| `pnpm lint` | Biome lint + format check |
| `pnpm format` | Biome autofix (lint + format + organize imports) |
| `pnpm typecheck` | `tsc` in every package |
| `pnpm test` | Vitest in every package |
| `pnpm build` | Build every package (`tsdown` for engine/cli, Vite for web) |
| `pnpm changeset` | Record a version bump for `@asciilab/engine` / `asciilab` |
| `pnpm release` | Build and publish via Changesets |

| Package | Path | Published |
|---|---|---|
| `@asciilab/engine` | `packages/engine` | npm |
| `asciilab` | `packages/cli` | npm |
| `@asciilab/web` | `apps/web` | no (deployed site) |

## License

MIT
