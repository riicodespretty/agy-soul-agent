import { Console } from "node:console";

import { Layer, Logger, References } from "effect";
import type { LogLevel } from "effect";

import { hasText } from "./types";

type LogContext = ReturnType<typeof Logger.formatStructured.log>["annotations"];

type LogMethod = (message: string, context?: LogContext) => void;

/** The logger that receives Effect logs. */
export interface HostLogger {
  readonly debug: LogMethod;
  readonly error: LogMethod;
  readonly info: LogMethod;
  readonly warn: LogMethod;
}

/** Writes every level to stderr, because stdout holds only the result of a program. */
export const stderrLogger: HostLogger = new Console({
  stderr: process.stderr,
  stdout: process.stderr,
});

const HOST_METHODS = new Map<LogLevel.LogLevel, keyof HostLogger>([
  ["Fatal", "error"],
  ["Error", "error"],
  ["Warn", "warn"],
  ["Info", "info"],
]);

/** Sends Effect logs of level `Info` and above to `logger` instead of the console. */
export const loggerLayer = (logger: HostLogger) =>
  Layer.merge(
    Logger.layer([
      Logger.make((options) => {
        const { message, annotations, cause } =
          Logger.formatStructured.log(options);

        const text = String(message);

        const context = hasText(cause)
          ? { ...annotations, cause }
          : annotations;

        logger[HOST_METHODS.get(options.logLevel) ?? "debug"](text, context);
      }),
    ]),
    Layer.succeed(References.MinimumLogLevel, "Info")
  );
