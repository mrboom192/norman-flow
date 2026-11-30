// "Moved since last update": ↑/↓ and New against the ranks before a change.
import { expect, it } from "@jest/globals";
import {
  anyRankMoves,
  moveText,
  rankMove,
  type RankSnapshot,
} from "../src/analysis/rankMoves";
import type { Results } from "../src/analysis/types";

const before: RankSnapshot = {
  city: { collisions: { A: 1, B: 2 }, vc: { A: 2, B: 1 }, combined: {} },
  wards: { 1: { collisions: { A: 1, B: 2 }, vc: {}, combined: {} } },
};

it("says how many places a road moved, or New, or nothing", () => {
  expect(rankMove(before, "all", "collisions", "A", 3)).toEqual({
    kind: "down",
    places: 2,
  });
  expect(rankMove(before, "all", "vc", "A", 1)).toEqual({
    kind: "up",
    places: 1,
  });
  expect(rankMove(before, "all", "collisions", "C", 2)).toEqual({
    kind: "new",
  });
  expect(rankMove(before, 1, "collisions", "B", 2)).toBeUndefined();
  expect(moveText({ kind: "up", places: 3 })).toBe("↑3");
  expect(moveText({ kind: "down", places: 2 })).toBe("↓2");
  expect(moveText({ kind: "new" })).toBe("New");
});

it("shows no arrows when nothing changed", () => {
  const same = {
    segments: [
      {
        id: "A",
        rankable: true,
        maxVolume: 1,
        vc: 0.5,
        collisions: 9,
        wards: [1],
        flags: [],
      },
    ],
    wards: {},
  } as unknown as Results;
  const snap: RankSnapshot = {
    city: { collisions: {}, vc: {}, combined: {} },
    wards: {},
  };
  // The road is ranked now but wasn't before: that's a change.
  expect(anyRankMoves(snap, same)).toBe(true);
  const empty = { segments: [], wards: {} } as unknown as Results;
  expect(anyRankMoves(snap, empty)).toBe(false);
});
