import { Cause, Effect, References } from "effect";
import { describe, expect, it, vi } from "vitest";

import { loggerLayer, stderrLogger } from "./logger";
import type { HostLogger } from "./logger";

const logToHost = (effect: Effect.Effect<void>) => {
  const logger = {
    debug: vi.fn<HostLogger["debug"]>(),
    error: vi.fn<HostLogger["error"]>(),
    info: vi.fn<HostLogger["info"]>(),
    warn: vi.fn<HostLogger["warn"]>(),
  };

  Effect.runSync(effect.pipe(Effect.provide(loggerLayer(logger))));

  return {
    debug: logger.debug.mock.calls,
    error: logger.error.mock.calls,
    info: logger.info.mock.calls,
    warn: logger.warn.mock.calls,
  };
};

const logEachLevel = Effect.gen(function* logEachLevel() {
  yield* Effect.logFatal("fatal");
  yield* Effect.logError("error");
  yield* Effect.logWarning("warn");
  yield* Effect.logInfo("info");
  yield* Effect.logDebug("debug");
});

const WITHOUT_DEBUG = {
  debug: [],
  error: [
    ["fatal", {}],
    ["error", {}],
  ],
  info: [["info", {}]],
  warn: [["warn", {}]],
};

describe(loggerLayer, () => {
  it("sends each level to its method, without debug logs", () => {
    expect(logToHost(logEachLevel)).toStrictEqual(WITHOUT_DEBUG);
  });

  it("sends a debug log to its method when the caller lowers the level", () => {
    const { debug } = logToHost(
      Effect.logDebug("debug").pipe(
        Effect.provideService(References.MinimumLogLevel, "Debug")
      )
    );

    expect(debug).toStrictEqual([["debug", {}]]);
  });

  it("adds the cause of a failure to the annotations", () => {
    const { error } = logToHost(
      Effect.logError("failed", Cause.fail("no disk")).pipe(
        Effect.annotateLogs({ file: "soul.json" })
      )
    );

    const cause: unknown = expect.stringContaining("no disk");

    expect(error).toStrictEqual([["failed", { cause, file: "soul.json" }]]);
  });
});

const writtenToStderr = (log: () => void) => {
  const stderr = vi.spyOn(process.stderr, "write");

  try {
    log();

    return stderr.mock.calls.map(([text]) => text);
  } finally {
    stderr.mockRestore();
  }
};

describe("the stderr logger", () => {
  it("removes control characters from the message, the annotations and the cause", () => {
    const written = writtenToStderr(() => {
      Effect.runSync(
        Effect.logWarning(
          "\u001B]0;title\u0007 one\ttwo",
          Cause.fail("\u009B2J disk")
        ).pipe(
          Effect.annotateLogs({ "\u001B[1mkey": "\u001B[31mred\u007F" }),
          Effect.provide(loggerLayer(stderrLogger))
        )
      );
    }).join("");

    expect(written).toMatch(/^\]0;title one\ttwo \{.*key.*red.*2J disk/su);
    expect(written).not.toMatch(/(?![\n\t])\p{Cc}/u);
  });

  it("writes only the message when the context is empty", () => {
    expect(
      writtenToStderr(() => {
        stderrLogger.warn("a message", {});
      })
    ).toStrictEqual(["a message\n"]);
  });

  it.each([
    { context: {}, end: "" },
    { context: { file: "soul.json" }, end: " { file: 'soul.json' }" },
  ])(
    "does not read the message as a format string, with $context",
    ({ context, end }) => {
      expect(
        writtenToStderr(() => {
          stderrLogger.warn("100%% of %s, %o and %c", context);
        })
      ).toStrictEqual([`100%% of %s, %o and %c${end}\n`]);
    }
  );

  it.each(["debug", "info", "warn", "error"] as const)(
    "writes %s to stderr and nothing to stdout",
    (method) => {
      const stdout = vi.spyOn(process.stdout, "write");
      const stderr = vi.spyOn(process.stderr, "write");

      stderrLogger[method]("a message", { file: "soul.json" });

      const written = stderr.mock.calls.map(([text]) => text);
      const stdoutCalls = [...stdout.mock.calls];

      vi.restoreAllMocks();

      expect(written).toStrictEqual(["a message { file: 'soul.json' }\n"]);
      expect(stdoutCalls).toStrictEqual([]);
    }
  );
});
