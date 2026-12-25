# Rationale: src/rule-file.ts, src/rule-text.ts and src/services/atomic-file.ts

These modules write the persona to the rule file. [ADR 0001](../adr/0001-the-rule-file-carries-the-persona.md) says why it is there. This page explains the details that look odd in the code.

## A file is replaced and not changed

`writeFileAtomic` writes the text to a temporary file beside the target and renames it. Antigravity can read the rule file at any time, and the hook reads the saved soul before every model call. They see the old file or the new one, and never a part of one.

When a step fails, the temporary file is removed. The write and the rename cannot be interrupted, because [a late write could leave the temporary file behind](code-rationale-unit-tests.md#one-write-ends-after-its-interrupt).

## A linked rule file is safe

The rename replaces a link and does not follow it. When `rules/AGENTS.md` is a link to `~/.gemini/AGENTS.md`, `use` puts a normal file in its place. `clear` removes only the link. The file of the user keeps its text both times.

## A linked rules folder is refused

A link one level higher is not safe. When `rules/` is a link to `~/.gemini`, the path `rules/AGENTS.md` is the file `~/.gemini/AGENTS.md` itself. The rename would replace it, and `clear` would delete it. The plugin must never touch this file.

So `write` and `clear` check whether `rules/` is a link, and then fail with `The rule folder <folder> is a link. Remove it.` The plugin does not remove the link, because it did not make it. `read` has no such check, because it changes nothing.

When `clear` fails here, the saved soul stays too, and the heartbeats go on until the link is gone and `clear` runs again.

A link for the whole plugin folder is allowed. It can lead to a checkout, for example. The rule file then lies in the checkout, and `.gitignore` leaves out `/rules/`, so that the text of a soul is never committed.

## A missing plugin stops the write

`write` looks for `plugin.json` first. Without this check, a command that runs from a checkout would make the folder of a plugin that is not installed, and say that the soul is active. `clear` does not look for it, so it also works after the plugin was removed.

## The text gets a backslash

`ruleText` replaces `@[` with `@\[`, so that Antigravity includes no file. It changes every place, also in code blocks, because it does not read the Markdown.

## The size counts bytes

`ruleSize` measures the text in UTF-8, because the limit of Antigravity is in bytes. A letter with an accent has two bytes, and most emoji have four. It measures the final text, with the backslashes and the last line break. Exactly 24,000 bytes are still fine.
