# Rationale: src/hook.ts and src/bin/heartbeat-hook.ts

The hook runs before every model call. [ADR 0002](../adr/0002-heartbeats-count-model-calls.md) says why it counts by itself. This page explains the details that look odd in the code.

## No error leaves the hook

`runHook` ends with `Effect.catchCause`. It catches expected failures and also defects, which are faults in the code. The result is then `{}`, and one log goes to stderr. A missing heartbeat does little harm. A hook that fails before every model call would disturb the whole session.

Antigravity reads stdout as one JSON object, so nothing else may go there. `stderrLogger` sends even the info logs to stderr.

## An input that cannot be read becomes an empty text

When stdin cannot be read, `src/bin/heartbeat-hook.ts` gives an empty text to `runHook`. There is then only one way to handle a bad input. The cost is that the log says that the input is not valid JSON, and does not name the read error.

## The input is checked before the saved soul

The conversation id becomes a part of a file name. It may hold only letters, digits, `_` and `-`, so it cannot lead to another folder.

The artifact folder must be absolute. The hook runs in the plugin folder, so a relative path would put the count there. A path with `~/` is allowed.

Because this check comes first, a bad input gives a log even when no soul is active.

## A damaged count gives no log

`countCall` starts at 1 when the count file is missing, cannot be read or is not valid. It writes no log, because a missing file is normal at the first call of a conversation. The next write repairs a damaged file.

A count that cannot be written is an error, and no heartbeat comes. Otherwise the count would stay the same, and the mode `1` would still work while all others were silently broken.

## Only white space is no heartbeat

A `HEARTBEAT.md` with nothing but white space counts as no text. The model would otherwise get a notice without content.

## The message has two levels

The result holds `{"systemMessage":{"systemMessage":"…"}}`. This is the shape that Antigravity asks for. A plain text, or a key that it does not know, makes the whole output invalid.
