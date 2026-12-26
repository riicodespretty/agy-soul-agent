import { accessSync, constants, existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import hooks from "../hooks.json";
import { version } from "../package.json";
import plugin from "../plugin.json";

const ROOT = path.resolve(import.meta.dirname, "..");

const PLUGIN_KEYS = new Set([
  "$schema",
  "author",
  "description",
  "displayName",
  "keywords",
  "license",
  "name",
  "repository",
  "version",
]);

describe("plugin.json", () => {
  it("has only known keys", () => {
    expect(
      Object.keys(plugin).filter((key) => !PLUGIN_KEYS.has(key))
    ).toStrictEqual([]);
  });

  it("has a kebab-case name", () => {
    expect(plugin.name).toMatch(/^[a-z\d]+(?:-[a-z\d]+)*$/u);
  });

  it("has the version of package.json", () => {
    expect(plugin.version).toBe(version);
  });
});

describe("hooks.json", () => {
  it("has one named group with a flat list of commands", () => {
    const text: unknown = expect.any(String);
    const seconds: unknown = expect.any(Number);

    expect(Object.values(hooks)).toStrictEqual([
      {
        PreInvocation: [
          {
            type: "command",
            command: text,
            timeout: seconds,
          },
        ],
      },
    ]);
  });

  it("starts a script that the plugin has", () => {
    const scripts = hooks["agy-soul-heartbeat"].PreInvocation.map(
      ({ command }) => command.replace(/^bun /u, "")
    );

    expect(
      scripts.filter((script) => !existsSync(path.join(ROOT, script)))
    ).toStrictEqual([]);
  });
});

describe("plugin files", () => {
  it("names the skill after its folder", () => {
    const skill = readFileSync(
      path.join(ROOT, "skills/soul/SKILL.md"),
      "utf-8"
    );

    expect(skill).toMatch(/^---\n(?:.+\n)*?name: soul\n/u);
  });

  it.each(["cli.mjs", "heartbeat-hook.mjs"])("can execute %s", (script) => {
    expect(() => {
      accessSync(path.join(ROOT, "scripts", script), constants.X_OK);
    }).not.toThrow();
  });

  it.each(["AGENTS.md", "GEMINI.md"])("has no %s at the root", (file) => {
    expect(existsSync(path.join(ROOT, file))).toBeFalsy();
  });
});
