# The bundles are in git

Status: accepted. 2026-12-26.

## Context

The source is TypeScript and uses the Effect library. A plugin install runs no build and no package install. So the installed plugin must hold everything that it needs.

## Decision

`bun run build` makes two files, `scripts/cli.mjs` and `scripts/heartbeat-hook.mjs`. Each holds its part of the source and of the libraries. Both are in git, and the installed plugin needs only `bun`.

`test/bundle.test.ts` guards them:

- It builds into a temporary folder and compares each byte with `scripts/`. When they differ, it says `Run bun run build and commit scripts/.`
- It copies the plugin files into a temporary home folder without `node_modules/`, and runs the commands and the hook there.

## Considered options

- **Run the TypeScript files** (rejected). Bun can do that, but the installed plugin would then need `node_modules/`.

## Consequences

- Every change in `src/` that reaches a bundle needs `bun run build`, and the commit holds the new bundles. A new version in `package.json` needs it too, because `scripts/cli.mjs` holds the version.
- Another version of Bun can build other bytes. `package.json` names the version in `packageManager`.
- The formatter, the linter and the floor guard leave out `scripts/`. Review the source and not the bundles.
