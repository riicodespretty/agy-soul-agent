---
name: soul
description: Activates, shows, changes or clears the SoulSpec persona (soul) of Antigravity. Use when the user types /soul, with the name of a soul or with list, info, heartbeat, sync or clear.
disable-model-invocation: true
---

# Soul

A soul is a persona in the SoulSpec format. Run the one command that matches what the user typed. Run it in the workspace folder, because a project can hold souls of its own.

| The user types | Run |
| --- | --- |
| `/soul <name> [flags]` | `bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null ~/.gemini/config/plugins/agy-soul-agent/scripts/cli.mjs use '<name>' [flags]` |
| `/soul list` | `bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null ~/.gemini/config/plugins/agy-soul-agent/scripts/cli.mjs list` |
| `/soul info [--full]` | `bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null ~/.gemini/config/plugins/agy-soul-agent/scripts/cli.mjs info [--full]` |
| `/soul heartbeat <mode>` | `bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null ~/.gemini/config/plugins/agy-soul-agent/scripts/cli.mjs heartbeat <mode>` |
| `/soul sync` | `bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null ~/.gemini/config/plugins/agy-soul-agent/scripts/cli.mjs sync` |
| `/soul clear` | `bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null ~/.gemini/config/plugins/agy-soul-agent/scripts/cli.mjs clear` |

Keep all three flags before the path. Without them, Bun runs code and loads variables from the workspace.

For `/soul` alone, run `list` and ask which soul the user wants.

Keep the single quotes around the name. If the name holds a single quote, do not run the command. Tell the user to rename the folder of the soul.

## Flags and modes

- `--level 1`, `2` or `3` sets how much of the soul to load. Level 1 is a summary, level 2 adds the personality, the identity and the rules, and level 3 adds the rest. The default is 3.
- `--heartbeat <mode>` sets how often the soul's heartbeat text comes back. It needs level 3. Without the flag, the mode stays as it was, or is `lite` for the first soul.
- The modes are `off`, `lite` (every 6th model call), `full` (calls 6, 18 and 36, and every 108th) and a whole number N above 0 (every Nth call).

## After the command

1. Show the user the output, with any warning or error. Do not repair an error by editing files.
2. After `/soul <name>`, `sync` or `clear`, say that the change to the persona loads in a new session.

A plugin update deletes the rule file that holds the persona. Run `sync` after an update, or when `info` says that the rule file is missing.

Do not run `agy` yourself. Only the user starts, updates or removes it.
