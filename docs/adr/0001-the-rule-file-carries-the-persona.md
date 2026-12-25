# The rule file of the plugin carries the persona

Status: accepted. 2026-12-26.

## Context

Antigravity has to read the text of the active soul in every session. It reads rules from several places. `~/.gemini/AGENTS.md` belongs to the user, who can keep their own rules there. A plugin has a place of its own: its folder `rules/`.

A rule file has two traits that matter for a soul:

- Antigravity cuts it at 24,000 bytes.
- The text `@[label](path)` in it includes another file, also one from the home folder.

A soul often comes from somebody else.

## Decision

`use` and `sync` write the persona to `~/.gemini/config/plugins/agy-soul-agent/rules/AGENTS.md`. The plugin never writes `~/.gemini/AGENTS.md` or `~/.gemini/config/hooks.json`.

- **A large soul is written in full.** When the text has more than 24,000 bytes, `use`, `sync` and `info` print a warning with the size, and still exit with 0. The user decides whether the lost end matters.
- **A soul cannot include a file.** The plugin replaces each `@[` with `@\[`. Without this, a soul could put a private file of the user into the prompt, which goes to the provider.
- **An update needs `sync`.** Antigravity replaces the plugin folder at an update, and the rule file is gone. The saved soul lies outside of that folder and stays. The user runs `sync`. `info` says when the rule file is missing.

## Considered options

- **Write into `~/.gemini/AGENTS.md`** (rejected). The plugin would have to change a file of the user, and turning the plugin off would leave the persona there.
- **Cut the text at the limit, or refuse a large soul** (rejected). Antigravity cuts it by itself, and the limit can change.
- **Let the hook write a missing rule file again** (rejected). The hook runs before every model call. It would do the work of a command that is needed once after an update, and change a rule file without a command from the user.

## Consequences

- Turning the plugin off turns the persona off, and no file has to change.
- One soul is active for all projects and all sessions.
- A new persona loads only in a new session.
- The docs of Antigravity call the folder of an installed plugin read-only. The plugin writes into it all the same, because Antigravity loads the rules of a plugin only from there. If a later version protects this folder, `use` and `sync` fail with an error.
- All rules that are always on share a budget of 20,000 tokens. The plugin does not check it, because it cannot know the other rules.
- The model sees `@\[` where a soul has `@[`.
