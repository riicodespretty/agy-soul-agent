import { Clock, Effect, Option } from "effect";

import { SoulLoadError } from "./errors";
import { SoulSpecLoader } from "./loader";
import type { LoadedSoul } from "./loader";
import { ActiveSoulPersistence } from "./persistence";
import { RuleFile } from "./rule-file";
import { buildSystemPrompt } from "./system-prompt";
import type { ActiveSoul, HeartbeatMode, SoulLevel } from "./types";

const requireSavedSoul = Effect.gen(function* loadSavedSoul() {
  const persistence = yield* ActiveSoulPersistence;

  return yield* Option.match(yield* persistence.load(), {
    onNone: () =>
      Effect.fail(
        new SoulLoadError({ message: "No active soul. Run use <name> first." })
      ),
    onSome: (saved) => Effect.succeed(saved),
  });
});

const writeAndSave = (
  { key, path, manifest }: LoadedSoul,
  level: SoulLevel,
  heartbeatMode: HeartbeatMode
) =>
  Effect.gen(function* writeThenSave() {
    const ruleFile = yield* RuleFile;
    const persistence = yield* ActiveSoulPersistence;

    const rule = yield* ruleFile.write(buildSystemPrompt(manifest, level));

    const saved: ActiveSoul = {
      level,
      heartbeatMode,
      soul: key,
      origin: path,
      heartbeatContent: manifest.heartbeatContent,
      updatedAt: yield* Clock.currentTimeMillis,
    };

    yield* persistence.save(saved);

    return { displayName: manifest.displayName, rule, saved };
  });

/**
 * Loads the soul `name`, writes its persona to the rule file and saves it. Without `mode`, the
 * heartbeat mode of the earlier soul stays, or is `lite` when there is no valid saved soul.
 */
export const activate = (
  name: string,
  level: SoulLevel,
  mode?: HeartbeatMode
) =>
  Effect.gen(function* loadAndActivate() {
    const loader = yield* SoulSpecLoader;
    const persistence = yield* ActiveSoulPersistence;

    const soul = yield* loader.load(name, level);

    const earlier = yield* persistence
      .load()
      .pipe(Effect.orElseSucceed(() => Option.none<ActiveSoul>()));

    const earlierMode = Option.match(earlier, {
      onNone: () => "lite" as const,
      onSome: ({ heartbeatMode }) => heartbeatMode,
    });

    return yield* writeAndSave(soul, level, mode ?? earlierMode);
  });

/** Reads the saved soul again from its origin, writes the rule file and saves the new texts. */
export const sync = Effect.gen(function* loadAndSync() {
  const loader = yield* SoulSpecLoader;
  const { soul, origin, level, heartbeatMode } = yield* requireSavedSoul;

  return yield* writeAndSave(
    yield* loader.loadSaved(soul, level, origin),
    level,
    heartbeatMode
  );
});

/** Saves the soul with a new heartbeat mode, and gives the saved soul. */
export const setHeartbeatMode = (heartbeatMode: HeartbeatMode) =>
  Effect.gen(function* saveHeartbeatMode() {
    const persistence = yield* ActiveSoulPersistence;

    const saved: ActiveSoul = {
      ...(yield* requireSavedSoul),
      heartbeatMode,
      updatedAt: yield* Clock.currentTimeMillis,
    };

    yield* persistence.save(saved);

    return saved;
  });

/** Removes the rule file, and then the saved soul. */
export const deactivate = Effect.gen(function* clearSoul() {
  const ruleFile = yield* RuleFile;
  const persistence = yield* ActiveSoulPersistence;

  yield* ruleFile.clear();
  yield* persistence.clear();
});
