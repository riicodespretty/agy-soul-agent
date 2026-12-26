# Architecture overview

agy-soul-agent is a plugin for Google Antigravity. It has two programs. The **command line** finds a soul and activates it. The **hook** repeats the heartbeat of that soul. They share nothing but files. The [glossary](../GLOSSARY.md) explains the words on this page.

The code is written in [Effect](https://effect.website): services, layers, schemas and typed errors.

## Plugin files

| File | What Antigravity does with it |
| --- | --- |
| `plugin.json` | Reads the name and the version of the plugin |
| `skills/soul/SKILL.md` | Gives the user the command `/soul`. The skill tells the agent which command line to run. Only the user can start it. |
| `hooks.json` | Runs `scripts/heartbeat-hook.mjs` before each model call, for 5 seconds at most |
| `rules/AGENTS.md` | Loads it as a rule in every new session. It is not in the repository: the command line writes it. |
| `scripts/*.mjs` | The two bundles. See [ADR 0005](../adr/0005-bundles-are-committed.md). |

## Modules

| File | What it does |
| --- | --- |
| `src/bin/cli.ts` | The entry of the command line. It gives the services to `runCli`. |
| `src/bin/heartbeat-hook.ts` | The entry of the hook. It reads stdin, and prints the result of `runHook`. |
| `src/cli.ts` | The commands, their flags, and all text on the terminal |
| `src/activation.ts` | What the commands do: `activate`, `sync`, `setHeartbeatMode` and `deactivate` |
| `src/loader.ts` | The service `SoulSpecLoader`. `list` finds all souls, `load` reads one of them, and `loadSaved` reads the saved soul only from its origin. |
| `src/system-prompt.ts` | `buildSystemPrompt` turns a soul into the text that the model reads. It reads no file. |
| `src/rule-text.ts` | `ruleText` and `ruleSize`: the text of the rule file, and its size. They read no file. |
| `src/rule-file.ts` | The service `RuleFile`. It writes, reads and removes the rule file. |
| `src/persistence.ts` | The service `ActiveSoulPersistence`. It saves, loads and removes the saved soul. |
| `src/hook.ts` | `runHook` counts one model call and decides whether a heartbeat comes. |
| `src/heartbeat-schedule.ts` | `isBeat` says whether a model call is a beat. |
| `src/heartbeat-notice.ts` | The text of the heartbeat message |
| `src/types.ts` | The schemas for `soul.json` and for the saved soul. The TypeScript types come from them. |
| `src/errors.ts` | The three error types |
| `src/services/soul-fs.ts` | Reads JSON, manifests and the text files of a soul. It checks that a file is a regular one and lies in the soul folder. |
| `src/services/atomic-file.ts` | Replaces a file in one step, or removes it |
| `src/printable-text.ts` | `printableText` removes control characters from text for the terminal. |
| `src/logger.ts` | Sends the logs of Effect to stderr, from the level Info on, without control characters |
| `src/platform.ts` | The file system, the path module and the logger in one layer |

## Commands

| Command | Steps |
| --- | --- |
| `list` | Reads every soul at level 1, and prints its key, its display name and its summary |
| `use <name>` | Loads the soul, writes the rule file, then saves the soul. The default level is 3. Without `--heartbeat`, the mode of the earlier soul stays. It is `lite` when there is none, or when the saved soul is not valid. |
| `info` | Shows the saved soul and the size of the rule file. `--full` adds the text. |
| `heartbeat <mode>` | Saves the soul with the new mode. The rule file does not change. |
| `sync` | Loads the saved soul from its origin, writes the rule file, then saves the soul with the new heartbeat text |
| `clear` | Removes the rule file, then the saved soul |

`use` and `sync` save the soul last. When the rule file cannot be written, the saved soul stays as it was.

The command lines start Bun with flags that keep out the `bunfig.toml`, the `.env` and the `tsconfig.json` of the workspace. [The rationale of the command line](../code-rationale/code-rationale-command-line.md) has the reasons.

Results go to stdout. Warnings and errors go to stderr. A command that fails prints nothing to stdout and exits with 1.

## Hook

The hook gets a JSON text on stdin and prints one JSON object. It takes these steps:

1. It checks the conversation id and the artifact folder in the input.
2. It loads the saved soul. Without a soul, with the mode `off`, or without a heartbeat text, the result is `{}`.
3. It adds 1 to the count of this conversation, and writes the count.
4. On a beat, the result holds the heartbeat. Otherwise it is `{}`.

After any error the result is `{}`, the log goes to stderr, and the exit code is 0. [ADR 0002](../adr/0002-heartbeats-count-model-calls.md) has the reasons for the count, and [the rationale of the hook](../code-rationale/code-rationale-hook.md) has the details.

## Files that the plugin writes

| File | Written by | Lost at an update |
| --- | --- | --- |
| `~/.gemini/config/plugins/agy-soul-agent/rules/AGENTS.md` | `use` and `sync` | Yes. `sync` writes it again. |
| `~/.gemini/config/agy-soul-agent/active-soul.json` | `use`, `sync` and `heartbeat` | No |
| `<artifact folder>/scratch/.agy-soul-heartbeat-<conversation id>.json` | The hook | No |

`clear` removes the first two. The counts stay in the artifact folders. While a file is written, a temporary file lies beside it: `.<name>.<random id>.tmp`.

The code writes nothing else. Bun, which runs it, also keeps a cache of its own under the home folder, on macOS in `~/Library/Caches/bun`.

## Errors

| Error | Meaning |
| --- | --- |
| `ManifestParseError` | A JSON file has a syntax error, or a manifest does not fit its schema. |
| `FileSystemError` | A file cannot be read or written, or the plugin is not installed. An invalid saved soul gives this error too. |
| `SoulLoadError` | A soul was not found, or one of its files stopped the load. The loader gives only this one to its callers. |
