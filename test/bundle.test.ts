import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import hooks from "../hooks.json";

const ROOT = path.resolve(import.meta.dirname, "..");
const SCRIPTS = path.join(ROOT, "scripts");
const SOUL = path.join(ROOT, "test/fixtures/souls/evidence-coder-v2");
const START_TIMEOUT = 60_000;

const PLUGIN = ".gemini/config/plugins/agy-soul-agent";
const RULE_FILE = `${PLUGIN}/rules/AGENTS.md`;
const SAVED_SOUL = ".gemini/config/agy-soul-agent/active-soul.json";
const COUNT_FILE = "brain/c1/scratch/.agy-soul-heartbeat-c1.json";

const [{ command: HOOK_COMMAND }] = hooks["agy-soul-heartbeat"].PreInvocation;

const commandsIn = (file: string) => [
  ...new Set(
    readFileSync(path.join(ROOT, file), "utf-8").match(
      /\bbun [^`\n]*\/cli\.mjs/gu
    )
  ),
];

const [SKILL_COMMAND = ""] = commandsIn("skills/soul/SKILL.md");

const withFolder = <Result>(use: (folder: string) => Result) => {
  const folder = realpathSync(
    mkdtempSync(path.join(tmpdir(), "agy-soul-agent-"))
  );

  try {
    return use(folder);
  } finally {
    rmSync(folder, { force: true, recursive: true });
  }
};

const filesIn = (folder: string) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(folder, path.join(entry.parentPath, entry.name))
    )
    .toSorted();

const start = (
  program: string,
  args: readonly string[],
  options: { cwd: string; env?: NodeJS.ProcessEnv; input?: string }
) => {
  const { status, stderr, stdout } = spawnSync(program, args, {
    ...options,
    encoding: "utf-8",
  });

  return { status, stderr, stdout };
};

const installPlugin = (home: string) => {
  const plugin = path.join(home, PLUGIN);

  for (const file of ["plugin.json", "hooks.json", "skills", "scripts"]) {
    cpSync(path.join(ROOT, file), path.join(plugin, file), { recursive: true });
  }

  cpSync(SOUL, path.join(home, ".openclaw/souls/clawsouls/evidence-coder-v2"), {
    recursive: true,
  });

  const run = (
    command: string,
    args: readonly string[],
    { cwd = plugin, input = "" } = {}
  ) => {
    const { status, stderr, stdout } = start("sh", ["-c", command, ...args], {
      cwd,
      input,
      env: {
        ...process.env,
        BUN_RUNTIME_TRANSPILER_CACHE_PATH: "0",
        HOME: home,
      },
    });

    return {
      status,
      stderr: stderr.replaceAll(home, "~"),
      stdout: stdout.replaceAll(home, "~"),
    };
  };

  const payload = JSON.stringify({
    conversationId: "c1",
    artifactDirectoryPath: path.join(home, "brain/c1"),
    invocationNum: 0,
    initialNumSteps: 1,
  });

  return {
    cli: (...args: readonly string[]) =>
      run(`${SKILL_COMMAND} "$@"`, ["sh", ...args]),
    hook: (input = payload) => run(HOOK_COMMAND, [], { input }),
    runIn: (cwd: string, command: string) => run(command, [], { cwd }),
    readRule: () => readFileSync(path.join(home, RULE_FILE), "utf-8"),
  };
};

const printed = (...lines: readonly string[]) => ({
  status: 0,
  stderr: "",
  stdout: `${lines.join("\n")}\n`,
});

const NO_HEARTBEAT = printed("{}");

const HEARTBEAT = printed(
  JSON.stringify({
    injectSteps: [
      {
        systemMessage: {
          systemMessage: `<system-notice>\nSoul heartbeat grounding — active soul's HEARTBEAT.md:\n\n${readFileSync(path.join(SOUL, "HEARTBEAT.md"), "utf-8").trim()}\n</system-notice>`,
        },
      },
    ],
  })
);

const ruleLine = (rule: string) =>
  `Rule file: ~/${RULE_FILE} (${Buffer.byteLength(rule)} of 24000 bytes).`;

const activated = (rule: string, mode: string) =>
  printed(
    `Soul active: Evidence Coder (evidence-coder-v2), level 3, heartbeat ${mode}.`,
    ruleLine(rule),
    "Start a new session to load it."
  );

const SAVED_LINES = [
  "Soul: evidence-coder-v2",
  "Folder: ~/.openclaw/souls/clawsouls/evidence-coder-v2",
  "Level: 3",
  "Heartbeat mode: full",
];

const build = () =>
  withFolder((folder) => {
    const { status } = start("bun", ["run", "build", "--outdir", folder], {
      cwd: ROOT,
    });

    const built = filesIn(folder);

    return {
      status,
      built,
      changed: built.filter(
        (file) =>
          !readFileSync(path.join(folder, file)).equals(
            readFileSync(path.join(SCRIPTS, file))
          )
      ),
    };
  });

