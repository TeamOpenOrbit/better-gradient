import { toLab } from "./color.mjs";
export function vector(stops) {
  return stops.flatMap((s) => {
    const c = toLab(s.color);
    return [c.l, c.a, c.b];
  });
}
export function euclidean(a, b) {
  return Math.sqrt(a.reduce((sum, x, i) => sum + (x - b[i]) ** 2, 0));
}
export function median(values) {
  const sorted = [...values].sort((a, b) => a - b),
    n = sorted.length;
  return n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
}
export function weightedMedian(values, weights) {
  if (values.length !== weights.length || !values.length)
    throw new TypeError(
      "values and weights must be non-empty arrays of equal length",
    );
  const sorted = values
      .map((value, i) => ({ value, weight: weights[i] }))
      .sort((a, b) => a.value - b.value),
    total = sorted.reduce((sum, item) => sum + item.weight, 0);
  let accumulated = 0;
  for (const item of sorted) {
    accumulated += item.weight;
    if (accumulated >= total / 2) return item.value;
  }
  return sorted.at(-1).value;
}
