import { readdirSync, readFileSync } from "node:fs";

import { Effect, Option } from "effect";
import { describe, expect, it } from "vitest";

import { createTestRuntime, stubFolders } from "./folders.test-utils";
import { ActiveSoulPersistence } from "./persistence";
import type { ActiveSoul } from "./types";

const FOLDER = "~/.gemini/config/agy-soul-agent";
const FILE = `${FOLDER}/active-soul.json`;

const SOUL: ActiveSoul = {
  soul: "clawsouls/zen",
  origin: "/souls/zen",
  level: 3,
  heartbeatMode: "lite",
  heartbeatContent: "Stay calm.",
  updatedAt: 1,
};

const createPersistence = () => {
  const { runtime } = createTestRuntime(ActiveSoulPersistence.layer);

  return {
    save: async (soul: ActiveSoul) => {
      await runtime.runPromise(
        ActiveSoulPersistence.use((saved) => saved.save(soul))
      );
    },
    load: async () =>
      await runtime.runPromise(
        ActiveSoulPersistence.use((saved) => saved.load())
      ),
    loadFailure: async () =>
      await runtime.runPromise(
        Effect.flip(ActiveSoulPersistence.use((saved) => saved.load()))
      ),
    clear: async () => {
      await runtime.runPromise(
        ActiveSoulPersistence.use((saved) => saved.clear())
      );
    },
    clearFailure: async () =>
      await runtime.runPromise(
        Effect.flip(ActiveSoulPersistence.use((saved) => saved.clear()))
      ),
  };
};

describe(ActiveSoulPersistence, () => {
  it("loads the soul that it saved last", async () => {
    const at = stubFolders();
    const persistence = createPersistence();
    const { heartbeatContent: _, ...withoutHeartbeat } = SOUL;
    const last: ActiveSoul = { ...withoutHeartbeat, level: 1, updatedAt: 2 };

    await persistence.save(SOUL);

    await expect(persistence.load()).resolves.toStrictEqual(Option.some(SOUL));

    await persistence.save(last);

    await expect(persistence.load()).resolves.toStrictEqual(Option.some(last));
    expect(readdirSync(at(FOLDER))).toStrictEqual(["active-soul.json"]);
  });

  it.each<ActiveSoul["heartbeatMode"]>(["off", "lite", "full", 1])(
    "keeps the heartbeat mode %s",
    async (heartbeatMode) => {
      stubFolders();
      const persistence = createPersistence();
      const soul = { ...SOUL, heartbeatMode };

      await persistence.save(soul);

      await expect(persistence.load()).resolves.toStrictEqual(
        Option.some(soul)
      );
    }
  );

  it("finds the file through HOME at the time of each call", async () => {
    const first = stubFolders();
    const persistence = createPersistence();
    await persistence.save(SOUL);

    stubFolders();

    await expect(persistence.load()).resolves.toStrictEqual(Option.none());
    expect(JSON.parse(readFileSync(first(FILE), "utf-8"))).toStrictEqual(SOUL);
  });

  it("loads none without a file", async () => {
    stubFolders();

    await expect(createPersistence().load()).resolves.toStrictEqual(
      Option.none()
    );
  });

  it.each([
    { name: "text that is not JSON", text: "{" },
    { name: "an empty file", text: "" },
    {
      name: "a relative origin",
      text: JSON.stringify({ ...SOUL, origin: "souls/zen" }),
    },
    { name: "level 4", text: JSON.stringify({ ...SOUL, level: 4 }) },
    {
      name: "an unknown heartbeat mode",
      text: JSON.stringify({ ...SOUL, heartbeatMode: "often" }),
    },
  ])("fails to load $name", async ({ text }) => {
    const at = stubFolders({ [FILE]: text });

    const message: unknown = expect.stringMatching(
      /^Failed to load the saved soul: ./u
    );

    await expect(createPersistence().loadFailure()).resolves.toMatchObject({
      message,
      _tag: "FileSystemError",
      path: at(FILE),
    });
    expect(readFileSync(at(FILE), "utf-8")).toBe(text);
  });

  it("clears the soul, also when there is none", async () => {
    const at = stubFolders();
    const persistence = createPersistence();
    await persistence.save(SOUL);

    await persistence.clear();
    await persistence.clear();

    await expect(persistence.load()).resolves.toStrictEqual(Option.none());
    expect(readdirSync(at(FOLDER))).toStrictEqual([]);
  });

  it("fails to clear a folder at the place of the file", async () => {
    const at = stubFolders({ [`${FILE}/file`]: "" });

    const message: unknown = expect.stringContaining(
      `Failed to remove ${at(FILE)}: `
    );

    await expect(createPersistence().clearFailure()).resolves.toMatchObject({
      message,
      _tag: "FileSystemError",
      path: at(FILE),
    });
  });
});