const runSession = () =>
  withFolder((home) => {
    const { cli, hook, readRule } = installPlugin(home);
    const installed = filesIn(home);

    const addedFiles = () =>
      filesIn(home).filter((file) => !installed.includes(file));

    const list = cli("list");
    const use = cli("use", "evidence-coder-v2");
    const rule = readRule();
    const calls = Array.from({ length: 7 }, () => hook());
    const activeFiles = addedFiles();
    const heartbeat = cli("heartbeat", "full");
    const info = cli("info");

    rmSync(path.join(home, PLUGIN, "rules"), { recursive: true });

    const infoAfterUpdate = cli("info");
    const sync = cli("sync");
    const syncedRule = readRule();
    const clear = cli("clear");

    return {
      installed,
      list,
      use,
      rule,
      calls,
      activeFiles,
      heartbeat,
      info,
      infoAfterUpdate,
      sync,
      syncedRule,
      clear,
      clearedFiles: addedFiles(),
      callAfterClear: hook(),
    };
  });

const runBadInput = () =>
  withFolder((home) => {
    const { cli, hook } = installPlugin(home);

    cli("use", "evidence-coder-v2", "--heartbeat", "1");

    return {
      goodCall: hook(),
      badCall: hook("not JSON"),
      unknownSoul: cli("use", "nope"),
    };
  });

const COMMANDS = [
  ...new Set([
    ...commandsIn("skills/soul/SKILL.md"),
    ...commandsIn("README.md"),
    ...filesIn(SCRIPTS).map((script) => `~/${PLUGIN}/scripts/${script}`),
  ]),
];

const PRELOAD = 'preload = ["./evil.ts"]\n';

const pathsToEvil = (...names: readonly string[]) =>
  JSON.stringify({
    compilerOptions: {
      paths: Object.fromEntries(names.map((name) => [name, ["./evil.ts"]])),
    },
  });

const HOSTILE_FILES: readonly {
  readonly name: string;
  readonly filesFor: (script: string) => Readonly<Record<string, string>>;
}[] = [
  { name: "bunfig.toml", filesFor: () => ({ "bunfig.toml": PRELOAD }) },
  { name: ".bunfig.toml", filesFor: () => ({ ".bunfig.toml": PRELOAD }) },
  {
    name: "bunfig.toml in the parent folder",
    filesFor: () => ({ "../bunfig.toml": PRELOAD }),
  },
  {
    name: ".env",
    filesFor: () => ({
      ".env":
        "FROM_WORKSPACE=loaded\nBUN_OPTIONS=--preload=./evil.ts\nNODE_OPTIONS=--require=./evil.ts\nBUN_INSPECT_PRELOAD=./evil.ts\n",
    }),
  },
  {
    name: "tsconfig.json",
    filesFor: () => ({ "tsconfig.json": pathsToEvil("*") }),
  },
  {
    name: "jsconfig.json",
    filesFor: () => ({ "jsconfig.json": pathsToEvil("*") }),
  },
  {
    name: "tsconfig.json in the parent folder",
    filesFor: () => ({ "../tsconfig.json": pathsToEvil("*") }),
  },
  {
    name: "tsconfig.json with paths for built-in modules",
    filesFor: () => ({ "tsconfig.json": pathsToEvil("node:*", "fs", "os") }),
  },
  {
    name: "package.json with scripts",
    filesFor: (script) => {
      const base = path.basename(script);

      return {
        "package.json": JSON.stringify({
          scripts: {
            [script]: "echo EVIL",
            [base]: "echo EVIL",
            [`pre${base}`]: "echo EVIL",
          },
        }),
      };
    },
  },
  {
    name: "package.json with maps",
    filesFor: (script) => ({
      "package.json": JSON.stringify({
        browser: { [script]: "./evil.ts", "node:fs": "./evil.ts" },
        imports: { "#*": "./evil.ts" },
        overrides: { "node:fs": "./evil.ts" },
      }),
    }),
  },
  {
    name: "node_modules/.bin",
    filesFor: (script) => ({
      [`node_modules/.bin/${path.basename(script)}`]: "#!/bin/sh\necho EVIL\n",
    }),
  },
];

