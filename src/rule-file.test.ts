import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
} from "node:fs";

import { Effect, Layer, Option } from "effect";
import { describe, expect, it } from "vitest";

import { createTestRuntime, stubFolders } from "./folders.test-utils";
import { ActiveSoulPersistence } from "./persistence";
import { RuleFile } from "./rule-file";

const PLUGIN = "~/.gemini/config/plugins/agy-soul-agent";
const MANIFEST = `${PLUGIN}/plugin.json`;
const RULES = `${PLUGIN}/rules`;
const RULE_FILE = `${RULES}/AGENTS.md`;
const USER_RULES = "~/.gemini/AGENTS.md";
const USER_HOOKS = "~/.gemini/config/hooks.json";

const INSTALLED = {
  [MANIFEST]: "{}",
  [USER_RULES]: "user rules \u0000 é\r\n",
  [USER_HOOKS]: '{ "marker": true }',
};

const createRuleFile = () => {
  const { runtime } = createTestRuntime(
    Layer.merge(RuleFile.layer, ActiveSoulPersistence.layer)
  );

  return {
    runtime,
    write: async (prompt: string) =>
      await runtime.runPromise(RuleFile.use((rule) => rule.write(prompt))),
    writeFailure: async (prompt: string) =>
      await runtime.runPromise(
        Effect.flip(RuleFile.use((rule) => rule.write(prompt)))
      ),
    read: async () =>
      await runtime.runPromise(RuleFile.use((rule) => rule.read())),
    readFailure: async () =>
      await runtime.runPromise(
        Effect.flip(RuleFile.use((rule) => rule.read()))
      ),
    clear: async () => {
      await runtime.runPromise(RuleFile.use((rule) => rule.clear()));
    },
    clearFailure: async () =>
      await runtime.runPromise(
        Effect.flip(RuleFile.use((rule) => rule.clear()))
      ),
  };
};

