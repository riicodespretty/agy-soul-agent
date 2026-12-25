import {
  existsSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";

import { Effect, Layer, Option } from "effect";
import type { Path } from "effect/Path";
import { describe, expect, it } from "vitest";

import { activate, deactivate, setHeartbeatMode, sync } from "./activation";
import { createTestRuntime, stubFolders } from "./folders.test-utils";
import { SoulSpecLoader } from "./loader";
import { ActiveSoulPersistence } from "./persistence";
import { RuleFile } from "./rule-file";
import type { ActiveSoul } from "./types";

const PLUGIN = "~/.gemini/config/plugins/agy-soul-agent";
const PLUGIN_MANIFEST = `${PLUGIN}/plugin.json`;
const RULES = `${PLUGIN}/rules`;
const RULE_FILE = `${RULES}/AGENTS.md`;
const SAVED_SOUL = "~/.gemini/config/agy-soul-agent/active-soul.json";
const ZEN = "~/.openclaw/souls/clawsouls/zen";

const FILES = {
  [PLUGIN_MANIFEST]: "{}",
  [SAVED_SOUL]: "not JSON",
  [RULE_FILE]: "Old persona.\n",
  [`${ZEN}/soul.json`]: '{ "name": "calm", "displayName": "Zen" }',
  [`${ZEN}/SOUL.md`]: "Breathe.",
  [`${ZEN}/HEARTBEAT.md`]: "Still calm?",
};

type Services = ActiveSoulPersistence | Path | RuleFile | SoulSpecLoader;

const openActivation = () => {
  const at = stubFolders(FILES);

  const { runtime } = createTestRuntime(
    Layer.mergeAll(
      SoulSpecLoader.layer,
      ActiveSoulPersistence.layer,
      RuleFile.layer
    )
  );

  const run = async <A, E>(effect: Effect.Effect<A, E, Services>) =>
    await runtime.runPromise(effect);

  return {
    at,
    run,
    failure: async <A, E>(effect: Effect.Effect<A, E, Services>) =>
      await run(Effect.flip(effect)),
    readRule: () => readFileSync(at(RULE_FILE), "utf-8"),
    readSaved: async () =>
      Option.getOrThrow(
        await run(ActiveSoulPersistence.use((saved) => saved.load()))
      ),
    save: async (changes: Partial<ActiveSoul> = {}) => {
      const soul: ActiveSoul = {
        soul: "zen",
        origin: at(ZEN),
        level: 3,
        heartbeatMode: 9,
        heartbeatContent: "Old beat.",
        updatedAt: 1,
        ...changes,
      };

      await run(ActiveSoulPersistence.use((saved) => saved.save(soul)));

      return soul;
    },
  };
};

describe(activate, () => {
  it("writes the persona and saves the soul under its key and origin", async () => {
    const { at, readRule, readSaved, run } = openActivation();
    const before = Date.now();

    await run(activate("calm", 3, "full"));

    expect(readRule()).toContain("Breathe.");

    const { updatedAt, ...saved } = await readSaved();

    expect(saved).toStrictEqual({
      soul: "zen",
      origin: at(ZEN),
      level: 3,
      heartbeatMode: "full",
      heartbeatContent: "Still calm?",
    });
    expect(updatedAt).toBeGreaterThanOrEqual(before);
  });

  it("keeps the heartbeat mode of the earlier soul", async () => {
    const { readSaved, run, save } = openActivation();
    await save({ soul: "other" });

    await run(activate("zen", 3));

    await expect(readSaved()).resolves.toMatchObject({
      soul: "zen",
      heartbeatMode: 9,
    });
  });

  it.each([
    { name: "is invalid", hasSavedSoul: true },
    { name: "is missing", hasSavedSoul: false },
  ])("uses lite when the saved soul $name", async ({ hasSavedSoul }) => {
    const { at, readSaved, run } = openActivation();

    if (!hasSavedSoul) {
      rmSync(at(SAVED_SOUL));
    }

    await run(activate("zen", 3));

    await expect(readSaved()).resolves.toMatchObject({ heartbeatMode: "lite" });
  });

  it("saves no heartbeat text below level 3", async () => {
    const { readSaved, run, save } = openActivation();
    await save();

    await run(activate("zen", 2));

    await expect(readSaved()).resolves.not.toHaveProperty("heartbeatContent");
  });

  it("leaves the saved soul unchanged when it cannot write the rule file", async () => {
    const { at, failure, readSaved, save } = openActivation();
    const saved = await save();
    rmSync(at(PLUGIN_MANIFEST));

    const { message } = await failure(activate("zen", 3, "full"));

    expect(message).toBe(`The plugin is not installed at ${at(PLUGIN)}.`);
    await expect(readSaved()).resolves.toStrictEqual(saved);
  });
});

describe("syncing the saved soul", () => {
  it("writes the rule file again and refreshes the heartbeat text", async () => {
    const { at, readRule, readSaved, run, save } = openActivation();
    const { updatedAt: _, ...saved } = await save();
    writeFileSync(at(`${ZEN}/SOUL.md`), "Breathe out.");
    writeFileSync(at(`${ZEN}/HEARTBEAT.md`), "New beat.");

    await run(sync);

    expect(readRule()).toContain("Breathe out.");

    const { updatedAt, ...synced } = await readSaved();

    expect(synced).toStrictEqual({ ...saved, heartbeatContent: "New beat." });
    expect(updatedAt).toBeGreaterThan(1);
  });

  it("keeps the level of the saved soul", async () => {
    const { readRule, readSaved, run, save } = openActivation();
    await save({ level: 1 });

    await run(sync);

    expect(readRule()).not.toContain("Breathe.");
    await expect(readSaved()).resolves.toMatchObject({ level: 1 });
  });

  it("leaves the saved soul unchanged when it cannot write the rule file", async () => {
    const { at, failure, readSaved, save } = openActivation();
    const saved = await save();
    rmSync(at(PLUGIN_MANIFEST));

    await failure(sync);

    await expect(readSaved()).resolves.toStrictEqual(saved);
  });

  it("loads the soul only from its origin", async () => {
    const { at, failure, readRule, save } = openActivation();
    await save({ origin: at("souls/zen") });

    const { message } = await failure(sync);

    expect(message).toMatch(/^The saved soul did not load\. Run use <name>\./u);
    expect(readRule()).toBe("Old persona.\n");
  });
});

describe(setHeartbeatMode, () => {
  it("saves the mode with a new time and does not touch the rule file", async () => {
    const { readRule, readSaved, run, save } = openActivation();
    const { updatedAt: _, ...saved } = await save();

    await run(setHeartbeatMode("off"));

    const { updatedAt, ...changed } = await readSaved();

    expect(changed).toStrictEqual({ ...saved, heartbeatMode: "off" });
    expect(updatedAt).toBeGreaterThan(1);
    expect(readRule()).toBe("Old persona.\n");
  });
});

describe("without a saved soul", () => {
  it.each([
    { name: "sync", effect: Effect.asVoid(sync) },
    {
      name: "setHeartbeatMode",
      effect: Effect.asVoid(setHeartbeatMode("lite")),
    },
  ])("$name fails without a saved soul", async ({ effect }) => {
    const { at, failure } = openActivation();
    rmSync(at(SAVED_SOUL));

    const { message } = await failure(effect);

    expect(message).toBe("No active soul. Run use <name> first.");
    expect(existsSync(at(SAVED_SOUL))).toBeFalsy();
  });
});

describe("deactivating the soul", () => {
  it("removes the rule file and the saved soul", async () => {
    const { at, run } = openActivation();

    await run(deactivate);

    expect(existsSync(at(RULE_FILE))).toBeFalsy();
    expect(existsSync(at(SAVED_SOUL))).toBeFalsy();
  });

  it("keeps the saved soul when it cannot remove the rule file", async () => {
    const { at, failure, readSaved, run } = openActivation();
    await run(activate("zen", 3));
    rmSync(at(RULES), { recursive: true });
    symlinkSync(at(ZEN), at(RULES));

    const { message } = await failure(deactivate);

    expect(message).toBe(`The rule folder ${at(RULES)} is a link. Remove it.`);
    await expect(readSaved()).resolves.toMatchObject({ soul: "zen" });
  });
});
