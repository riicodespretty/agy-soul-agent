import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { layer as NodeServicesLayer } from "@effect/platform-node/NodeServices";
import { Effect, Exit, Layer } from "effect";
import * as TestConsole from "effect/testing/TestConsole";
import { describe, expect, it } from "vitest";

import { version } from "../package.json";
import { runCli } from "./cli";
import { createTestRuntime, stubFolders } from "./folders.test-utils";
import { SoulSpecLoader } from "./loader";
import { ActiveSoulPersistence } from "./persistence";
import { RuleFile } from "./rule-file";

const PLUGIN = "~/.gemini/config/plugins/agy-soul-agent";
const PLUGIN_MANIFEST = `${PLUGIN}/plugin.json`;
const RULE_FILE = `${PLUGIN}/rules/AGENTS.md`;
const SAVED_SOUL = "~/.gemini/config/agy-soul-agent/active-soul.json";
const SOULS = "~/.openclaw/souls/clawsouls";
const ZEN = `${SOULS}/zen`;

const NO_LEVEL = "Heartbeats need level 3, so none will come.";
const NO_TEXT = "This soul has no heartbeat text, so none will come.";
const NEW_SESSION = "Start a new session to load it.";

const FILES = {
  [PLUGIN_MANIFEST]: "{}",
  [`${ZEN}/soul.json`]:
    '{ "name": "zen", "displayName": "Zen", "disclosure": { "summary": "Breathes" }, "description": "Unused" }',
  [`${ZEN}/SOUL.md`]: "Breathe.",
  [`${ZEN}/HEARTBEAT.md`]: "Still calm?",
  [`${SOULS}/riico/coder/soul.json`]:
    '{ "name": "coder", "displayName": "Coder", "description": "Writes code" }',
  [`${SOULS}/riico/coder/SOUL.md`]: "Write code.",
};

const Services = Layer.mergeAll(
  SoulSpecLoader.layer,
  ActiveSoulPersistence.layer,
  RuleFile.layer
);

const openTerminal = (
  files: Record<string, string> = FILES,
  services: typeof Services = Services
) => {
  const at = stubFolders(files);

  const run = async (...args: string[]) => {
    const { runtime } = createTestRuntime(
      Layer.mergeAll(services, NodeServicesLayer, TestConsole.layer)
    );

    return await runtime.runPromise(
      Effect.gen(function* runAndRead() {
        const exit = yield* Effect.exit(runCli(args));
        const stdout = yield* TestConsole.logLines;
        const stderr = yield* TestConsole.errorLines;

        return {
          isSuccess: Exit.isSuccess(exit),
          stdout: stdout.join("\n"),
          stderr: stderr.join("\n"),
        };
      })
    );
  };

  const snapshot = () => {
    const home = at("~/");

    return Object.fromEntries(
      readdirSync(home, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => {
          const file = path.join(entry.parentPath, entry.name);

          return [file, readFileSync(file, "utf-8")];
        })
    );
  };

  const ruleLine = () => {
    const { byteLength } = readFileSync(at(RULE_FILE));

    return `Rule file: ${at(RULE_FILE)} (${byteLength} of 24000 bytes).`;
  };

  return { at, ruleLine, run, snapshot };
};

const succeeded = (...lines: string[]) => ({
  isSuccess: true,
  stdout: lines.join("\n"),
  stderr: "",
});

const failed = (message: string) => ({
  isSuccess: false,
  stdout: "",
  stderr: `Error: ${message}`,
});

describe("list", () => {
  it("prints the key, the name and the summary of each soul", async () => {
    const { run } = openTerminal();

    await expect(run("list")).resolves.toStrictEqual(
      succeeded(
        "riico/coder — Coder",
        "  Writes code",
        "zen — Zen",
        "  Breathes"
      )
    );
  });

  it("prints no empty line for a soul without a summary", async () => {
    const { run } = openTerminal({
      [`${ZEN}/soul.json`]: '{ "name": "zen", "displayName": "Zen" }',
    });

    await expect(run("list")).resolves.toStrictEqual(succeeded("zen — Zen"));
  });

  it("removes control characters, but keeps tabs", async () => {
    const { run } = openTerminal({
      [`${ZEN}/soul.json`]:
        '{ "displayName": "\\u001b[31mZen\\u0007", "description": "a\\tb" }',
    });

    await expect(run("list")).resolves.toStrictEqual(
      succeeded("zen — [31mZen", "  a\tb")
    );
  });

  it("says that there are no souls", async () => {
    const { run } = openTerminal({});

    await expect(run("list")).resolves.toStrictEqual(
      succeeded("No souls found.")
    );
  });
});

