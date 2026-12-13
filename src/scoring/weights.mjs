export const DEFAULT_WEIGHTS = Object.freeze({
  identity: 20,
  chroma: 15,
  lightness: 10,
  smoothness: 10,
  harmony: 10,
  readability: 0,
  segmentConsistency: 8,
  junctionSmoothness: 8,
  perceptualUniformity: 10,
  diversity: 4,
});
export function weightsFor(overrides = {}) {
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides))
    throw new TypeError("weights must be an object");
  for (const k of Object.keys(overrides))
    if (!(k in DEFAULT_WEIGHTS))
      throw new TypeError(`Unknown score weight: ${k}`);
  const w = { ...DEFAULT_WEIGHTS, ...overrides };
  for (const [k, v] of Object.entries(w))
    if (!Number.isFinite(v) || v < 0)
      throw new RangeError(`Weight ${k} must be a non-negative number`);
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  if (total <= 0)
    throw new RangeError("At least one score weight must be positive");
  return Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v / total]));
}
