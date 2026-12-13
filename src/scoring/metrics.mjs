import { toLab, toLch, sampleGradient, clamp01 } from "../color.mjs";
import { contrastRatio } from "./contrast.mjs";
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const gauss = (x, s) => Math.exp(-0.5 * (x / s) ** 2);
const dist = (a, b) => Math.hypot(a.l - b.l, a.a - b.a, a.b - b.b);
const hueDist = (a, b) => Math.abs(((b - a + 540) % 360) - 180);
const interpolateAt = (a, b, t) => {
  const x = toLab(a.color),
    y = toLab(b.color);
  return {
    mode: "oklab",
    l: x.l + (y.l - x.l) * t,
    a: x.a + (y.a - x.a) * t,
    b: x.b + (y.b - x.b) * t,
  };
};
export function calculateMetrics(stops, original, options) {
  const pts = sampleGradient(stops),
    orig = sampleGradient(original),
    labs = pts.map((p) => toLab(p.color));
  const identityScore = gauss(
    mean(stops.map((s, i) => dist(toLab(s.color), toLab(original[i].color)))),
    0.12,
  );
  const chromaScore = mean(
    pts.map((p, i) => {
      const c = toLch(p.color).c,
        oc = toLch(orig[i].color).c;
      return (
        gauss(Math.max(0, c - 0.19), 0.075) *
        gauss(Math.max(0, Math.min(oc, 0.17) * 0.6 - c), 0.055)
      );
    }),
  );
  const lightnessScore = mean(
    pts.map((p, i) => {
      const l = toLch(p.color).l,
        ol = toLch(orig[i].color).l;
      return gauss(
        Math.max(0, Math.min(0.45, ol) - l, l - Math.max(0.85, ol)),
        0.15,
      );
    }),
  );
  const distances = labs.slice(1).map((x, i) => dist(x, labs[i])),
    dmean = mean(distances),
    variation = dmean
      ? Math.sqrt(mean(distances.map((x) => (x - dmean) ** 2))) / dmean
      : 0,
    smoothness = gauss(variation, 0.5);
  const harmony = mean(
    stops.map((s, i) => {
      const a = toLch(s.color),
        b = toLch(original[i].color);
      if (a.c < 0.015 || b.c < 0.015) return 1;
      return (
        0.4 *
          Math.max(
            ...[0, 30, 60, 90, 120, 150, 180].map((x) =>
              gauss(hueDist(a.h, b.h) - x, 12),
            ),
          ) +
        0.6 *
          gauss(
            hueDist(a.h, b.h) -
              hueDist(b.h, toLch(original[(i + 1) % original.length].color).h),
            40,
          )
      );
    }),
  );
  const background = options.background ?? "#313338",
    target = options.targetContrast ?? 4.5,
    ratios = pts.map((p) => contrastRatio(p.color, background)),
    readability =
      0.75 * clamp01(Math.min(...ratios) / target) +
      0.25 * clamp01(mean(ratios) / target);
  const segScores = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const seg = pts.filter((p) => p.segment === i).map((p) => toLab(p.color)),
      ds = seg.slice(1).map((x, j) => dist(x, seg[j])),
      m = mean(ds);
    segScores.push(
      m ? gauss(Math.sqrt(mean(ds.map((x) => (x - m) ** 2))) / m, 0.45) : 1,
    );
  }
  const segmentConsistency = gauss(
    Math.sqrt(mean(segScores.map((x) => (x - mean(segScores)) ** 2))),
    0.22,
  );
  const junctions = [];
  for (let i = 1; i < stops.length - 1; i++) {
    const left = dist(
        toLab(stops[i].color),
        toLab(interpolateAt(stops[i - 1], stops[i], 0.9)),
      ),
      right = dist(
        toLab(interpolateAt(stops[i], stops[i + 1], 0.1)),
        toLab(stops[i].color),
      );
    junctions.push(gauss(Math.abs(left - right), 0.035));
  }
  const junctionSmoothness = junctions.length ? mean(junctions) : 1,
    spatialRates = pts
      .slice(1)
      .map(
        (p, i) => dist(labs[i + 1], labs[i]) / (p.position - pts[i].position),
      ),
    stepMean = mean(spatialRates),
    perceptualUniformity = stepMean
      ? gauss(
          Math.sqrt(mean(spatialRates.map((x) => (x - stepMean) ** 2))) /
            stepMean,
          0.55,
        )
      : 1;
  const diversity =
    stops.length > 2
      ? clamp01(
          mean(
            stops
              .slice(1)
              .map(
                (s, i) => dist(toLab(s.color), toLab(stops[i].color)) / 0.15,
              ),
          ),
        )
      : 1;
  return {
    scores: {
      identity: identityScore,
      chroma: chromaScore,
      lightness: lightnessScore,
      smoothness,
      harmony,
      readability,
      segmentConsistency,
      junctionSmoothness,
      perceptualUniformity,
      diversity,
    },
    contrast: {
      minimum: Number(Math.min(...ratios).toFixed(4)),
      average: Number(mean(ratios).toFixed(4)),
      target,
      passes: Math.min(...ratios) >= target,
    },
    interpolation: pts.map((p) => p.color),
  };
}