describe("use", () => {
  it("activates a soul at level 3 with lite heartbeats by default", async () => {
    const { ruleLine, run } = openTerminal();
    const result = await run("use", "zen");

    expect(result).toStrictEqual(
      succeeded(
        "Soul active: Zen (zen), level 3, heartbeat lite.",
        ruleLine(),
        NEW_SESSION
      )
    );
  });

  it("obeys --level and --heartbeat", async () => {
    const { ruleLine, run } = openTerminal();
    await run("use", "zen", "--heartbeat", "full");
    const result = await run("use", "zen", "--level", "2", "--heartbeat", "9");

    expect(result).toStrictEqual(
      succeeded(
        "Soul active: Zen (zen), level 2, heartbeat 9.",
        ruleLine(),
        NEW_SESSION,
        NO_LEVEL
      )
    );
  });

  it("gives the same result for --level 3 as without it", async () => {
    const { run } = openTerminal();
    const byDefault = await run("use", "zen");

    await expect(run("use", "zen", "--level", "3")).resolves.toStrictEqual(
      byDefault
    );
  });

  it("writes only the manifest texts at level 1", async () => {
    const { at, run } = openTerminal();

    await expect(run("use", "zen", "--level", "1")).resolves.toMatchObject({
      isSuccess: true,
    });
    expect(readFileSync(at(RULE_FILE), "utf-8")).not.toContain("Breathe.");
  });

  it("keeps the heartbeat mode of the earlier soul", async () => {
    const { run } = openTerminal();
    await run("use", "zen", "--heartbeat", "full");
    const { stdout } = await run("use", "riico/coder");

    expect(stdout).toContain(
      "Soul active: Coder (riico/coder), level 3, heartbeat full."
    );
  });

  it.each([
    { name: "no", file: "NOTES.md" },
    { name: "a blank", file: "HEARTBEAT.md" },
  ])("tells that a soul has $name heartbeat text", async ({ file }) => {
    const { run } = openTerminal({
      [PLUGIN_MANIFEST]: "{}",
      [`${ZEN}/soul.json`]: '{ "displayName": "Zen" }',
      [`${ZEN}/SOUL.md`]: "Breathe.",
      [`${ZEN}/${file}`]: " \n",
    });

    const { stdout } = await run("use", "zen");

    expect(stdout.split("\n").slice(2)).toStrictEqual([NEW_SESSION, NO_TEXT]);
  });

  it("does not talk about heartbeats that are off", async () => {
    const { run } = openTerminal();

    const { stdout } = await run(
      "use",
      "zen",
      "--level",
      "1",
      "--heartbeat",
      "off"
    );

    expect(stdout.split("\n").slice(2)).toStrictEqual([NEW_SESSION]);
  });

  it("fails when the plugin is not installed", async () => {
    const { at, run } = openTerminal();
    rmSync(at(PLUGIN_MANIFEST));

    await expect(run("use", "zen")).resolves.toStrictEqual(
      failed(`The plugin is not installed at ${at(PLUGIN)}.`)
    );
  });

  it("removes control characters from an error", async () => {
    const { run } = openTerminal();

    await expect(run("use", "\u001B[2Jzen")).resolves.toStrictEqual(
      failed('Soul "[2Jzen" not found')
    );
  });
});

