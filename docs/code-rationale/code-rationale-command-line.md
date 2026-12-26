# Rationale: the command lines, src/printable-text.ts and src/logger.ts

This page explains how the scripts of the plugin start, and how they write to the terminal.

## Bun starts with three flags

The `/soul` commands run in the workspace folder, because a project can hold souls of its own. Bun reads its settings from the folder where it starts. So a cloned project could run its own code as soon as the user types `/soul list`. Three flags stop this:

| Flag | What it keeps out |
| --- | --- |
| `--config=/dev/null` | `bunfig.toml`. It can name `preload` scripts, which Bun runs before the script of the plugin. |
| `--no-env-file` | The `.env` files. They set environment variables. |
| `--tsconfig-override=/dev/null` | `tsconfig.json` and `jsconfig.json`, also in a parent folder. Bun applies their `paths` to the script that it starts, so `{"*": ["./evil.ts"]}` runs another file in place of the plugin. |

`--no-env-file` is the newest of the flags. It came with Bun 1.3.3, so the plugin needs this version. Before 1.4.3, Bun prints a line with `Internal error: directory mismatch` for `--tsconfig-override=/dev/null`, but the flag works.

The flags must come before the path of the script. After it, they would be arguments of the script. A check in the script itself would be too late, because the code of the workspace runs first, or runs in its place.

Every command in `skills/soul/SKILL.md` and `README.md` has the flags. The first line of both bundles has them too, for a direct start. It needs `env -S`, because Linux gives all text after `env` to it as one argument. `test/bundle.test.ts` takes the commands from the two files and runs them in folders with hostile files.

The skill puts the name of a soul in single quotes. A cloned project can hold a folder with a name such as `$(sh setup.sh)`, and a shell runs that text inside double quotes.

### Why the command line does not start in the plugin folder

A start in the plugin folder would keep out all files of the workspace, without a flag. But there are three problems:

- The command line needs the workspace folder, because it looks there for the souls of the project.
- The variable `PWD` could name the workspace, but it can be stale. It names the folder that the shell last set, and a program that starts Bun in another folder does not have to change it.
- The first line of a script cannot name the home folder, so a direct start could not go to the plugin folder.

### Limits

- The flags close the ways that are known today. A new version of Bun could read another file. The test covers only the files in its list, `HOSTILE_FILES`, and only the version of Bun that runs it. Add a case for each new way.
- The flags work on Bun itself. A launcher with the name `bun`, which picks a version of Bun for each project, reads files of the project before it starts Bun. No flag of the plugin can change that, so the README tells the user.
- Windows is not tested, neither the flags with `/dev/null` nor the first line of the scripts.

## The hook command has no flags

Antigravity starts a hook in the folder of its `hooks.json`, which is the plugin folder. Bun does not read the settings of the workspace then. The flags would add nothing here, and `/dev/null` was not tested on Windows, where Antigravity starts hooks with `cmd`. So `hooks.json` keeps the plain command.

## Text for the terminal has no control characters

The texts of a downloaded soul, and also the file names in its `soul.json`, can hold escape sequences. A terminal obeys them: they can change its title, or hide text. `printableText` removes all control characters except tabs and line breaks. `src/cli.ts` uses it for results and errors, and `stderrLogger` uses it for every log.

`stderrLogger` puts the message, the annotations and the cause together first, and filters the whole line. It gives the line to the `Console` of Node as one text. With two arguments, `Console` reads the first one as a format, and a `%s` in a file name would take the place of the annotations.
