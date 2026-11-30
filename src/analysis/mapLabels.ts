// Map label placement. Pure TypeScript: no React Native imports.
/**
 * Places "Over capacity" labels so none overlaps a numbered circle or
 * another label: each tries above, below, right and left of its road point
 * and is left out when all four collide. Units are the map's SVG units,
 * which stay the same size at every zoom, so labels reappear when zooming
 * in spreads things apart.
 */
export function placeOverLabels<M>(
  points: { m: M; x: number; y: number }[],
  circles: { cx: number; cy: number; r: number }[],
  w: number,
  h: number,
) {
  const placed: { m: M; x: number; y: number; w: number; h: number }[] = [];
  const hitsCircle = (x: number, y: number) =>
    circles.some(({ cx, cy, r }) => {
      const nx = Math.max(x, Math.min(cx, x + w));
      const ny = Math.max(y, Math.min(cy, y + h));
      return (nx - cx) ** 2 + (ny - cy) ** 2 < r * r;
    });
  const hitsLabel = (x: number, y: number) =>
    placed.some(
      (p) => x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y,
    );
  for (const { m, x, y } of points) {
    const spots = [
      [x - w / 2, y - 14 - h], // above
      [x - w / 2, y + 14], // below
      [x + 14, y - h / 2], // right
      [x - 14 - w, y - h / 2], // left
    ];
    const spot = spots.find(
      ([sx, sy]) => !hitsCircle(sx, sy) && !hitsLabel(sx, sy),
    );
    if (spot) placed.push({ m, x: spot[0], y: spot[1], w, h });
  }
  return placed;
}