describe("a rule file over the cap", () => {
  it("gives a warning from use, sync and info, and they succeed", async () => {
    const { at, run } = openTerminal({
      ...FILES,
      [`${ZEN}/SOUL.md`]: "a".repeat(24_000),
    });

    const results = [
      await run("use", "zen"),
      await run("sync"),
      await run("info"),
    ];

    const { byteLength } = readFileSync(at(RULE_FILE));
    const stderr = `Warning: the rule file has ${byteLength} bytes. Antigravity cuts it at 24000 bytes, so the end of the soul is lost. Use a lower --level or a shorter soul.`;

    expect(byteLength).toBeGreaterThan(24_000);

    for (const result of results) {
      expect(result).toMatchObject({ isSuccess: true, stderr });
      expect(result.stdout).toContain(`(${byteLength} of 24000 bytes)`);
    }
  });
});

describe("info", () => {
  it("shows the saved soul and the size of the rule file", async () => {
    const { at, ruleLine, run } = openTerminal();
    await run("use", "zen", "--heartbeat", "9");

    await expect(run("info")).resolves.toStrictEqual(
      succeeded(
        "Soul: zen",
        `Folder: ${at(ZEN)}`,
        "Level: 3",
        "Heartbeat mode: 9",
        ruleLine()
      )
    );
  });

  it("adds the text of the rule file with --full", async () => {
    const { at, run } = openTerminal();
    await run("use", "zen");
    const short = await run("info");
    const rule = readFileSync(at(RULE_FILE), "utf-8");

    await expect(run("info", "--full")).resolves.toStrictEqual(
      succeeded(short.stdout, "", rule.trimEnd())
    );
  });

  it.each([{ args: [] }, { args: ["--full"] }])(
    "says that the rule file is missing with $args",
    async ({ args }) => {
      const { at, run } = openTerminal();
      await run("use", "zen");
      rmSync(at(RULE_FILE));

      const { stdout, stderr } = await run("info", ...args);

      expect(stdout.split("\n").slice(4)).toStrictEqual([
        `Rule file: missing at ${at(RULE_FILE)}. Run sync.`,
      ]);
      expect(stderr).toBe("");
    }
  );

  it("says that no soul is active", async () => {
    const { run } = openTerminal();

    await expect(run("info")).resolves.toStrictEqual(
      succeeded("No active soul.")
    );
  });

  it("fails when the saved soul is invalid", async () => {
    const { at, run } = openTerminal({ ...FILES, [SAVED_SOUL]: "[]" });
    const result = await run("info");

    expect(result).toMatchObject({ isSuccess: false, stdout: "" });
    expect(result.stderr).toMatch(/^Error: Failed to load the saved soul: /u);
    expect(readFileSync(at(SAVED_SOUL), "utf-8")).toBe("[]");
  });
});

describe("heartbeat", () => {
  it.each(["off", "lite", "full", "1"])("sets the mode %s", async (mode) => {
    const { run } = openTerminal();
    await run("use", "zen", "--heartbeat", "9");

    await expect(run("heartbeat", mode)).resolves.toStrictEqual(
      succeeded(`Heartbeat mode: ${mode}.`)
    );

    const { stdout } = await run("info");

    expect(stdout).toContain(`Heartbeat mode: ${mode}\n`);
  });

  it("tells why no heartbeat will come", async () => {
    const { run } = openTerminal();
    await run("use", "zen", "--level", "2");

    await expect(run("heartbeat", "full")).resolves.toStrictEqual(
      succeeded("Heartbeat mode: full.", NO_LEVEL)
    );
  });
});

describe("sync", () => {
  it("writes the same bytes again after the rule file is deleted", async () => {
    const { at, run } = openTerminal();
    const used = await run("use", "zen");
    const rule = readFileSync(at(RULE_FILE));
    rmSync(at(RULE_FILE));

    await expect(run("sync")).resolves.toStrictEqual(used);
    expect(readFileSync(at(RULE_FILE))).toStrictEqual(rule);
  });

  it("loads the changed texts of the soul", async () => {
    const { at, run } = openTerminal();
    await run("use", "zen");
    writeFileSync(at(`${ZEN}/SOUL.md`), "Breathe out.");
    writeFileSync(at(`${ZEN}/HEARTBEAT.md`), "New beat.");
    await run("sync");

    expect(readFileSync(at(RULE_FILE), "utf-8")).toContain("Breathe out.");
    expect(readFileSync(at(SAVED_SOUL), "utf-8")).toContain("New beat.");
  });
});

