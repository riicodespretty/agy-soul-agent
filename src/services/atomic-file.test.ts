import {
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { setImmediate } from "node:timers/promises";

import { Effect, Exit, Layer } from "effect";
import { FileSystem } from "effect/FileSystem";
import { describe, expect, it } from "vitest";

import { createTestRuntime, stubFolders } from "../folders.test-utils";
import { writeFileAtomic } from "./atomic-file";

const write = async (
  file: string,
  text: string,
  change: (fs: FileSystem) => Partial<FileSystem> = () => ({}),
  signal?: AbortSignal
) =>
  await createTestRuntime(Layer.empty).runtime.runPromiseExit(
    Effect.gen(function* writeText() {
      const fs = yield* FileSystem;

      yield* writeFileAtomic({ ...fs, ...change(fs) }, file, text);
    }),
    { signal }
  );

describe(writeFileAtomic, () => {
  it("makes the parent folder and leaves only the file in it", async () => {
    const at = stubFolders();

    await expect(write(at("a/b/soul.json"), "new")).resolves.toStrictEqual(
      Exit.void
    );
    expect(readFileSync(at("a/b/soul.json"), "utf-8")).toBe("new");
    expect(readdirSync(at("a/b"))).toStrictEqual(["soul.json"]);
  });

  it("keeps the old file until the whole new text is beside it", async () => {
    const at = stubFolders({ "a/soul.json": "old" });
    const seen: unknown[] = [];

    const name: unknown = expect.stringMatching(
      /^\.soul\.json\.[\da-f-]{36}\.tmp$/u
    );

    await write(at("a/soul.json"), "new", (fs) => ({
      rename: (from, to) => {
        seen.push({
          folder: path.dirname(from),
          name: path.basename(from),
          from: readFileSync(from, "utf-8"),
          to: readFileSync(to, "utf-8"),
        });

        return fs.rename(from, to);
      },
    }));

    expect(seen).toStrictEqual([
      {
        name,
        folder: at("a"),
        from: "new",
        to: "old",
      },
    ]);
    expect(readFileSync(at("a/soul.json"), "utf-8")).toBe("new");
  });

  it("keeps two writes at the same time apart", async () => {
    const at = stubFolders();
    const texts = ["a".repeat(100_000), "b".repeat(50_000)];

    await Promise.all(
      texts.map(async (text) => await write(at("a/soul.json"), text))
    );

    expect(texts).toContain(readFileSync(at("a/soul.json"), "utf-8"));
    expect(readdirSync(at("a"))).toStrictEqual(["soul.json"]);
  });

  it("replaces a link and does not change its target", async () => {
    const at = stubFolders({ "a/other.md": "other", "target.md": "target" });
    symlinkSync(at("target.md"), at("a/soul.md"));

    await write(at("a/soul.md"), "new");

    expect(lstatSync(at("a/soul.md")).isFile()).toBeTruthy();
    expect(readFileSync(at("a/soul.md"), "utf-8")).toBe("new");
    expect(readFileSync(at("target.md"), "utf-8")).toBe("target");
  });

  it("removes the temporary file when the rename fails", async () => {
    const at = stubFolders();
    mkdirSync(at("a/soul.json"), { recursive: true });

    const message: unknown = expect.stringContaining(
      `Failed to write ${at("a/soul.json")}: `
    );

    await expect(write(at("a/soul.json"), "new")).resolves.toMatchObject(
      Exit.fail({
        message,
        _tag: "FileSystemError",
        path: at("a/soul.json"),
      })
    );
    expect(readdirSync(at("a"))).toStrictEqual(["soul.json"]);
  });

  it.each([
    { name: "fails", stop: (fs: FileSystem) => fs.readFile("/nonexistent") },
    { name: "is interrupted", stop: () => Effect.interrupt },
  ])("removes a part of the text when the write $name", async ({ stop }) => {
    const at = stubFolders({ "a/soul.json": "old" });

    const exit = await write(at("a/soul.json"), "new", (fs) => ({
      writeFileString: (file) => {
        writeFileSync(file, "ne");

        return Effect.asVoid(stop(fs));
      },
    }));

    expect(Exit.isFailure(exit)).toBeTruthy();
    expect(readFileSync(at("a/soul.json"), "utf-8")).toBe("old");
    expect(readdirSync(at("a"))).toStrictEqual(["soul.json"]);
  });

  it("leaves no temporary file when the write ends after an interrupt", async () => {
    const at = stubFolders({ "a/soul.json": "old" });
    const interrupt = new AbortController();
    let lateWrite = Promise.resolve();

    const writeLate = async (file: string, text: string) => {
      await setImmediate();
      interrupt.abort();
      await setImmediate();
      writeFileSync(file, text);
    };

    await write(
      at("a/soul.json"),
      "new",
      () => ({
        remove: (file) =>
          Effect.sync(() => {
            rmSync(file, { force: true });
          }),
        writeFileString: (file, text) =>
          Effect.promise(async () => {
            lateWrite = writeLate(file, text);
            await lateWrite;
          }),
      }),
      interrupt.signal
    );

    await lateWrite;

    expect(readdirSync(at("a"))).toStrictEqual(["soul.json"]);
  });

  it("fails when the parent folder is a file", async () => {
    const at = stubFolders({ a: "file" });

    await expect(write(at("a/soul.json"), "new")).resolves.toMatchObject(
      Exit.fail({ _tag: "FileSystemError", path: at("a/soul.json") })
    );
    expect(readFileSync(at("a"), "utf-8")).toBe("file");
  });
});
