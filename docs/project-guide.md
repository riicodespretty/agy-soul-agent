# Project guide

This guide is for everybody who changes the code, also for coding agents. It takes the place of an `AGENTS.md`, which [this repository must not have at its root](adr/0004-no-agents-md-at-the-root.md).

agy-soul-agent is a plugin for Google Antigravity. It activates a SoulSpec persona, a soul, and repeats its heartbeat. The code is idiomatic [Effect](https://effect.website): services, layers, `Schema` and typed errors. Keep it that way.

Read [CONSTRAINTS.md](https://github.com/riicodespretty/agy-soul-agent/blob/main/CONSTRAINTS.md) before you change code. It has the quality bar and the project rules.

**Never run `agy`**, also not `agy --version`. Only the user runs it. Test the plugin with [a temporary home folder](#try-the-plugin-without-agy).

## Commands

```bash
vp install                                   # after each pull
vp check                                     # format, lint and types; --fix repairs the first two
bunx tsc --noEmit                            # types, checked by TypeScript itself
bun run test                                 # all tests
bun run test src/hook.test.ts                # one file
bun run test --coverage                      # all tests with coverage
bun run build                                # makes the two bundles in scripts/
vp exec stryker run                          # mutation tests of all files, several minutes
vp exec stryker run --mutate src/hook.ts     # mutation tests of one file
```

- Coverage and the mutation score must be 100. The reports are in `coverage/` and `reports/mutation/`, and git ignores both.
- `// Stryker disable` is not allowed, because it is a suppression. Add a test for what a user or a caller can see, or remove the code that has no effect.
- The config of Ultracite is a part of `vite.config.ts`. There is no `oxlint.config.ts` and no `oxfmt.config.ts`.
- An automatic lint fix can change types and results. Run `bunx tsc --noEmit` and the tests after `vp check --fix`.

### Try the plugin without agy

This copies the plugin and the test soul into a temporary home folder. Run it in the root of the repository:

```bash
H=$(mktemp -d)
P="$H/.gemini/config/plugins/agy-soul-agent"
mkdir -p "$P" "$H/.gemini/souls"
cp -R plugin.json hooks.json skills scripts "$P"
cp -R test/fixtures/souls/evidence-coder-v2 "$H/.gemini/souls"
HOME="$H" bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null "$P/scripts/cli.mjs" use evidence-coder-v2 --heartbeat 1
echo "{\"conversationId\":\"c1\",\"artifactDirectoryPath\":\"$H/c1\"}" | HOME="$H" bun "$P/scripts/heartbeat-hook.mjs"
rm -r "$H"
```

The last program prints the heartbeat, because the mode `1` has a beat at every model call.

## Module map

| File | Role |
| --- | --- |
| `src/bin/cli.ts`, `src/bin/heartbeat-hook.ts` | The two entries. They only put the layers together, so `test/bundle.test.ts` covers them. |
| `src/cli.ts` | `runCli(args)`: the commands, and all text on the terminal |
| `src/activation.ts` | `activate`, `sync`, `setHeartbeatMode`, `deactivate` |
| `src/loader.ts` | `SoulSpecLoader`: `list()`, `load(name, level)`, `loadSaved(key, level, origin)`. No cache |
| `src/system-prompt.ts` | Pure `buildSystemPrompt(manifest, level)` |
| `src/rule-text.ts` | Pure `ruleText(prompt)` and `ruleSize(text)`, and `RULE_CAP_BYTES` |
| `src/rule-file.ts` | `RuleFile`: `write(prompt)`, `read()`, `clear()` |
| `src/persistence.ts` | `ActiveSoulPersistence`: `save(soul)`, `load()`, `clear()` |
| `src/hook.ts` | `runHook(input)`. It cannot fail |
| `src/heartbeat-schedule.ts` | Pure `isBeat(mode, calls)` |
| `src/heartbeat-notice.ts` | Pure `heartbeatNotice(content)` |
| `src/types.ts` | Every schema. The source of truth for `soul.json` and the saved soul |
| `src/errors.ts` | `ManifestParseError`, `FileSystemError`, `SoulLoadError` |
| `src/services/soul-fs.ts` | `expandHome`, `parseManifest`, `readJsonFile`, `readSoulFile`, `readSoulJson` |
| `src/services/atomic-file.ts` | `writeFileAtomic`, `removeFile` |
| `src/printable-text.ts` | Pure `printableText(text)`: removes control characters |
| `src/logger.ts`, `src/platform.ts` | `stderrLogger`, `loggerLayer(logger)`, `platformLayer(logger)` |

[The architecture overview](architecture/architecture-overview.md) says how they work together.

### How a soul is found

- `load` searches eight ordered folders, and **the first match wins**: `SOUL_SEARCH_PATHS` in `src/loader.ts`. The key of a soul is its folder name, and the name in its manifest can differ.
- **`loadSaved` does not search.** It reads the saved soul only from its `origin`, the absolute path where `use` found it. The origin must be the folder of the key in one of the eight search folders. Two of them belong to the working folder, so `sync` needs the project folder for a soul of a project. A saved soul without an origin is not valid.

[The rationale of the loader](code-rationale/code-rationale-loader.md#the-saved-soul-loads-only-from-its-origin) has the reasons.

## Test pattern

- A unit test lies beside its module: `src/hook.test.ts`. Helpers end with `.test-utils.ts`. `test/` holds the tests of the plugin files and of the bundles.
- The unit tests use real files in temporary folders. `stubFolders` in `src/folders.test-utils.ts` maps the home folder and the working folder to new ones, and removes them after the test. Importing this file sets `HOME` to `/nonexistent`, so no test can touch the home folder of the person who runs it.
- `createTestRuntime` runs a service over the real file system, and records the logs.
- `test/bundle.test.ts` starts `bun` and tests an installed copy without `node_modules/`. No test starts `agy`.
- `.skip`, `.only`, `.todo` and similar calls are lint errors. So are polling and sleeping: wait for the real event.
- A Stryker worker leaves out `test/`, so only the unit tests in `src/` can detect a mutant.

[The rationale of the unit tests](code-rationale/code-rationale-unit-tests.md) has the reasons.

## Traps

- **`bun test` is not `bun run test`.** It starts Bun's own test runner, and many of these tests fail there.
- **Build after each change in `src/`.** Run `bun run build` and commit `scripts/` together with the source. The installed plugin runs only the bundles. `test/bundle.test.ts` fails when they are old.
- **Stryker can exit with 0 although the run is not good.** It does so after a timeout, and when the lines in `--mutate` hold no mutant. When no file matches, it fails, but the report of the run before stays in place. The `jq` check in [ci.yml](https://github.com/riicodespretty/agy-soul-agent/blob/main/.github/workflows/ci.yml) reads `reports/mutation/mutation.json` and decides. Run the same check after a local run.
- **A busy machine causes timeouts in Stryker.** Use fewer workers: `vp exec stryker run --concurrency 4`.
- **`typescript` stays at version 6**, because the lint plugins `github` and `sonarjs` do not load with version 7.
- **`vitest` in `package.json` must stay at the version that `vite-plus` uses.** `@vitest/coverage-v8` must have the same version as `vitest`.
- **No `enum`.** `tsconfig.json` sets `erasableSyntaxOnly`. Use `S.Literals([...])`, as `src/types.ts` does.
- **No `AGENTS.md` and no `GEMINI.md` at the root.** Remove the file when a tool makes one.
- **stdout belongs to the result.** The hook must print one JSON object and nothing else. Send everything else to stderr.
- **A command that starts `scripts/cli.mjs` needs `--config=/dev/null --no-env-file --tsconfig-override=/dev/null`.** Without these flags, the workspace can run its own code. [The rationale of the command line](code-rationale/code-rationale-command-line.md) has the reasons.
- **`plugin.json` and `package.json` have the same version.** A test compares them. Build after a new version, because `scripts/cli.mjs` holds it too.

## Docs

`docs/` is the source of truth, and the GitHub wiki is a copy of it. [docs/README.md](README.md) links every doc. The words that the code uses are in [the glossary](GLOSSARY.md).

- Change a doc in the same pull request as the code that it explains. Add a row for a new doc to `docs/README.md`.
- A decision becomes an ADR in `docs/adr/`. A reason that is too long for a code comment goes to `docs/code-rationale/`.
- Every file name in `docs/` is unique, whatever its folder, because the wiki has no folders. An ADR starts with its number, and the name of a doc in another folder starts with its area, such as `architecture-overview.md`.
- Docs link to each other by a relative `.md` path. A link to a file outside of `docs/` is a full URL that begins with `https://github.com/riicodespretty/agy-soul-agent/blob/main/`.
- Do not write a pipe character in a table cell, except in code. The wiki loses the rest of the row.
- Edit the glossary in `docs/GLOSSARY.md`. The root `GLOSSARY.md` is only a link to it.

## Wiki

[wiki.yml](https://github.com/riicodespretty/agy-soul-agent/blob/main/.github/workflows/wiki.yml) copies `docs/` to the wiki after each push to `main` that changes it. `docs/README.md` becomes the Home page. On a pull request that changes `docs/`, the workflow only tries the copy and publishes nothing.

Change a doc in `docs/` and not in the wiki. An edit in the wiki is not lost, but it takes a longer way:

1. [wiki-pull.yml](https://github.com/riicodespretty/agy-soul-agent/blob/main/.github/workflows/wiki-pull.yml) starts, and copies the wiki into `docs/` on the branch `wiki-sync`. It opens a pull request, or updates the open one. This needs the setting `Allow GitHub Actions to create and approve pull requests`.
2. No check runs on this pull request, because a workflow opened it. Push a commit to its branch to start the checks.
3. Read the diff, and keep only the hunks of the page that was edited. The copy can rewrite other pages too.
4. Merge it, and keep its title `sync wiki edits into docs/` in the message of the merge commit. `wiki.yml` looks for this text.

Until this pull request is merged, `wiki.yml` does not publish. It stops when a person made the last commit in the wiki. To drop the wiki edit instead, close the pull request and run `gh workflow run wiki.yml`. A run by hand publishes without this check.

## Turn on the wiki

These steps are for a person who repeats this setup in another repository. Copy both workflows first, and replace `main` when the default branch has another name. While the wiki is off, GitHub skips the job in `wiki.yml`.

1. Turn on `Wikis` in the settings of the repository. A private repository needs a paid plan for this.
2. Turn on `Allow GitHub Actions to create and approve pull requests` under Settings, Actions, General.
3. Create a first page in the wiki, with any text. A workflow cannot publish to a wiki without a page. Do this **before** `wiki-pull.yml` is on the default branch. A new page otherwise starts that workflow, and it opens a pull request that replaces all of `docs/` with this one page. Never merge such a pull request.
4. If `wiki-pull.yml` is on the default branch already, run `gh workflow disable wiki-pull.yml` before you create the page. Run `gh workflow enable wiki-pull.yml` after the first publish.
5. Merge the pull request that brings `docs/` and the workflows. The run of `wiki.yml` that the merge starts fails, because a person made the last commit in the wiki.
6. Run `gh workflow run wiki.yml` once. It publishes `docs/` over the first page. From then on, each push publishes by itself.
