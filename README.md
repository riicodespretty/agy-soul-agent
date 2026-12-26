# agy-soul-agent

A plugin that gives [Google Antigravity](https://antigravity.google) (`agy`) a persona. The persona is written in the [SoulSpec](https://github.com/clawsouls/soulspec) format and is called a **soul**.

- **`/soul <name>`** activates a soul. The plugin writes its text to a rule file, and Antigravity loads that file in every new session.
- **Heartbeats** repeat a short text of the soul from time to time, so that the agent does not forget it in a long session.

One soul is active at a time, for all projects. The plugin does not change `~/.gemini/AGENTS.md` or your own hooks.

## Install

You need [Bun](https://bun.sh) 1.3.3 or later. `bun` must be on the `PATH` of the shell or the app that starts `agy`, because the `/soul` commands and the heartbeats run with it. Before version 1.4.3, Bun prints an extra line with `Internal error: directory mismatch` at each `/soul` command. It does no harm.

Install the plugin from GitHub:

```bash
agy plugin install https://github.com/riicodespretty/agy-soul-agent
```

Or install it from a local folder:

```bash
agy plugin install /path/to/agy-soul-agent
```

The plugin needs no `node_modules/` and no build.

## Quick start

The plugin brings no soul. Put one into a [search folder](#search-folders) first. This example uses `bodhisattva-coder` in `~/.openclaw/souls/clawsouls/bodhisattva-coder`. That soul is not on ClawSouls, so you need its folder. The ClawSouls tool installs other souls into the same place, for example this one:

```bash
bunx clawsouls install clawsouls/surgical-coder
```

Then:

1. Type `/soul list` in Antigravity. The soul must be in the list.
2. Type `/soul bodhisattva-coder`, or the name of your soul.
3. Start a new session. The agent now has the persona.

## Commands

| Command | What it does |
| --- | --- |
| `/soul list` | Lists the souls in the search folders |
| `/soul <name> [--level <n>] [--heartbeat <mode>]` | Activates a soul |
| `/soul info [--full]` | Shows the active soul, its folder and the size of the rule file. `--full` adds the text of the rule file. |
| `/soul heartbeat <mode>` | Sets how often heartbeats come |
| `/soul sync` | Reads the active soul again and writes the rule file again |
| `/soul clear` | Removes the rule file and forgets the active soul |

`<name>` is the folder name of the soul, or else the name in its `soul.json`. It must match exactly, also in upper and lower case.

A change of the persona loads in a new session. A session that is already open keeps the persona that it has.

The same commands work in a terminal, where `use <name>` activates a soul:

```bash
bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null ~/.gemini/config/plugins/agy-soul-agent/scripts/cli.mjs list
bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null ~/.gemini/config/plugins/agy-soul-agent/scripts/cli.mjs use bodhisattva-coder --level 3 --heartbeat lite
bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null ~/.gemini/config/plugins/agy-soul-agent/scripts/cli.mjs info
bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null ~/.gemini/config/plugins/agy-soul-agent/scripts/cli.mjs info --full
bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null ~/.gemini/config/plugins/agy-soul-agent/scripts/cli.mjs heartbeat full
bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null ~/.gemini/config/plugins/agy-soul-agent/scripts/cli.mjs sync
bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null ~/.gemini/config/plugins/agy-soul-agent/scripts/cli.mjs clear
```

Keep the three flags. Without them, Bun uses the `bunfig.toml`, the `.env` and the `tsconfig.json` of the working folder, so a project that you cloned could run its own code. The flags work on Bun itself. If your `bun` is a launcher that picks a version of Bun for each project, the project can affect it before the flags count. Then put a real `bun` first on the `PATH`, or use `/soul` only in projects that you trust.

## Search folders

The plugin looks in these folders, in this order. When two of them hold a soul with the same folder name, the first one counts.

| Order | Folder                                |
| ----- | ------------------------------------- |
| 1     | `~/.gemini/souls`                     |
| 2     | `~/.omp/agent/souls`                  |
| 3     | `~/.pi/agent/souls`                   |
| 4     | `~/.clawsouls/souls`                  |
| 5     | `~/.openclaw/souls/clawsouls`         |
| 6     | `~/.openclaw/souls`                   |
| 7     | `.agents/souls` in the working folder |
| 8     | `souls` in the working folder         |

A soul is a folder with a `soul.json`. It lies directly in a search folder, or one level deeper as `<owner>/<name>`.

A soul in folder 7 or 8 belongs to its project. Once it is active, it is active in all projects, but `sync` can read it again only in its own project folder.

## Levels

The level says how much of a soul the model gets. Each level adds to the one before it.

| Level | What the model gets |
| --- | --- |
| 1 | The display name and a short summary |
| 2 | The personality, the identity and the rules: `SOUL.md`, `IDENTITY.md` and `RULES.md` |
| 3 | The style, the agent behavior, the user template, the examples, and the heartbeats. This is the default. |

From level 2 on, the texts replace the display name and the summary. When the `environment` in `soul.json` is not `virtual`, every level also has the description of the body and the safety laws.

## Heartbeats

A heartbeat is a hidden message with the soul's `HEARTBEAT.md`. It needs level 3. The plugin counts the calls to the model in each conversation. One answer to you can take many calls, because each round of tool results starts another one.

| Mode | When a heartbeat comes |
| --- | --- |
| `lite` | At every 6th model call. This is the default for the first soul. |
| `full` | At calls 6, 18, 36 and 108, and then at every 108th |
| A whole number above 0, such as `10` | At every 10th call |
| `off` | Never |

Without `--heartbeat`, a new soul keeps the mode of the soul before it. `/soul <name>`, `/soul sync` and `/soul heartbeat` restart the count.

## The size limit

Antigravity cuts a rule file at 24,000 bytes. When a soul is larger, the plugin still writes all of it and prints a warning with the size. The end of the soul is then lost. Use a lower level or a shorter soul.

All rules that are always on also share a budget of 20,000 tokens in Antigravity. The plugin does not check this one.

## Update

An update replaces the plugin folder, for example when you install the plugin again. That deletes the rule file. After each update:

1. Type `/soul sync`.
2. Start a new session.

Your active soul, its level and its heartbeat mode are not lost, because they are saved outside of the plugin folder. `/soul info` tells you when the rule file is missing.

## Turn off or remove

The first command turns the plugin off, the second turns it on again, and the third removes it:

```bash
agy plugin disable agy-soul-agent
agy plugin enable agy-soul-agent
agy plugin uninstall agy-soul-agent
```

While the plugin is off, Antigravity loads neither the persona nor the heartbeats. The active soul stays saved. Type `/soul clear` before you remove the plugin, so that no saved soul remains.

## What the plugin writes

| File | What it holds |
| --- | --- |
| `~/.gemini/config/plugins/agy-soul-agent/rules/AGENTS.md` | The rule file: the persona |
| `~/.gemini/config/agy-soul-agent/active-soul.json` | The active soul |
| `scratch/.agy-soul-heartbeat-<conversation>.json` in the artifact folder of a conversation | The count of the model calls |

Bun itself also writes a cache under the home folder, on macOS in `~/Library/Caches/bun`.

## If something does not work

- **A soul is not in the list.** The plugin leaves out a soul that it cannot read, and prints a warning with the reason. `/soul <name>` shows the reason too.
- **The agent has no persona.** Start a new session. If that does not help, `/soul info` shows whether the rule file is missing.
- **No heartbeats come.** They are messages to the model, so you may not see them. `/soul heartbeat <mode>` tells you when the level is too low or the soul has no heartbeat text. Also check that `bun` is on the `PATH` that starts `agy`.
- **`The saved soul did not load.`** The soul was moved or deleted, or it belongs to another project. Activate a soul with `/soul <name>`, or run `/soul sync` in that project folder.

## Development

You need [Vite+](https://viteplus.dev) (`vp`) and Bun.

```bash
git clone https://github.com/riicodespretty/agy-soul-agent
cd agy-soul-agent
vp install
vp check
bunx tsc --noEmit
bun run test
bun run build
```

- `vp check` checks the format, the lint rules and the types.
- `bun run test` runs all tests. `bun test` is another command: it starts Bun's own test runner, and many of these tests fail there.
- `bun run build` makes the two files in `scripts/`. Run it after each change in `src/`, and commit the result.

[The project guide](docs/project-guide.md) is for everybody who changes the code, also for coding agents. [CONSTRAINTS.md](CONSTRAINTS.md) has the quality bar and the project rules. [The docs](docs/README.md) explain the design.

## License

[MIT](LICENSE)
