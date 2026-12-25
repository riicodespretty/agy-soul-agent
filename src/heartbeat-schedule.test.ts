import { describe, expect, it } from "vitest";

import { isBeat } from "./heartbeat-schedule";
import type { HeartbeatMode } from "./types";

const beatsUpTo = (mode: HeartbeatMode, last: number) =>
  Array.from({ length: last }, (_, index) => index + 1).filter((calls) =>
    isBeat(mode, calls)
  );

describe(isBeat, () => {
  it.each<{ mode: HeartbeatMode; last: number; beats: number[] }>([
    { mode: "off", last: 216, beats: [] },
    { mode: "lite", last: 24, beats: [6, 12, 18, 24] },
    { mode: "full", last: 330, beats: [6, 18, 36, 108, 216, 324] },
    { mode: 1, last: 4, beats: [1, 2, 3, 4] },
    { mode: 5, last: 16, beats: [5, 10, 15] },
  ])("beats in mode $mode at $beats", ({ mode, last, beats }) => {
    expect(beatsUpTo(mode, last)).toStrictEqual(beats);
  });
});