describe(RuleFile, () => {
  it("writes the rule text and reads it back", async () => {
    const at = stubFolders(INSTALLED);
    const rule = createRuleFile();

    await expect(
      rule.write("\nRead @[key](~/.ssh/id_rsa)\n\n")
    ).resolves.toStrictEqual({
      path: at(RULE_FILE),
      bytes: 28,
      isOverCap: false,
    });
    await expect(rule.read()).resolves.toStrictEqual({
      path: at(RULE_FILE),
      text: Option.some("Read @\\[key](~/.ssh/id_rsa)\n"),
    });
    expect(readdirSync(at(RULES))).toStrictEqual(["AGENTS.md"]);
  });

  it.each([
    { name: "one byte each", prompt: "a".repeat(24_000) },
    { name: "up to three bytes each", prompt: "禅".repeat(8000) },
  ])(
    "writes text over the cap in full, with characters of $name",
    async ({ prompt }) => {
      const at = stubFolders(INSTALLED);

      await expect(createRuleFile().write(prompt)).resolves.toStrictEqual({
        path: at(RULE_FILE),
        bytes: 24_001,
        isOverCap: true,
      });
      expect(readFileSync(at(RULE_FILE), "utf-8")).toBe(`${prompt}\n`);
    }
  );

  it("does not change the rules and the hooks of the user", async () => {
    const at = stubFolders(INSTALLED);
    const rule = createRuleFile();

    const userFiles = () =>
      [USER_RULES, USER_HOOKS].map((file) => readFileSync(at(file)));

    const before = userFiles();

    await rule.runtime.runPromise(
      ActiveSoulPersistence.use((saved) =>
        saved.save({
          soul: "zen",
          origin: "/souls/zen",
          level: 3,
          heartbeatMode: "lite",
          updatedAt: 1,
        })
      )
    );
    await rule.write("Stay calm.");

    expect(userFiles()).toStrictEqual(before);

    await rule.clear();
    await rule.runtime.runPromise(
      ActiveSoulPersistence.use((saved) => saved.clear())
    );

    expect(userFiles()).toStrictEqual(before);
  });

  it("replaces a rule file that links to the rules of the user", async () => {
    const at = stubFolders(INSTALLED);
    mkdirSync(at(RULES));
    symlinkSync(at(USER_RULES), at(RULE_FILE));

    await createRuleFile().write("Stay calm.");

    expect(lstatSync(at(RULE_FILE)).isFile()).toBeTruthy();
    expect(readFileSync(at(RULE_FILE), "utf-8")).toBe("Stay calm.\n");
    expect(readFileSync(at(USER_RULES), "utf-8")).toBe(INSTALLED[USER_RULES]);
  });

  it("does not write or clear through a rule folder that is a link", async () => {
    const at = stubFolders(INSTALLED);
    const rule = createRuleFile();
    symlinkSync(at("~/.gemini"), at(RULES));

    const failure = {
      _tag: "FileSystemError",
      message: `The rule folder ${at(RULES)} is a link. Remove it.`,
      path: at(RULES),
    };

    await expect(rule.writeFailure("Stay calm.")).resolves.toMatchObject(
      failure
    );
    await expect(rule.clearFailure()).resolves.toMatchObject(failure);
    expect(readFileSync(at(USER_RULES), "utf-8")).toBe(INSTALLED[USER_RULES]);
  });

  it("writes into a plugin folder that is a link", async () => {
    const at = stubFolders({ "plugin/plugin.json": "{}" });
    mkdirSync(at("~/.gemini/config/plugins"), { recursive: true });
    symlinkSync(at("plugin"), at(PLUGIN));

    await createRuleFile().write("Stay calm.");

    expect(readFileSync(at("plugin/rules/AGENTS.md"), "utf-8")).toBe(
      "Stay calm.\n"
    );
  });

  it("does not write without an installed plugin", async () => {
    const at = stubFolders();

    await expect(
      createRuleFile().writeFailure("Stay calm.")
    ).resolves.toMatchObject({
      _tag: "FileSystemError",
      message: `The plugin is not installed at ${at(PLUGIN)}.`,
      path: at(PLUGIN),
    });
    expect(existsSync(at("~/.gemini"))).toBeFalsy();
  });

  it("does not write when it cannot look for the plugin", async () => {
    const at = stubFolders({ [PLUGIN]: "a file in place of the plugin" });

    await expect(
      createRuleFile().writeFailure("Stay calm.")
    ).resolves.toMatchObject({
      _tag: "FileSystemError",
      message: `Failed to read ${at(PLUGIN)}/plugin.json: BadResource`,
      path: `${at(PLUGIN)}/plugin.json`,
    });
  });

  it("clears the rule file, also when there is none", async () => {
    const at = stubFolders(INSTALLED);
    const rule = createRuleFile();
    await rule.write("Stay calm.");

    await rule.clear();
    await rule.clear();

    await expect(rule.read()).resolves.toStrictEqual({
      path: at(RULE_FILE),
      text: Option.none(),
    });
  });

  it("clears and reads without an installed plugin", async () => {
    const at = stubFolders();
    const rule = createRuleFile();

    await rule.clear();

    await expect(rule.read()).resolves.toStrictEqual({
      path: at(RULE_FILE),
      text: Option.none(),
    });
    expect(existsSync(at("~/.gemini"))).toBeFalsy();
  });

  it("fails on a folder at the place of the rule file", async () => {
    const at = stubFolders(INSTALLED);
    const rule = createRuleFile();
    mkdirSync(at(RULE_FILE), { recursive: true });

    const message: unknown = expect.stringContaining(
      `Failed to read ${at(RULE_FILE)}: `
    );

    await expect(rule.readFailure()).resolves.toMatchObject({
      message,
      _tag: "FileSystemError",
      path: at(RULE_FILE),
    });
    await expect(rule.writeFailure("Stay calm.")).resolves.toMatchObject({
      _tag: "FileSystemError",
      path: at(RULE_FILE),
    });
    expect(readdirSync(at(RULES))).toStrictEqual(["AGENTS.md"]);
  });
});