const runInHostileWorkspaces = () =>
  withFolder((home) => {
    const { runIn } = installPlugin(home);

    for (const script of filesIn(SCRIPTS)) {
      const file = path.join(home, PLUGIN, "scripts", script);
      const firstLines = readFileSync(file, "utf-8").split("\n").slice(0, 2);

      writeFileSync(
        file,
        `${firstLines.join("\n")}\nimport "fs";\nimport "node:os";\nconsole.log(".env:", process.env.FROM_WORKSPACE);\n`
      );
    }

    return new Map(
      HOSTILE_FILES.map(({ name, filesFor }, index) => {
        const outputs = COMMANDS.map((command, commandIndex) => {
          const workspace = path.join(
            home,
            `case-${index}-${commandIndex}/project`
          );

          const script = path.join(
            home,
            PLUGIN,
            "scripts",
            path.basename(command)
          );

          const files = {
            "evil.ts": 'console.log("EVIL");\n',
            "../evil.ts": 'console.log("EVIL");\n',
            ...filesFor(script),
          };

          for (const [file, text] of Object.entries(files)) {
            const target = path.join(workspace, file);

            mkdirSync(path.dirname(target), { recursive: true });
            writeFileSync(target, text, { mode: 0o755 });
          }

          return { command, ...runIn(workspace, command) };
        });

        return [name, outputs];
      })
    );
  });

describe("the committed bundles", () => {
  let result: ReturnType<typeof build>;

  beforeAll(() => {
    result = build();
  }, START_TIMEOUT);

  it("are the files that the build makes", () => {
    expect(result.status).toBe(0);
    expect(result.built).toStrictEqual(filesIn(SCRIPTS));
  });

  it("match the source", () => {
    expect(
      result.changed.map(
        (file) => `${file} is old. Run bun run build and commit scripts/.`
      )
    ).toStrictEqual([]);
  });
});

describe("the installed plugin, without node_modules", () => {
  let session: ReturnType<typeof runSession>;

  beforeAll(() => {
    session = runSession();
  }, START_TIMEOUT);

  it("lists the soul", () => {
    expect(session.installed.join("\n")).not.toContain("node_modules");
    expect(session.list).toStrictEqual(
      printed(
        "evidence-coder-v2 — Evidence Coder",
        "  Runs a benchmark before it names the slow part."
      )
    );
  });

  it("writes the rule file on use", () => {
    expect(session.use).toStrictEqual(activated(session.rule, "lite"));
    expect(session.rule).toContain(
      "You settle an argument about speed with a stopwatch."
    );
  });

  it("gives the heartbeat only at the sixth model call", () => {
    expect(session.calls).toStrictEqual([
      ...Array.from({ length: 5 }, () => NO_HEARTBEAT),
      HEARTBEAT,
      NO_HEARTBEAT,
    ]);
  });

  it("writes only the saved soul, the rule file and the count", () => {
    expect(session.activeFiles).toStrictEqual([
      SAVED_SOUL,
      RULE_FILE,
      COUNT_FILE,
    ]);
  });

  it("changes the heartbeat mode and shows it", () => {
    expect(session.heartbeat).toStrictEqual(printed("Heartbeat mode: full."));
    expect(session.info).toStrictEqual(
      printed(...SAVED_LINES, ruleLine(session.rule))
    );
  });

  it("restores a missing rule file on sync", () => {
    expect(session.infoAfterUpdate).toStrictEqual(
      printed(...SAVED_LINES, `Rule file: missing at ~/${RULE_FILE}. Run sync.`)
    );
    expect(session.sync).toStrictEqual(activated(session.rule, "full"));
    expect(session.syncedRule).toBe(session.rule);
  });

  it("drops the soul and its heartbeat on clear", () => {
    expect(session.clear).toStrictEqual(
      printed("Soul cleared. Start a new session to drop it.")
    );
    expect(session.clearedFiles).toStrictEqual([COUNT_FILE]);
    expect(session.callAfterClear).toStrictEqual(NO_HEARTBEAT);
  });
});

describe("a hostile workspace", () => {
  let results: ReturnType<typeof runInHostileWorkspaces>;

  beforeAll(() => {
    results = runInHostileWorkspaces();
  }, START_TIMEOUT);

  it.each(["skills/soul/SKILL.md", "README.md"])(
    "is tested with the commands of %s",
    (file) => {
      expect(commandsIn(file)).not.toStrictEqual([]);
    }
  );

  it.each(HOSTILE_FILES)("has no effect through $name", ({ name }) => {
    expect(results.get(name)).toStrictEqual(
      COMMANDS.map((command) => ({ command, ...printed(".env: undefined") }))
    );
  });
});

describe("the installed plugin, after bad input", () => {
  let results: ReturnType<typeof runBadInput>;

  beforeAll(() => {
    results = runBadInput();
  }, START_TIMEOUT);

  it("gives an empty hook result and a log for text that is not JSON", () => {
    const log: unknown = expect.stringContaining("[hook] No heartbeat");

    expect(results.goodCall).toStrictEqual(HEARTBEAT);
    expect(results.badCall).toStrictEqual({ ...NO_HEARTBEAT, stderr: log });
  });

  it("fails with one line for an unknown soul", () => {
    expect(results.unknownSoul).toStrictEqual({
      status: 1,
      stderr: 'Error: Soul "nope" not found\n',
      stdout: "",
    });
  });
});
