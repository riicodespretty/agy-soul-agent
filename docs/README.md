# agy-soul-agent docs

agy-soul-agent is a plugin for [Google Antigravity](https://antigravity.google) (`agy`). It gives the agent a persona that is written in the [SoulSpec](https://github.com/clawsouls/soulspec) format. Such a persona is called a **soul**. While the agent works, the plugin repeats a short text of the soul from time to time. Each repeat is called a **heartbeat**.

These pages explain how the plugin works and why it was built that way. To install and use it, read the [README of the repository](https://github.com/riicodespretty/agy-soul-agent/blob/main/README.md).

## Start here

1. [Glossary](GLOSSARY.md): the words that the code and these pages use.
2. [Architecture overview](architecture/architecture-overview.md): the modules and how they work together.
3. [Decisions](#decisions): the choices behind the design, each with its reasons.
4. [Project guide](project-guide.md): what you need to know before you change the code.

## Areas

| Area | Place | What it holds |
| --- | --- | --- |
| [Glossary](GLOSSARY.md) | `docs/GLOSSARY.md` | The words that the code and these pages use |
| [Project guide](project-guide.md) | `docs/project-guide.md` | Commands, module map, test pattern, how the docs and the wiki work, and traps |
| [Decisions](#decisions) | `docs/adr/` | What was decided, why, and which other options were turned down |
| [Architecture](#architecture) | `docs/architecture/` | How the modules work together |
| [Code rationale](#code-rationale) | `docs/code-rationale/` | Why single source files are written the way they are |

All of these pages change together with the code.

## Decisions

An architecture decision record (ADR) explains one decision: the problem, the choice, the options that were turned down, and what follows from it.

| ADR | Decision |
| --- | --- |
| [0001](adr/0001-the-rule-file-carries-the-persona.md) | The persona goes to the rule file of the plugin, and never to `~/.gemini/AGENTS.md`. |
| [0002](adr/0002-heartbeats-count-model-calls.md) | The hook counts the model calls of each conversation by itself. |
| [0003](adr/0003-every-path-comes-from-home.md) | Every fixed path of the plugin comes from the home folder. No flag and no other variable changes it. |
| [0004](adr/0004-no-agents-md-at-the-root.md) | The repository has no `AGENTS.md` and no `GEMINI.md` at its root. |
| [0005](adr/0005-bundles-are-committed.md) | The two built scripts are in git, and a test compares them with the source. |

## Architecture

| Doc | What it holds |
| --- | --- |
| [Architecture overview](architecture/architecture-overview.md) | The modules, the commands, the hook, the files that the plugin writes, and the errors |

## Code rationale

Reasons that would make a long code comment go here.

| Doc | Source file | What it explains |
| --- | --- | --- |
| [Loader](code-rationale/code-rationale-loader.md) | `src/loader.ts` and `src/services/soul-fs.ts` | In which order souls are found, which files are not read, and why the saved soul loads only from its origin |
| [Hook](code-rationale/code-rationale-hook.md) | `src/hook.ts` and `src/bin/heartbeat-hook.ts` | What the hook checks, and why it never fails |
| [Rule file](code-rationale/code-rationale-rule-file.md) | `src/rule-file.ts`, `src/rule-text.ts` and `src/services/atomic-file.ts` | How the rule file is replaced, and why a linked `rules/` folder is refused |
| [Command line](code-rationale/code-rationale-command-line.md) | `skills/soul/SKILL.md`, `src/bin/`, `src/printable-text.ts` and `src/logger.ts` | Why Bun starts with three flags, and why no control character reaches the terminal |
| [Unit tests](code-rationale/code-rationale-unit-tests.md) | The tests in `src/` | Why the tests replace `HOME`, and how the mutation tests run |
