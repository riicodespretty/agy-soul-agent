import { symlinkSync } from "node:fs";
import os from "node:os";

import { layer as NodeFileSystemLayer } from "@effect/platform-node/NodeFileSystem";
import { layer as NodePathLayer } from "@effect/platform-node/NodePath";
import { describe, it, expect, afterEach } from "@effect/vitest";
import { Effect, Layer, Schema } from "effect";
import { FileSystem } from "effect/FileSystem";
import { vi } from "vitest";

import { ManifestParseError } from "../errors";
import { DEFAULT_SOURCE, stubFolders } from "../folders.test-utils";
import { ActiveSoulSchema } from "../types";
import {
  resolveOsHomeDir,
  expandHome,
  parseManifest,
  readJsonFile,
  readSoulFile,
} from "./soul-fs";

describe(resolveOsHomeDir, () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns HOME when set", () => {
    vi.stubEnv("HOME", "/home/testuser");

    expect(resolveOsHomeDir(process.env)).toBe("/home/testuser");
  });

  it("returns USERPROFILE when HOME is not set", () => {
    vi.stubEnv("HOME", undefined);
    vi.stubEnv("USERPROFILE", "/Users/testuser");

    expect(resolveOsHomeDir(process.env)).toBe("/Users/testuser");
  });

  it("prefers HOME over USERPROFILE when both are set", () => {
    vi.stubEnv("HOME", "/home/testuser");
    vi.stubEnv("USERPROFILE", "/Users/testuser");

    expect(resolveOsHomeDir(process.env)).toBe("/home/testuser");
  });

  it("falls back to os.homedir() when neither HOME nor USERPROFILE is set", () => {
    vi.stubEnv("HOME", undefined);
    vi.stubEnv("USERPROFILE", undefined);

    expect(resolveOsHomeDir(process.env)).toBe(os.homedir());
  });

  it("handles empty HOME gracefully", () => {
    vi.stubEnv("HOME", "");

    expect(resolveOsHomeDir(process.env)).toBe("");
  });
});

describe(expandHome, () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.effect("returns the path unchanged when it does not start with ~/", () =>
    Effect.gen(function* expandAbsolutePath() {
      const result = yield* expandHome("/foo/bar").pipe(
        Effect.provide(NodePathLayer)
      );

      expect(result).toBe("/foo/bar");
    })
  );

  it.effect("returns the path unchanged when it is exactly ~ (no slash)", () =>
    Effect.gen(function* expandTilde() {
      const result = yield* expandHome("~").pipe(Effect.provide(NodePathLayer));

      expect(result).toBe("~");
    })
  );

  it.effect("expands ~/ to the home directory joined with the suffix", () => {
    vi.stubEnv("HOME", "/home/testuser");

    return Effect.gen(function* expandFolder() {
      const result = yield* expandHome("~/projects").pipe(
        Effect.provide(NodePathLayer)
      );

      expect(result).toBe("/home/testuser/projects");
    });
  });

  it.effect("handles deep paths after ~/", () => {
    vi.stubEnv("HOME", "/Users/me");

    return Effect.gen(function* expandDeepPath() {
      const result = yield* expandHome("~/a/b/c/d").pipe(
        Effect.provide(NodePathLayer)
      );

      expect(result).toBe("/Users/me/a/b/c/d");
    });
  });

  it.effect(
    "leaves paths that start with ~something (no slash) unchanged",
    () =>
      Effect.gen(function* expandOtherUser() {
        const result = yield* expandHome("~other/path").pipe(
          Effect.provide(NodePathLayer)
        );

        expect(result).toBe("~other/path");
      })
  );
});

const readFailure = async (file: string) =>
  await Effect.runPromise(
    Effect.gen(function* readBadFile() {
      const fs = yield* FileSystem;

      return yield* Effect.flip(readJsonFile(fs, file));
    }).pipe(Effect.provide(NodeFileSystemLayer))
  );

describe(readJsonFile, () => {
  it("tells a file with a JSON error from a file that it cannot read", async () => {
    const at = stubFolders({ "souls/a/soul.json": "{" });

    await expect(readFailure(at("souls/a/soul.json"))).resolves.toMatchObject({
      _tag: "ManifestParseError",
      path: at("souls/a/soul.json"),
    });
    await expect(readFailure(at("souls/b/soul.json"))).resolves.toMatchObject({
      _tag: "FileSystemError",
      message: `Failed to read ${at("souls/b/soul.json")}: NotFound`,
      path: at("souls/b/soul.json"),
    });
  });

  it("does not read a folder", async () => {
    const at = stubFolders({ "souls/a/soul.json": "{}" });

    await expect(readFailure(at("souls/a"))).resolves.toMatchObject({
      _tag: "FileSystemError",
      message: `Failed to read ${at("souls/a")}: BadResource`,
      path: at("souls/a"),
    });
  });
});

