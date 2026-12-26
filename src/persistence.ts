import { Context, Effect, Layer, Option, Schema as S } from "effect";
import { FileSystem } from "effect/FileSystem";

import { FileSystemError } from "./errors";
import { removeFile, writeFileAtomic } from "./services/atomic-file";
import { expandHome, readJsonFile } from "./services/soul-fs";
import { ActiveSoulSchema } from "./types";
import type { ActiveSoul } from "./types";

const ACTIVE_SOUL_PATH = "~/.gemini/config/agy-soul-agent/active-soul.json";

/** Keeps the active soul in a file outside the plugin folder: `save`, `load` and `clear`. */
export class ActiveSoulPersistence extends Context.Service<ActiveSoulPersistence>()(
  "app/ActiveSoulPersistence",
  {
    make: Effect.gen(function* make() {
      const fs = yield* FileSystem;

      const save = (soul: ActiveSoul) =>
        Effect.gen(function* writeActiveSoul() {
          const file = yield* expandHome(ACTIVE_SOUL_PATH);

          yield* writeFileAtomic(
            fs,
            file,
            `${JSON.stringify(soul, null, 2)}\n`
          );
        });

      const load = () =>
        Effect.gen(function* readActiveSoul() {
          const file = yield* expandHome(ACTIVE_SOUL_PATH);

          return yield* Effect.gen(function* decodeActiveSoul() {
            if (!(yield* fs.exists(file))) {
              return Option.none<ActiveSoul>();
            }

            const saved = yield* readJsonFile(fs, file);

            return Option.some(
              yield* S.decodeUnknownEffect(ActiveSoulSchema)(saved)
            );
          }).pipe(
            Effect.mapError(
              (cause) =>
                new FileSystemError({
                  message: `Failed to load the saved soul: ${cause.message}`,
                  path: file,
                  cause,
                })
            )
          );
        });

      const clear = () =>
        Effect.gen(function* removeActiveSoul() {
          yield* removeFile(fs, yield* expandHome(ACTIVE_SOUL_PATH));
        });

      return { save, load, clear } as const;
    }),
  }
) {
  static readonly layer = Layer.effect(this, this.make);
}
