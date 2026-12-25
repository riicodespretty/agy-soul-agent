import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "@effect/vitest";

import { SoulLoadError } from "./errors";
import { openLoader, textsOf } from "./loader.test-utils";

const HOME_SOULS = "~/.gemini/souls";
const PROJECT_SOULS = ".agents/souls";
const REFUSAL = "The saved soul did not load. Run use <name>.";

const soulIn = (folder: string, persona: string, manifest = {}) => ({
  [`${folder}/soul.json`]: JSON.stringify(manifest),
  [`${folder}/SOUL.md`]: persona,
});

const enterOtherProject = (at: (file: string) => string) => {
  const other = path.join(path.dirname(at(".")), "other");
  fs.mkdirSync(other);
  process.chdir(other);

  return other;
};

describe("SoulSpecLoader.loadSaved", () => {
  it.each([{ otherHasSoul: false }, { otherHasSoul: true }])(
    "loads a project soul only while its project is the working folder (other project has the key: $otherHasSoul)",
    async ({ otherHasSoul }) => {
      const { at, loadSaved, loadSavedError } = openLoader(
        soulIn(`${PROJECT_SOULS}/zen`, "first")
      );

      const origin = at(`${PROJECT_SOULS}/zen`);
      const soul = await loadSaved("zen", origin);

      expect(soul).toMatchObject({ key: "zen", path: origin });
      expect(textsOf(soul)).toStrictEqual({ soulContent: "first" });

      const other = enterOtherProject(at);

      if (otherHasSoul) {
        fs.cpSync(at(".agents"), path.join(other, ".agents"), {
          recursive: true,
        });
      }

      const error = await loadSavedError("zen", origin);

      expect(error).toBeInstanceOf(SoulLoadError);
      expect(error).toHaveProperty("_tag", "SoulLoadError");
      expect(error.message).toBe(
        `${REFUSAL} ${origin} is not in a search folder of this session`
      );
    }
  );

  it("loads a soul of a home folder in every project", async () => {
    const { at, loadSaved } = openLoader(soulIn(`${HOME_SOULS}/zen`, "home"));
    enterOtherProject(at);

    const soul = await loadSaved("zen", at(`${HOME_SOULS}/zen`));

    expect(textsOf(soul)).toStrictEqual({ soulContent: "home" });
  });

  it("reads the texts of the level", async () => {
    const { at, loadSaved } = openLoader({
      ...soulIn(`${HOME_SOULS}/zen`, "Breathe."),
      [`${HOME_SOULS}/zen/HEARTBEAT.md`]: "Bell.",
    });

    const origin = at(`${HOME_SOULS}/zen`);

    expect(textsOf(await loadSaved("zen", origin, 1))).toStrictEqual({});
    expect(textsOf(await loadSaved("zen", origin, 2))).toStrictEqual({
      soulContent: "Breathe.",
    });
    expect(textsOf(await loadSaved("zen", origin, 3))).toStrictEqual({
      soulContent: "Breathe.",
      heartbeatContent: "Bell.",
    });
  });

  it("stays with the project soul, although an earlier folder has the same key", async () => {
    const { at, load, loadSaved } = openLoader({
      ...soulIn(`${HOME_SOULS}/zen`, "home"),
      ...soulIn(`${PROJECT_SOULS}/zen`, "project"),
    });

    const soul = await loadSaved("zen", at(`${PROJECT_SOULS}/zen`));

    expect(textsOf(soul)).toStrictEqual({ soulContent: "project" });
    expect(textsOf(await load("zen", 2))).toStrictEqual({
      soulContent: "home",
    });
  });

  it.each([
    { by: "key", files: soulIn(`${PROJECT_SOULS}/zen`, "intruder") },
    {
      by: "manifest name",
      files: soulIn("souls/other", "intruder", { name: "zen" }),
    },
  ])(
    "does not take another soul with the same $by when the origin is gone",
    async ({ files }) => {
      const { at, loadSavedError } = openLoader(files);
      const origin = at(`${HOME_SOULS}/zen`);

      await expect(loadSavedError("zen", origin)).resolves.toHaveProperty(
        "message",
        `${REFUSAL} Failed to read ${origin}/soul.json: NotFound`
      );
    }
  );

  it.each([
    { key: "zen", folder: "~/dev/zen", root: "~/dev", rest: "/zen" },
    {
      key: "../zen",
      folder: "~/.gemini/zen",
      root: HOME_SOULS,
      rest: "/../zen",
    },
    {
      key: "/zen",
      folder: `${HOME_SOULS}/zen`,
      root: HOME_SOULS,
      rest: "//zen",
    },
    {
      key: "other",
      folder: `${HOME_SOULS}/zen`,
      root: HOME_SOULS,
      rest: "/zen",
    },
  ])(
    "refuses the key $key with the origin $rest in $root",
    async ({ key, folder, root, rest }) => {
      const { at, loadSavedError } = openLoader(soulIn(folder, "outside"));
      const origin = `${at(root)}${rest}`;
      fs.mkdirSync(at(HOME_SOULS), { recursive: true });

      expect(fs.existsSync(`${origin}/soul.json`)).toBeTruthy();
      await expect(loadSavedError(key, origin)).resolves.toHaveProperty(
        "message",
        `${REFUSAL} ${origin} is not in a search folder of this session`
      );
    }
  );

  it("follows a link that points to a new place", async () => {
    const { at, loadSaved } = openLoader({
      ...soulIn("~/dev/one", "one"),
      ...soulIn("~/dev/two", "two"),
    });

    const link = at(`${HOME_SOULS}/zen`);
    fs.mkdirSync(path.dirname(link), { recursive: true });
    fs.symlinkSync(at("~/dev/one"), link);

    const soul = await loadSaved("zen", link);

    expect(soul.path).toBe(link);
    expect(textsOf(soul)).toStrictEqual({ soulContent: "one" });

    fs.rmSync(link);
    fs.symlinkSync(at("~/dev/two"), link);

    expect(textsOf(await loadSaved("zen", link))).toStrictEqual({
      soulContent: "two",
    });
  });
});
