// "Over capacity" labels never sit on a numbered circle or another label.
import { expect, it } from "@jest/globals";
import { placeOverLabels } from "../src/analysis/mapLabels";

const W = 88,
  H = 16;

it("keeps the label above the road when nothing is there", () => {
  const [l] = placeOverLabels([{ m: "a", x: 100, y: 100 }], [], W, H);
  expect(l).toMatchObject({ x: 56, y: 70 });
});

it("moves the label to a free side when a circle is above the road", () => {
  const [l] = placeOverLabels(
    [{ m: "a", x: 100, y: 100 }],
    [{ cx: 100, cy: 78, r: 12 }],
    W,
    H,
  );
  // Below the road point instead.
  expect(l.y).toBeGreaterThan(100);
});

it("hides a label when every side touches a circle, and labels never overlap", () => {
  const circles = [
    { cx: 100, cy: 78, r: 12 },
    { cx: 100, cy: 122, r: 12 },
    { cx: 140, cy: 100, r: 12 },
    { cx: 60, cy: 100, r: 12 },
  ];
  expect(placeOverLabels([{ m: "a", x: 100, y: 100 }], circles, W, H)).toEqual(
    [],
  );
  const two = placeOverLabels(
    [
      { m: "a", x: 100, y: 100 },
      { m: "b", x: 104, y: 100 },
    ],
    [],
    W,
    H,
  );
  expect(two).toHaveLength(2);
  const [p, q] = two;
  const overlap =
    p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y;
  expect(overlap).toBe(false);
});
