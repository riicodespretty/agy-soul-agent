# Rationale: src/loader.ts and src/services/soul-fs.ts

`src/loader.ts` finds the souls in the search folders and reads them. `src/services/soul-fs.ts` reads and checks single files. This page explains the details that look odd in the code.

## The search sorts the names

When two folders hold a soul with the same key or the same manifest name, the first match wins. File systems and runtimes return the names of a folder in different orders, so the first match could be another one on another disk. `namesIn` sorts them, and the same folders always give the same soul.

## An unreadable entry keeps its key

`kindOfEntry` says if an entry holds a key, and if it is a folder that can hold other souls. An entry that the plugin cannot look at holds its key, for example a broken link or a folder without the right to open it. Otherwise, a soul with the same key in a later folder would take its place, and the user would get another soul without a notice. Now the load fails and names the problem.

A broken `soul.json` keeps its key for the same reason.

## Some names are skipped

`SKIPPED_NAME` leaves out hidden entries and `_backup`, where ClawSouls keeps old copies. It also leaves out names with control characters. `list` removes such characters before it prints, so the user would see a key that `use` does not accept.

## The list shows a soul once

`list` follows the links of each soul and leaves out a folder that it has already seen. Two search folders can link to the same soul, and `~/.openclaw/souls/clawsouls/<name>` is found twice anyway: as `<name>` in one search folder, and as `clawsouls/<name>` in `~/.openclaw/souls`. Both keys work with `use`.

## The key comes before the name in the manifest

`load` compares the typed name with the keys of all souls, and then with the names in their manifests. It never makes a path from the typed text, so a name such as `../../other` finds nothing.

## The saved soul loads only from its origin

A key alone does not say which soul the user chose. If the soul is gone, or the user works in another project, another folder can hold a soul with the same key. `sync` would then put the text of a cloned project into the rule file, although the user never chose it.

So `loadSaved` does not search. It takes the path in `origin`, and checks two things:

- **The origin is the folder of the key in one of the eight search folders.** Two of them belong to the working folder, so a soul of a project loads only while that project is the working folder.
- **The key has no empty part and no `..`.** The first check compares two texts. A key such as `../other` would pass it when the origin holds the same `..`, and would lead out of the search folder.

Links in the origin are not followed when it is saved. When a link gets a new target, the next `sync` reads that target.

If one check fails, or the soul cannot be read, the message begins with `The saved soul did not load. Run use <name>.` There is no second place to look.

## Files stay in the soul folder

A soul names its own files. Without a check, `"soul": "../../.ssh/id_rsa"` would put a private file into the prompt. The schema refuses an absolute path and a path with `..`. Before a read, `readSoulFile` also follows all links, and the real file must lie in the real soul folder.

`soul.json` itself gets the same check in `readSoulJson`. Its name and description reach the terminal and the prompt, so a link to a private JSON file would show parts of it. The soul folder may be a link, because the user or a tool made it.

## Only regular files are read

`readRegularFile` asks for the type of a file before it reads it. A read of anything else, such as a pipe or a device, can wait forever. `list` reads every soul that it finds, so one such file in a downloaded soul would block it.

## A file that cannot be read

`logAndLeaveOut` writes the reason to the log and goes on without the file. It is used only for a standard file that the manifest does not name, such as `STYLE.md`, and for the file in `files.rules`. Every other failure stops the load.
