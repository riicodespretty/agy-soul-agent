# Every path comes from the home folder

Status: accepted. 2026-12-26.

## Context

The command line and the hook are two processes. The user or the agent starts the command line in a shell. Antigravity starts the hook. They work together only when both use the same saved soul.

A variable or a flag that moves this file could be set in one process and not in the other, for example when it is set in the profile of a shell and Antigravity was started from the desktop. The command line would then report an active soul, and the hook would find none. Nothing would show the fault.

## Decision

There is no variable and no flag for a path. The home folder is `HOME`. Without `HOME` it is `USERPROFILE`, and without both it is what the system reports. These paths are fixed:

- the saved soul: `~/.gemini/config/agy-soul-agent/active-soul.json`
- the rule file: `~/.gemini/config/plugins/agy-soul-agent/rules/AGENTS.md`
- six of the eight search folders

The other two search folders, `.agents/souls` and `./souls`, belong to the working folder. The count file lies in the artifact folder that Antigravity names in the input of the hook.

## Considered options

- **Variables such as `AGY_SOUL_STATE`, or flags such as `--plugin-dir`** (rejected), because the two processes could differ.

## Consequences

- The plugin works only when it is installed at `~/.gemini/config/plugins/agy-soul-agent`. `use` and `sync` check this, and fail with `The plugin is not installed at <folder>.`
- Tests and manual checks set `HOME` to a temporary folder. They need nothing else.
- **`sync` needs the project folder for a soul of a project.** The saved soul loads only from its origin, and the origin must lie in a search folder. `.agents/souls` and `./souls` are other folders in another project, so `sync` refuses the origin there. Without this rule, a changed saved soul could make the plugin read any folder. The heartbeats still come in every project, because their text is in the saved soul.
