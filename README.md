# SpriteForge

Browser-based sprite sheet generator and animation sequencer.

## Workspace

- `packages/sprite-forge-core` — framework-agnostic pure-TS core (packing, animation, collision, export)
- `packages/sprite-forge-web` — Vite + TypeScript web UI
- `packages/sprite-forge-cli` — Node CLI (`sprite-forge`)

## Commands

- `pnpm install` — install dependencies
- `pnpm build` — build all packages
- `pnpm test` — run vitest suites
- `pnpm lint` / `pnpm format:check` — lint and format checks
- `pnpm --filter sprite-forge-web dev` — run the web app
- `pnpm --filter sprite-forge-cli build && node packages/sprite-forge-cli/dist/cli.js --version` — run the CLI
