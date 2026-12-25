import { Console, Effect, Option, Schema as S } from "effect";
import { Argument, CliError, CliOutput, Command, Flag } from "effect/cli";

import { version } from "../package.json";
import { activate, deactivate, setHeartbeatMode, sync } from "./activation";
import { SoulSpecLoader } from "./loader";
import type { LoadedSoul } from "./loader";
import { ActiveSoulPersistence } from "./persistence";
import { RuleFile } from "./rule-file";
import { RULE_CAP_BYTES, ruleSize } from "./rule-text";
import { hasText } from "./types";
import type { ActiveSoul } from "./types";

const HEARTBEAT_MODES = "off, lite, full, or N for every N model calls";

const HeartbeatModeArgumentSchema = S.Union([
  S.Literals(["off", "lite", "full"]),
  S.NumberFromString.check(S.isInt(), S.isGreaterThan(0)),
]);

const printableText = (text: string) =>
  text.replaceAll(/(?![\n\t])\p{Cc}/gu, "");

const print = (lines: readonly string[]) =>
  Console.log(printableText(lines.join("\n")));

const printError = (message: string) => Console.error(printableText(message));

interface RuleSize {
  readonly bytes: number;
  readonly isOverCap: boolean;
}

const ruleLine = (path: string, { bytes }: RuleSize) =>
  `Rule file: ${path} (${bytes} of ${RULE_CAP_BYTES} bytes).`;

const warnOverCap = ({ bytes, isOverCap }: RuleSize) =>
  isOverCap
    ? printError(
        `Warning: the rule file has ${bytes} bytes. Antigravity cuts it at ${RULE_CAP_BYTES} bytes, so the end of the soul is lost. Use a lower --level or a shorter soul.`
      )
    : Effect.void;

const heartbeatNotes = ({
  heartbeatContent,
  heartbeatMode,
  level,
}: ActiveSoul) => {
  if (heartbeatMode === "off") {
    return [];
  }

  if (level < 3) {
    return ["Heartbeats need level 3, so none will come."];
  }

  return hasText(heartbeatContent?.trim())
    ? []
    : ["This soul has no heartbeat text, so none will come."];
};

const printActivation = ({
  displayName,
  rule,
  saved,
}: Effect.Success<typeof sync>) =>
  Effect.gen(function* printSoulAndRule() {
    yield* print([
      `Soul active: ${displayName} (${saved.soul}), level ${saved.level}, heartbeat ${saved.heartbeatMode}.`,
      ruleLine(rule.path, rule),
      "Start a new session to load it.",
      ...heartbeatNotes(saved),
    ]);
    yield* warnOverCap(rule);
  });

const soulLines = ({ key, manifest }: LoadedSoul) => {
  const summary = manifest.disclosure?.summary ?? manifest.description;

  return [
    `${key} — ${manifest.displayName}`,
    ...(hasText(summary) ? [`  ${summary}`] : []),
  ];
};

const listCommand = Command.make("list", {}, () =>
  Effect.gen(function* listSouls() {
    const loader = yield* SoulSpecLoader;
    const souls = yield* loader.list();

    yield* print(
      souls.length === 0 ? ["No souls found."] : souls.flatMap(soulLines)
    );
  })
).pipe(Command.withDescription("List the souls in the search folders"));

const useCommand = Command.make(
  "use",
  {
    name: Argument.String("name").pipe(
      Argument.withDescription("The key or the name of the soul")
    ),
    level: Flag.ChoiceWithValue("level", [
      ["1", 1],
      ["2", 2],
      ["3", 3],
    ]).pipe(
      Flag.withDescription("How much of the soul to load"),
      Flag.withDefault(3)
    ),
    heartbeat: Flag.String("heartbeat").pipe(
      Flag.withDescription(HEARTBEAT_MODES),
      Flag.withSchema(HeartbeatModeArgumentSchema),
      Flag.optional
    ),
  },
  ({ name, level, heartbeat }) =>
    Effect.flatMap(
      activate(name, level, Option.getOrUndefined(heartbeat)),
      printActivation
    )
).pipe(Command.withDescription("Activate a soul"));

const infoCommand = Command.make(
  "info",
  {
    full: Flag.Boolean("full").pipe(
      Flag.withDescription("Add the text of the rule file"),
      Flag.withDefault(false)
    ),
  },
  ({ full }) =>
    Effect.gen(function* showInfo() {
      const persistence = yield* ActiveSoulPersistence;
      const ruleFile = yield* RuleFile;
      const saved = yield* persistence.load();

      if (Option.isNone(saved)) {
        yield* print(["No active soul."]);

        return;
      }

      const { heartbeatMode, level, origin, soul } = saved.value;
      const { path, text } = yield* ruleFile.read();

      const savedLines = [
        `Soul: ${soul}`,
        `Folder: ${origin}`,
        `Level: ${level}`,
        `Heartbeat mode: ${heartbeatMode}`,
      ];

      if (Option.isNone(text)) {
        yield* print([
          ...savedLines,
          `Rule file: missing at ${path}. Run sync.`,
        ]);

        return;
      }

      const size = ruleSize(text.value);

      yield* print([
        ...savedLines,
        ruleLine(path, size),
        ...(full ? ["", text.value.trimEnd()] : []),
      ]);
      yield* warnOverCap(size);
    })
).pipe(Command.withDescription("Show the active soul and its rule file"));

const heartbeatCommand = Command.make(
  "heartbeat",
  {
    mode: Argument.String("mode").pipe(
      Argument.withDescription(HEARTBEAT_MODES),
      Argument.withSchema(HeartbeatModeArgumentSchema)
    ),
  },
  ({ mode }) =>
    Effect.flatMap(setHeartbeatMode(mode), (saved) =>
      print([`Heartbeat mode: ${mode}.`, ...heartbeatNotes(saved)])
    )
).pipe(Command.withDescription("Set how often heartbeats come"));

const syncCommand = Command.make("sync", {}, () =>
  sync.pipe(Effect.flatMap(printActivation))
).pipe(Command.withDescription("Read the active soul again"));

const clearCommand = Command.make("clear", {}, () =>
  Effect.andThen(
    deactivate,
    print(["Soul cleared. Start a new session to drop it."])
  )
).pipe(Command.withDescription("Remove the active soul"));

const soulCommand = Command.make("soul").pipe(
  Command.withDescription("Give Antigravity a SoulSpec persona"),
  Command.withSubcommands([
    listCommand,
    useCommand,
    infoCommand,
    heartbeatCommand,
    syncCommand,
    clearCommand,
  ])
);

const stderrUsagePresenter: CliOutput.Presenter = {
  present: (event) =>
    event._tag === "InvalidInvocation"
      ? Effect.gen(function* printUsageError() {
          const { formatErrors, formatHelpDoc } = yield* CliOutput.Formatter;

          yield* Console.error(formatHelpDoc(event.helpDoc));
          yield* Console.error(formatErrors(event.errors));
        })
      : CliOutput.defaultPresenter.present(event),
};

/** Runs one command. Results go to stdout, and errors and warnings go to stderr. */
export const runCli = (args: readonly string[]) =>
  Command.runWith(soulCommand, { version })(args).pipe(
    Effect.tapError((failure) =>
      CliError.isCliError(failure)
        ? Effect.void
        : printError(`Error: ${failure.message}`)
    ),
    Effect.tapDefect((defect) => printError(String(defect))),
    Effect.provideService(CliOutput.Presenter, stderrUsagePresenter)
  );
