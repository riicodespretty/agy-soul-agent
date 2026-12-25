# No AGENTS.md at the root

Status: accepted. 2026-12-26.

## Context

Many repositories have an `AGENTS.md` at the root that tells coding agents how to work there. The root of this repository is also the root of the plugin. Antigravity loads the rules of a plugin only from `rules/`, so `agy plugin validate` warns about an `AGENTS.md` at the root. With `--strict`, a warning is an error. Antigravity ignores the file otherwise, and still installs the plugin.

## Decision

The root has no `AGENTS.md` and no `GEMINI.md`, which is the other name that Antigravity knows for such a file. The guide for people and for coding agents is [the project guide](../project-guide.md).

- `test/plugin.test.ts` fails when one of the two files exists.
- The script `prepare` in `package.json` runs `vp config --no-agent`. Without this flag, Vite+ can write an `AGENTS.md` at each install.

## Considered options

- **Keep the file and accept the warning** (rejected). The user could then not check the plugin with `agy plugin validate --strict`, and a warning that is always there hides a new one.

## Consequences

- A coding agent does not load the guide by itself. [README.md](https://github.com/riicodespretty/agy-soul-agent/blob/main/README.md) and [CONSTRAINTS.md](https://github.com/riicodespretty/agy-soul-agent/blob/main/CONSTRAINTS.md) link to it, so that an agent that reads one of them finds it.
