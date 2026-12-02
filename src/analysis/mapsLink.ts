// "Open in Google Maps" for a road segment: the point halfway along the
// segment's line, as a Google Maps search link (it opens the Maps app on
// phones). Pure TypeScript.
import type { Coordinate } from "./types";

/** The point halfway along a line of [lat, lon] points (by distance). */
export function segmentMidpoint(geometry: Coordinate[]): Coordinate | undefined {
  if (!geometry.length) return undefined;
  if (geometry.length === 1) return geometry[0];
  // Short distances: degrees of longitude shrink by cos(latitude).
  const k = Math.cos((geometry[0][0] * Math.PI) / 180);
  const step = (a: Coordinate, b: Coordinate) =>
    Math.hypot(b[0] - a[0], (b[1] - a[1]) * k);
  const total = geometry.slice(1).reduce((sum, p, i) => sum + step(geometry[i], p), 0);
  if (!total) return geometry[0];
  let left = total / 2;
  for (let i = 1; i < geometry.length; i++) {
    const d = step(geometry[i - 1], geometry[i]);
    if (d >= left) {
      const t = d ? left / d : 0;
      const [a, b] = [geometry[i - 1], geometry[i]];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    left -= d;
  }
  return geometry[geometry.length - 1];
}

/** https://www.google.com/maps/search/?api=1&query=LAT,LNG (6 decimals). */
export function googleMapsUrl([lat, lng]: Coordinate) {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}
