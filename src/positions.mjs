import { toLab } from "./color.mjs";
export function optimizePositions(stops, minGap) {
  const n = stops.length,
    result = stops.map((s) => ({ ...s })),
    locked = [
      0,
      ...stops
        .map((s, i) => (s.lockPosition ? i : -1))
        .filter((i) => i > 0 && i < n - 1),
      n - 1,
    ];
  for (let a = 0; a < locked.length - 1; a++) {
    const left = locked[a],
      right = locked[a + 1],
      span = stops[right].position - stops[left].position,
      k = right - left;
    if (span < k * minGap - 1e-10)
      throw new RangeError(
        "Locked positions leave insufficient room for minimumGap",
      );
    const d = [];
    for (let i = left; i < right; i++) {
      const x = toLab(stops[i].color),
        y = toLab(stops[i + 1].color);
      d.push(Math.hypot(x.l - y.l, x.a - y.a, x.b - y.b));
    }
    const free = span - k * minGap,
      total = d.reduce((x, y) => x + y, 0) || k;
    for (let j = 1; j < k; j++) {
      const cumulative = d.slice(0, j).reduce((x, y) => x + y, 0) || j;
      result[left + j].position =
        stops[left].position + j * minGap + (free * cumulative) / total;
    }
  }
  return result;
}
