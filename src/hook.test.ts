import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";

import { Effect, Layer } from "effect";
import type { Schema } from "effect";
import { describe, expect, it } from "vitest";

import { createTestRuntime, stubFolders } from "./folders.test-utils";
import { runHook } from "./hook";
import { inOrder } from "./in-order.test-utils";
import { ActiveSoulPersistence } from "./persistence";
import type { ActiveSoul } from "./types";

const SAVED_SOUL = "~/.gemini/config/agy-soul-agent/active-soul.json";
const ARTIFACTS = "~/brain/c1";
const SCRATCH = `${ARTIFACTS}/scratch`;
const COUNT = `${SCRATCH}/.agy-soul-heartbeat-c1.json`;

const SOUL: ActiveSoul = {
  soul: "clawsouls/zen",
  origin: "/souls/zen",
  level: 3,
  heartbeatMode: "lite",
  heartbeatContent: "\n# HEARTBEAT.md\n\nBreathe.\n",
  updatedAt: 1,
};

const NOTICE = {
  injectSteps: [
    {
      systemMessage: {
        systemMessage:
          "<system-notice>\nSoul heartbeat grounding — active soul's HEARTBEAT.md:\n\n# HEARTBEAT.md\n\nBreathe.\n</system-notice>",
      },
    },
  ],
};

const savedSoul = (changes: Partial<ActiveSoul> = {}) =>
  JSON.stringify({ ...SOUL, ...changes });

const payload = (changes: Record<string, Schema.Json> = {}) =>
  JSON.stringify({
    conversationId: "c1",
    artifactDirectoryPath: ARTIFACTS,
    invocationNum: 0,
    initialNumSteps: 1,
    ...changes,
  });

const createHook = (persistence = ActiveSoulPersistence.layer) => {
  const { logger, runtime } = createTestRuntime(persistence);

  return {
    logger,
    run: async (input = payload()) => await runtime.runPromise(runHook(input)),
  };
};

const logCount = ({ logger }: ReturnType<typeof createHook>) =>
  Object.values(logger).flatMap((method) => method.mock.calls).length;

const upTo = (last: number) => Array.from({ length: last }, (_, i) => i + 1);

