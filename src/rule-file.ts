import { Context, Effect, Layer, Option } from "effect";
import { FileSystem } from "effect/FileSystem";

import { FileSystemError } from "./errors";
import { ruleSize, ruleText } from "./rule-text";
import {
  fileFailure,
  removeFile,
  writeFileAtomic,
} from "./services/atomic-file";
import { expandHome } from "./services/soul-fs";

const PLUGIN_FOLDER = "~/.gemini/config/plugins/agy-soul-agent";
const RULE_FOLDER = `${PLUGIN_FOLDER}/rules`;
const RULE_FILE = `${RULE_FOLDER}/AGENTS.md`;

/** The rule file of the installed plugin, which gives Antigravity the persona: `write`, `read` and `clear`. */
export class RuleFile extends Context.Service<RuleFile>()("app/RuleFile", {
  make: Effect.gen(function* make() {
    const fs = yield* FileSystem;

    const requirePlugin = Effect.gen(function* findPlugin() {
      const folder = yield* expandHome(PLUGIN_FOLDER);
      const manifest = yield* expandHome(`${PLUGIN_FOLDER}/plugin.json`);

      yield* fs.exists(manifest).pipe(
        Effect.mapError(fileFailure("read", manifest)),
        Effect.filterOrFail(
          (isInstalled) => isInstalled,
          () =>
            new FileSystemError({
              message: `The plugin is not installed at ${folder}.`,
              path: folder,
            })
        )
      );
    });

    const refuseLinkedFolder = Effect.gen(function* checkFolder() {
      const folder = yield* expandHome(RULE_FOLDER);

      yield* Effect.isSuccess(fs.readLink(folder)).pipe(
        Effect.filterOrFail(
          (isLink) => !isLink,
          () =>
            new FileSystemError({
              message: `The rule folder ${folder} is a link. Remove it.`,
              path: folder,
            })
        )
      );
    });

    const write = (prompt: string) =>
      Effect.gen(function* writeRule() {
        yield* requirePlugin;
        yield* refuseLinkedFolder;

        const path = yield* expandHome(RULE_FILE);
        const text = ruleText(prompt);

        yield* writeFileAtomic(fs, path, text);

        return { path, ...ruleSize(text) };
      });

    const read = () =>
      Effect.gen(function* readRule() {
        const path = yield* expandHome(RULE_FILE);

        const text = yield* Effect.gen(function* readText() {
          return (yield* fs.exists(path))
            ? Option.some(yield* fs.readFileString(path))
            : Option.none<string>();
        }).pipe(Effect.mapError(fileFailure("read", path)));

        return { path, text };
      });

    const clear = () =>
      Effect.gen(function* clearRule() {
        yield* refuseLinkedFolder;
        yield* removeFile(fs, yield* expandHome(RULE_FILE));
      });

    return { write, read, clear } as const;
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}