describe("clear", () => {
  it("removes the soul, also a second time", async () => {
    const { run, snapshot } = openTerminal();
    const before = snapshot();
    await run("use", "zen");

    const cleared = succeeded("Soul cleared. Start a new session to drop it.");

    await expect(run("clear")).resolves.toStrictEqual(cleared);
    await expect(run("clear")).resolves.toStrictEqual(cleared);
    expect(snapshot()).toStrictEqual(before);
  });
});

describe(runCli, () => {
  it.each([
    { args: ["sync"], message: "No active soul. Run use <name> first." },
    {
      args: ["heartbeat", "lite"],
      message: "No active soul. Run use <name> first.",
    },
    { args: ["use", "nope"], message: 'Soul "nope" not found' },
  ])("prints one error for $args", async ({ args, message }) => {
    const { run, snapshot } = openTerminal();
    const before = snapshot();

    await expect(run(...args)).resolves.toStrictEqual(failed(message));
    expect(snapshot()).toStrictEqual(before);
  });

  it.each([
    { args: ["use", "zen", "--level", "4"], reason: "level" },
    { args: ["use", "zen", "--heartbeat", "0"], reason: "heartbeat" },
    { args: ["use", "zen", "--heartbeat", "1.5"], reason: "heartbeat" },
    { args: ["use", "zen", "--heartbeat", "often"], reason: "heartbeat" },
    { args: ["heartbeat", "0"], reason: "mode" },
    { args: ["use"], reason: "name" },
    { args: ["dance"], reason: "dance" },
  ])(
    "rejects $args on stderr and changes no file",
    async ({ args, reason }) => {
      const { run, snapshot } = openTerminal();
      await run("use", "zen");
      const before = snapshot();

      const { stderr, ...result } = await run(...args);
      const [help, ...errors] = stderr.split("ERROR");

      expect(result).toStrictEqual({ isSuccess: false, stdout: "" });
      expect(help).toContain("USAGE");
      expect(errors).toStrictEqual([expect.stringContaining(reason)]);
      expect(stderr).not.toContain("Error: ");
      expect(snapshot()).toStrictEqual(before);
    }
  );

  it("prints the help on stdout", async () => {
    const { run } = openTerminal();
    const { isSuccess, stderr, stdout } = await run("--help");

    expect(isSuccess).toBeTruthy();
    expect(stderr).toBe("");

    for (const command of [
      "list",
      "use",
      "info",
      "heartbeat",
      "sync",
      "clear",
    ]) {
      expect(stdout).toMatch(new RegExp(`^ +${command} +[A-Z]`, "mu"));
    }
  });

  it.each([
    { args: ["--help"], lines: ["Give Antigravity a SoulSpec persona"] },
    {
      args: ["use", "--help"],
      lines: [
        "The key or the name of the soul",
        "How much of the soul to load",
        "off, lite, full, or N for every N model calls",
      ],
    },
    {
      args: ["heartbeat", "--help"],
      lines: ["off, lite, full, or N for every N model calls"],
    },
    { args: ["info", "--help"], lines: ["Add the text of the rule file"] },
  ])("explains the inputs with $args", async ({ args, lines }) => {
    const { run } = openTerminal();
    const { stdout } = await run(...args);

    expect(lines.filter((line) => !stdout.includes(line))).toStrictEqual([]);
  });

  it("prints the version of the package", async () => {
    const { run } = openTerminal();

    await expect(run("--version")).resolves.toStrictEqual(
      succeeded(`soul v${version}`)
    );
  });

  it("prints a defect on stderr", async () => {
    const { run } = openTerminal(
      FILES,
      Layer.mergeAll(
        SoulSpecLoader.layer,
        ActiveSoulPersistence.layer,
        Layer.succeed(RuleFile, {
          write: () => Effect.die(new Error("broken")),
          read: () => Effect.die(new Error("broken")),
          clear: () => Effect.die(new Error("broken")),
        })
      )
    );

    await expect(run("clear")).resolves.toStrictEqual(failed("broken"));
  });
});