describe(runHook, () => {
  it("gives the notice at every 6th call while invocationNum restarts", async () => {
    stubFolders({ [SAVED_SOUL]: savedSoul() });
    const hook = createHook();

    const results = await inOrder(
      upTo(12),
      async (call) => await hook.run(payload({ invocationNum: call % 3 }))
    );

    expect(results).toStrictEqual(
      upTo(12).map((call) => (call % 6 === 0 ? NOTICE : {}))
    );
    expect(logCount(hook)).toBe(0);
  });

  it("gives the notice at every call in mode 1", async () => {
    stubFolders({ [SAVED_SOUL]: savedSoul({ heartbeatMode: 1 }) });
    const hook = createHook();

    await expect(
      inOrder(upTo(3), async () => await hook.run())
    ).resolves.toStrictEqual([NOTICE, NOTICE, NOTICE]);
  });

  it("restarts the count when the saved soul changes", async () => {
    const at = stubFolders({ [SAVED_SOUL]: savedSoul() });
    const hook = createHook();
    await inOrder(upTo(5), async () => await hook.run());

    writeFileSync(at(SAVED_SOUL), savedSoul({ updatedAt: 2 }));

    const results = await inOrder(upTo(6), async () => await hook.run());

    expect(results).toStrictEqual([{}, {}, {}, {}, {}, NOTICE]);
    expect(JSON.parse(readFileSync(at(COUNT), "utf-8"))).toStrictEqual({
      activatedAt: 2,
      calls: 6,
    });
  });

  it("counts two conversations apart in one absolute artifact folder", async () => {
    const at = stubFolders({ [SAVED_SOUL]: savedSoul() });
    const hook = createHook();

    const call = async (conversationId: string) =>
      await hook.run(
        payload({ conversationId, artifactDirectoryPath: at(ARTIFACTS) })
      );

    await inOrder(upTo(5), async () => await call("c1"));

    await expect(call("C_2-b")).resolves.toStrictEqual({});
    await expect(call("c1")).resolves.toStrictEqual(NOTICE);
    expect(readdirSync(at(SCRATCH)).toSorted()).toStrictEqual([
      ".agy-soul-heartbeat-C_2-b.json",
      ".agy-soul-heartbeat-c1.json",
    ]);
  });

  it.each([
    { name: "is not JSON", text: "{" },
    { name: "has no anchor", text: '{"calls":5}' },
    { name: "has a count below 1", text: '{"activatedAt":1,"calls":0}' },
    { name: "has a broken count", text: '{"activatedAt":1,"calls":4.5}' },
  ])("starts at 1 when the count file $name", async ({ text }) => {
    const at = stubFolders({ [SAVED_SOUL]: savedSoul(), [COUNT]: text });
    const hook = createHook();

    await expect(hook.run()).resolves.toStrictEqual({});
    expect(JSON.parse(readFileSync(at(COUNT), "utf-8"))).toStrictEqual({
      activatedAt: 1,
      calls: 1,
    });
    expect(logCount(hook)).toBe(0);
  });

  const { heartbeatContent: _, ...withoutText } = SOUL;

  it.each<{ name: string; files: Record<string, string> }>([
    { name: "without a saved soul", files: {} },
    {
      name: "in mode off",
      files: { [SAVED_SOUL]: savedSoul({ heartbeatMode: "off" }) },
    },
    {
      name: "without heartbeat text",
      files: {
        [SAVED_SOUL]: JSON.stringify({ ...withoutText, heartbeatMode: 1 }),
      },
    },
    {
      name: "with blank heartbeat text",
      files: {
        [SAVED_SOUL]: savedSoul({ heartbeatMode: 1, heartbeatContent: " \n" }),
      },
    },
  ])("gives {} and writes nothing $name", async ({ files }) => {
    const at = stubFolders(files);
    const hook = createHook();

    await expect(hook.run()).resolves.toStrictEqual({});
    expect(existsSync(at(ARTIFACTS))).toBeFalsy();
    expect(logCount(hook)).toBe(0);
  });

  it.each([
    { name: "empty input", input: "", cause: "valid JSON" },
    { name: "text that is not JSON", input: "hello", cause: "valid JSON" },
    {
      name: "JSON that is not an object",
      input: "null",
      cause: "Expected object",
    },
    { name: "no keys", input: "{}", cause: "conversationId" },
    {
      name: "an empty id",
      input: payload({ conversationId: "" }),
      cause: "conversationId",
    },
    {
      name: "an id that starts with ../",
      input: payload({ conversationId: "../c1" }),
      cause: "conversationId",
    },
    {
      name: "an id that ends with /..",
      input: payload({ conversationId: "c1/.." }),
      cause: "conversationId",
    },
    {
      name: "a relative artifact folder",
      input: payload({ artifactDirectoryPath: "brain/c1" }),
      cause: "The artifact folder is not absolute: brain/c1",
    },
  ])("gives {} and one log for $name", async ({ input, cause }) => {
    const at = stubFolders({ [SAVED_SOUL]: savedSoul({ heartbeatMode: 1 }) });
    const hook = createHook();

    await expect(hook.run(input)).resolves.toStrictEqual({});
    expect(logCount(hook)).toBe(1);

    const [message, context] = hook.logger.error.mock.calls[0] ?? [];

    expect(message).toBe("[hook] No heartbeat, because the hook failed");
    expect(context?.cause).toContain(cause);
    expect(["~/", "."].map((folder) => readdirSync(at(folder)))).toStrictEqual([
      [".gemini"],
      [],
    ]);
  });

  it("gives {} and one log for an invalid saved soul", async () => {
    const at = stubFolders({ [SAVED_SOUL]: "{" });
    const hook = createHook();

    await expect(hook.run()).resolves.toStrictEqual({});
    expect(logCount(hook)).toBe(1);
    expect(existsSync(at(ARTIFACTS))).toBeFalsy();
  });

  it("gives {} and one log for an artifact folder without write access", async () => {
    const at = stubFolders({ [SAVED_SOUL]: savedSoul({ heartbeatMode: 1 }) });
    mkdirSync(at(ARTIFACTS), { recursive: true });
    chmodSync(at(ARTIFACTS), 0o500);
    const hook = createHook();

    await expect(hook.run()).resolves.toStrictEqual({});
    expect(logCount(hook)).toBe(1);
    expect(readdirSync(at(ARTIFACTS))).toStrictEqual([]);
  });

  it("gives {} and one log after a defect", async () => {
    stubFolders();

    const hook = createHook(
      Layer.mock(ActiveSoulPersistence)({ load: () => Effect.die("broken") })
    );

    await expect(hook.run()).resolves.toStrictEqual({});
    expect(logCount(hook)).toBe(1);
  });
});
