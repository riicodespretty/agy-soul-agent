# Rationale: the unit tests

This doc covers the tests in `src/`.

## `HOME` is replaced for every test

`src/folders.test-utils.ts` sets `HOME` to `/nonexistent` as soon as a test file imports it. The loader searches in the home folder, and the saved soul and the rule file are there too. Without this, a test that maps no folders would read the souls of the person who runs it, or overwrite their saved soul. `stubFolders` puts a temporary folder in its place until the test ends.

## The recording file system fails on an unknown method

`recordCalls` shows which paths the loader touches. With it, tests prove that no file outside of the soul folder and no avatar is read. It passes on the five methods that the loader uses, and records each call. All other methods come from `makeNoop` and fail. When the loader starts to use another method, a test fails until that method is recorded too. A file system that passed on every method would let such a call go unseen.

## The folder listing is reversed once

The first soul with a key wins, so the order of the names matters. File systems and runtimes return names in different orders. One test in `src/loader-list.test.ts` reverses each listing, and expects the same result.

## Pipes are made before the tests

A read of a pipe can wait forever, so some tests check that the loader does not read one. Node.js cannot make a pipe, and `mkfifo` is a separate process. `preparePipe` starts it in `beforeAll`, so that its start does not count toward the time limit of a test. The test then only moves the pipe into place.

## One write ends after its interrupt

Node.js can still open a file after the write was interrupted. If the cleanup runs first, the late write leaves a temporary file behind. So `writeFileAtomic` lets the write and the rename finish before the cleanup. A real write is almost always too fast to show the fault. One test in `src/services/atomic-file.test.ts` therefore replaces the write with one that ends after the interrupt.

## Stryker runs the tests in processes

`stryker.config.json` sets the Vitest pool to `forks`. `stubFolders` calls `process.chdir`, because the loader searches in the working folder. Node.js refuses that call in a worker thread, so the tests fail in the pool `threads`. In the pool `forks`, each worker is a process with its own working folder.

A Stryker worker leaves out `test/`, so only the unit tests in `src/` can detect a mutant.

## A static mutant can end in a runtime error

A static mutant is in code that runs while a module loads. Some of them stop the module from loading, so no test can start. In `src/types.ts`, `lenient`, `lenientList`, `nonEmptyText` and `deviceMap` build schemas at that time. For each of them, one mutant returns nothing in place of the schema. In `src/logger.ts`, one mutant makes `stderrLogger` without its streams.

Stryker calls this a runtime error and leaves it out of the score. A test cannot change that. The mutant does not go unseen, because the plugin would not start with such a change. So `ci` allows a runtime error of a static mutant, and fails on every other one.
