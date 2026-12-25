import { layer as NodeFileSystemLayer } from "@effect/platform-node/NodeFileSystem";
import { layer as NodePathLayer } from "@effect/platform-node/NodePath";
import { Layer } from "effect";

import { loggerLayer } from "./logger";
import type { HostLogger } from "./logger";

/** The file system and the paths of Node. Effect logs go to `logger`. */
export const platformLayer = (logger: HostLogger) =>
  Layer.mergeAll(NodeFileSystemLayer, NodePathLayer, loggerLayer(logger));
