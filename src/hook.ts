import { Effect, Option, Schema as S } from "effect";
import { FileSystem } from "effect/FileSystem";
import { Path } from "effect/Path";

import { FileSystemError } from "./errors";
import { heartbeatNotice } from "./heartbeat-notice";
import { isBeat } from "./heartbeat-schedule";
import { ActiveSoulPersistence } from "./persistence";
import { writeFileAtomic } from "./services/atomic-file";
import { expandHome, readJsonFile } from "./services/soul-fs";

const PayloadSchema = S.fromJsonString(
  S.Struct({
    conversationId: S.String.check(S.isPattern(/^[\w-]+$/u)),
    artifactDirectoryPath: S.String,
  })
);

const HeartbeatCountSchema = S.Struct({
  activatedAt: S.Number,
  calls: S.Int.check(S.isGreaterThan(0)),
});

const countFile = (input: string) =>
  Effect.gen(function* findCountFile() {
    const path = yield* Path;

    const { conversationId, artifactDirectoryPath } =
      yield* S.decodeUnknownEffect(PayloadSchema)(input);

    const folder = yield* expandHome(artifactDirectoryPath);

    if (!path.isAbsolute(folder)) {
      return yield* new FileSystemError({
        message: `The artifact folder is not absolute: ${folder}`,
        path: folder,
      });
    }

    return path.join(
      folder,
      "scratch",
      `.agy-soul-heartbeat-${conversationId}.json`
    );
  });

const countCall = (file: string, activatedAt: number) =>
  Effect.gen(function* addCall() {
    const fs = yield* FileSystem;

    const saved = yield* readJsonFile(fs, file).pipe(
      Effect.flatMap(S.decodeUnknownEffect(HeartbeatCountSchema)),
      Effect.option
    );

    const calls = Option.match(saved, {
      onNone: () => 1,
      onSome: (count) =>
        count.activatedAt === activatedAt ? count.calls + 1 : 1,
    });

    yield* writeFileAtomic(
      fs,
      file,
      `${JSON.stringify({ activatedAt, calls })}\n`
    );

    return calls;
  });

/**
 * Count one model call and give the hook result for the payload `input`.
 * The result holds the heartbeat on a beat and is empty otherwise, also after a failure.
 */
export const runHook = (input: string) =>
  Effect.gen(function* beat() {
    const file = yield* countFile(input);
    const persistence = yield* ActiveSoulPersistence;
    const saved = yield* persistence.load();

    if (Option.isNone(saved)) {
      return {};
    }

    const { heartbeatContent = "", heartbeatMode, updatedAt } = saved.value;

    if (heartbeatMode === "off" || heartbeatContent.trim() === "") {
      return {};
    }

    const calls = yield* countCall(file, updatedAt);

    return isBeat(heartbeatMode, calls)
      ? {
          injectSteps: [
            {
              systemMessage: {
                systemMessage: heartbeatNotice(heartbeatContent),
              },
            },
          ],
        }
      : {};
  }).pipe(
    Effect.catchCause((cause) =>
      Effect.as(
        Effect.logError("[hook] No heartbeat, because the hook failed", cause),
        {}
      )
    )
  );
