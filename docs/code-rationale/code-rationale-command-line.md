# Rationale: the command lines, src/printable-text.ts and src/logger.ts

This page explains how the scripts of the plugin start, and how they write to the terminal.

## Bun starts with two flags

The `/soul` commands run in the workspace folder, because a project can hold souls of its own. Bun reads two files in the folder where it starts:

- **`bunfig.toml`** can name `preload` scripts. Bun runs them before the script of the plugin.
- **`.env`** sets environment variables.

So a cloned project could run its own code as soon as the user types `/soul list`. Two flags stop this:

- `--config=/dev/null` gives Bun an empty config in place of `bunfig.toml`.
- `--no-env-file` turns off the `.env` files. Bun has this flag since version 1.3.3.

The flags must come before the path of the script. After it, they would be arguments of the script. A check in the script itself would be too late, because the `preload` scripts run first.

Every command in `skills/soul/SKILL.md` and `README.md` has the flags. The first line of both bundles has them too, for a direct start. It needs `env -S`, because Linux gives all text after `env` to it as one argument. `test/bundle.test.ts` takes the commands from the two files and runs them in a folder with a hostile `bunfig.toml` and `.env`.

## The hook command has no flags

Antigravity starts a hook in the folder of its `hooks.json`, which is the plugin folder. Bun does not look for the two files in the workspace then. The flags would add nothing here, and `/dev/null` was not tested on Windows, where Antigravity starts hooks with `cmd`. So `hooks.json` keeps the plain command.

## Text for the terminal has no control characters

The texts of a downloaded soul, and also the file names in its `soul.json`, can hold escape sequences. A terminal obeys them: they can change its title, or hide text. `printableText` removes all control characters except tabs and line breaks. `src/cli.ts` uses it for results and errors, and `stderrLogger` uses it for every log.

`stderrLogger` puts the message, the annotations and the cause together first, and filters the whole line. It gives the line to the `Console` of Node as one text. With two arguments, `Console` reads the first one as a format, and a `%s` in a file name would take the place of the annotations.
