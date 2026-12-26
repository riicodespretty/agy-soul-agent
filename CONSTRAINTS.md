# Constraints

This is the quality bar of the repository. Only the maintainer may lower it. How to work in the repository is in [the project guide](docs/project-guide.md).

## Numbers

| What | Bar | Check | Owner |
| --- | --- | --- | --- |
| Format and lint errors | 0 | `vp check` | The pre-commit hook |
| Type errors | 0 | `bunx tsc --noEmit` | The gate |
| Failing tests | 0 | `bun run test` | The gate |
| Skipped tests | 0 | `vp check` | The pre-commit hook |
| Suppressions | 0 | The floor guard | The gate |
| Complexity of a function | 15 | `vp check` | The pre-commit hook |
| Cognitive complexity of a function | 15 | `vp check` | The pre-commit hook |
| Code lines in a file | 500 | `vp check` | The pre-commit hook |
| Line coverage | 100 | `bun run test --coverage` | CI |
| Branch coverage | 100 | `bun run test --coverage` | CI |
| Function coverage | 100 | `bun run test --coverage` | CI |
| Statement coverage | 100 | `bun run test --coverage` | CI |
| Mutation score | 100 | `vp exec stryker run` | CI |

The bar of the first five is 0. The next three are upper limits, and the last five are lower limits in percent.

- **Lint errors** include warnings: `denyWarnings` in `vite.config.ts` makes `vp check` fail on them. The rules are the Ultracite presets `core`, `vitest`, `anti-slop` and `landmines`, and the plugins `github`, `jsdoc`, `sonarjs` and `tsdoc`.
- **Code lines** leave out blank lines and comments.
- **Skipped tests** are lint errors too: `vite.config.ts` forbids `.skip`, `.skipIf`, `.runIf`, `.todo` and `.only` in `*.test.ts`, `*.test-utils.ts` and `test/`.
- **Suppressions** are comments that turn a check off, such as `@ts-ignore` or `oxlint-disable`.
- **Coverage** leaves out `src/bin/`: `test/bundle.test.ts` covers these files in a child process.
- **The mutation score** is the share of mutants that the tests detect. A mutant is a copy of the code with one small change. It counts every production file in `src/` except `src/bin/`. The files and the limit are in `stryker.config.json`.
- **Mutants that no test decides** are not allowed. No mutant may end in a timeout. A runtime error is allowed only for a static mutant that stops a module from loading. Stryker does not fail on either of them, but CI fails on a timeout and on a runtime error of a mutant that is not static. [The rationale of the unit tests](docs/code-rationale/code-rationale-unit-tests.md) explains static mutants.
- **The pre-commit hook** repairs and checks the staged files. The gate keeps the same command and runs it on all files.
- **The gate** is `gate run` of the `go` skill. Its commands are in `.go-factory.json`. It runs mutation tests only on the changed files.
- **CI** is `.github/workflows/ci.yml`. It runs on each pull request, on each push to `main`, and by hand. The job `checks` runs `vp check`, `bunx tsc --noEmit` and `bun run test --coverage`. The job `mutation` runs the mutation tests in four parts, and the part `rest` takes each file that no other part names. The job `ci` passes only when both of them passed. CI does not run the floor guard.
- **The required check** is `ci`. `main` requires it once the maintainer has applied the ruleset. Admins can bypass it for a release.
- **A pull request from `wiki-sync`** starts no check by itself, because the workflow token opens it. Push one commit to its branch to start `ci`.
- **The floor guard** is a part of the gate. It compares a branch with `main`, and fails on a new suppression or a deleted test. It does not count `it.effect` tests, so review must look for deleted ones.
- **The floor guard leaves out the bundles** `scripts/cli.mjs` and `scripts/heartbeat-hook.mjs`, because the Effect library in them holds the text `Not implemented`. `test/bundle.test.ts` compares the bundles with the source.

## Project rules

1. **Never run `agy`.** Not in the code, a test, a script, CI or a gate. Only the user runs it. Owner: `vp check` for `src/`, where it forbids the imports that start a program, and review for the rest.
2. **Write only three files:** the saved soul, the rule file and the heartbeat count of a conversation. Owner: review.
3. **The hook prints one JSON object and exits 0**, also after bad input or a defect. Logs go to stderr. Owner: `bun run test`.
4. **No root `AGENTS.md` or `GEMINI.md`.** Owner: `bun run test`.
5. **The committed bundles in `scripts/` match the source.** Owner: `bun run test`.
6. **No `enum`.** Use string literals. Owner: the type check, through `erasableSyntaxOnly` in `tsconfig.json`.

## Gates that are off

Before its date, turn the gate on or give it a new reason and date.

- **Separate format and lint slots**, until 2027-03-26. `vp check` runs both, so `.go-factory.json` turns them off.
- **Dead code**, until 2027-03-26. Knip is not installed. The type check finds unused locals and parameters, but no unused exports.
- **Security scan**, until 2027-03-26. The repository has no scanner of its own. The gate would run any scanner that it finds on the machine, so `.go-factory.json` turns this one off.
- **A separate end-to-end slot**, until 2027-03-26. `test/bundle.test.ts` runs in `bun run test`.
- **Import rules of the gate**, until 2027-03-26. The only import rule belongs to project rule 1, and `vp check` owns it.