const readInside = (folder: string, file: string) =>
  Effect.gen(function* readFile() {
    return yield* readSoulFile(yield* FileSystem, folder, file);
  }).pipe(Effect.provide(Layer.merge(NodeFileSystemLayer, NodePathLayer)));

describe(readSoulFile, () => {
  it("reads a file, also through links that stay in a linked folder", async () => {
    const at = stubFolders({ "dev/zen/docs/SOUL.md": "Calm" });
    symlinkSync("docs/SOUL.md", at("dev/zen/SOUL.md"));
    symlinkSync(at("dev/zen"), at("zen"));

    await expect(
      Effect.runPromise(readInside(at("zen"), "SOUL.md"))
    ).resolves.toBe("Calm");
  });

  it.each([
    { link: "file.md", target: "private/secret.md", file: "file.md" },
    { link: "docs", target: "private", file: "docs/secret.md" },
    { link: "file.md", target: "zen-private/secret.md", file: "file.md" },
  ])(
    "does not read $file through a link to $target",
    async ({ link, target, file }) => {
      const at = stubFolders({
        "private/secret.md": "secret",
        "zen-private/secret.md": "secret",
        "zen/soul.json": "{}",
      });

      symlinkSync(at(target), at(`zen/${link}`));

      await expect(
        Effect.runPromise(Effect.flip(readInside(at("zen"), file)))
      ).resolves.toMatchObject({
        _tag: "FileSystemError",
        message: `Failed to read ${at("zen")}/${file}: a link leads out of the soul folder`,
      });
    }
  );

  it.each([
    { file: "docs", reason: "BadResource" },
    { file: "missing.md", reason: "NotFound" },
  ])("does not read $file: $reason", async ({ file, reason }) => {
    const at = stubFolders({ "zen/docs/SOUL.md": "Calm" });

    await expect(
      Effect.runPromise(Effect.flip(readInside(at("zen"), file)))
    ).resolves.toMatchObject({
      _tag: "FileSystemError",
      message: `Failed to read ${at("zen")}/${file}: ${reason}`,
    });
  });
});

const SOURCE: Readonly<Record<string, Schema.Json>> = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.JsonObject)
)(JSON.stringify(DEFAULT_SOURCE));

const failure = (raw: Schema.Json) =>
  Effect.runSync(Effect.flip(parseManifest(raw, "zen/soul.json")));

describe("parseManifest — Schema validation at the JSON boundary", () => {
  it("rejects a non-object (null) with ManifestParseError instead of crashing", () => {
    expect(failure(null)).toBeInstanceOf(ManifestParseError);
  });

  it("rejects a primitive (number) with ManifestParseError", () => {
    expect(failure(42)).toBeInstanceOf(ManifestParseError);
  });

  it("rejects a wrong-shape object (name is a number) with ManifestParseError", () => {
    expect(failure({ ...SOURCE, name: 123 })).toBeInstanceOf(
      ManifestParseError
    );
  });

  it("names the file and the reason", () => {
    expect(failure({ ...SOURCE, name: 123 }).message).toBe(
      'Failed to parse zen/soul.json: Expected string | undefined\n  at ["name"]'
    );
  });

  it("accepts a well-formed manifest object", () => {
    const manifest = Effect.runSync(parseManifest(SOURCE, "zen/soul.json"));

    expect(manifest.name).toBe(DEFAULT_SOURCE.name);
  });
});

const SAVED = {
  soul: "clawsouls/zen",
  origin: "/souls/zen",
  level: 3,
  heartbeatMode: "lite",
  updatedAt: 1,
};

const isSavedSoul = Schema.is(ActiveSoulSchema);

describe(ActiveSoulSchema, () => {
  it.each([
    {},
    { level: 1 },
    { level: 2 },
    { heartbeatMode: "off" },
    { heartbeatMode: 1 },
    { heartbeatContent: "Stay calm." },
  ])("accepts a saved soul with %o", (change) => {
    expect(isSavedSoul({ ...SAVED, ...change })).toBeTruthy();
  });

  it.each([
    { origin: "souls/zen" },
    { level: 0 },
    { level: 1.5 },
    { level: 4 },
    { heartbeatMode: "often" },
    { heartbeatMode: 0 },
    { heartbeatMode: 1.5 },
    { heartbeatContent: 1 },
  ])("refuses a saved soul with %o", (change) => {
    expect(isSavedSoul({ ...SAVED, ...change })).toBeFalsy();
  });

  it.each(Object.keys(SAVED))("refuses a saved soul without %s", (missing) => {
    const rest = Object.entries(SAVED).filter(([field]) => field !== missing);

    expect(isSavedSoul(Object.fromEntries(rest))).toBeFalsy();
  });
});
