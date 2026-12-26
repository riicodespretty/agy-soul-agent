#!/usr/bin/env -S bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null
import { text } from "node:stream/consumers";

import { runMain } from "@effect/platform-node/NodeRuntime";
import { Console, Effect, Layer } from "effect";

import { runHook } from "../hook";
import { stderrLogger } from "../logger";
import { ActiveSoulPersistence } from "../persistence";
import { platformLayer } from "../platform";

const services = ActiveSoulPersistence.layer.pipe(
  Layer.provideMerge(platformLayer(stderrLogger))
);

const readInput = Effect.tryPromise(async () => await text(process.stdin)).pipe(
  Effect.orElseSucceed(() => "")
);

runMain(
  readInput.pipe(
    Effect.flatMap(runHook),
    Effect.flatMap((result) => Console.log(JSON.stringify(result))),
    Effect.provide(services)
  )
);
