# The hook counts model calls by itself

Status: accepted. 2026-12-26.

## Context

A heartbeat must come at certain model calls, for example at every 6th. Antigravity runs the `PreInvocation` hook before every model call and gives it `invocationNum`. This number starts at 0 again in every turn. A turn with three model calls never gets to 6, so a long session of short turns would have no heartbeat at all.

Each run of the hook is a new process. It remembers nothing from the run before.

## Decision

The hook keeps its own count for each conversation in `<artifact folder>/scratch/.agy-soul-heartbeat-<conversation id>.json`. The file holds two values: `calls`, and `activatedAt`, which is the activation anchor of the soul that was counted. The docs of Antigravity name `scratch/` as the place for the state of a hook.

- **The first call is 1.** `lite` has its first beat at call 6.
- **`full` starts often and becomes rare**: 6, 18, 36, 108, and then every 108th call.
- **A new anchor restarts the count.** `use`, `sync` and `heartbeat` give the saved soul a new `updatedAt`. When `activatedAt` in the count file is another value, the hook starts at 1 again. This holds for every open conversation, also when `heartbeat` sets the mode that is already set.
- **The heartbeat text comes from the saved soul.** `use` and `sync` copy `HEARTBEAT.md` into it. The hook runs in the plugin folder and not in the project, so it could not find a soul in a project folder. It also has less to read this way.

## Considered options

- **Use `invocationNum`** (rejected), because it restarts in every turn.
- **Keep one count for all conversations** (rejected). Two sessions at the same time would take beats from each other.

## Consequences

- An edit of `HEARTBEAT.md` has no effect until the user runs `sync`.
- With the mode `off`, or without a heartbeat text, the hook does not count and writes no file.
- A count file that is lost or damaged starts at 1 again. Only the time of the next beat changes.

Three limits remain:

- **A compaction does not restart the count.** The input of the hook does not say that Antigravity has shortened the conversation, so the next heartbeat can be up to 108 calls away in the mode `full`.
- **A running session can get the heartbeat of a new soul before it has the new persona.** The rule file loads only in a new session, but the hook reads the saved soul at every call.
- **`clear` stops the heartbeats of a running session at once**, although that session keeps the persona until it ends.
