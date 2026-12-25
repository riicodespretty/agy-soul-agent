import { Predicate } from "effect";

import type { HeartbeatMode } from "./types";

const FULL_RAMP = new Set([6, 18, 36]);

/** Whether a heartbeat comes at model call number `calls`. The first call is 1. */
export const isBeat = (mode: HeartbeatMode, calls: number) => {
  if (Predicate.isNumber(mode)) {
    return calls % mode === 0;
  }

  if (mode === "lite") {
    return calls % 6 === 0;
  }

  return mode === "full" && (FULL_RAMP.has(calls) || calls % 108 === 0);
};
