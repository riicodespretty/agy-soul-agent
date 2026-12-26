#!/usr/bin/env -S bun --config=/dev/null --no-env-file --tsconfig-override=/dev/null
import { runMain } from "@effect/platform-node/NodeRuntime";
import { layer as NodeServicesLayer } from "@effect/platform-node/NodeServices";
import { Effect, Layer } from "effect";

import { runCli } from "../cli";
import { SoulSpecLoader } from "../loader";
import { loggerLayer, stderrLogger } from "../logger";
import { ActiveSoulPersistence } from "../persistence";
import { RuleFile } from "../rule-file";

const services = Layer.mergeAll(
  SoulSpecLoader.layer,
  ActiveSoulPersistence.layer,
  RuleFile.layer
).pipe(
  Layer.provideMerge(Layer.merge(NodeServicesLayer, loggerLayer(stderrLogger)))
);

runMain(runCli(process.argv.slice(2)).pipe(Effect.provide(services)), {
  disableErrorReporting: true,
});
