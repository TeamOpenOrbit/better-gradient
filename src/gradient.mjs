import {
  fromLabVector,
  lerp,
  normalizeStops,
  parseHex,
  sampleGradient,
  toHex,
  toLab,
} from './color.mjs';
import { generateCandidates, FAMILY_COUNTS } from './candidates.mjs';
import { formatGradient } from './format.mjs';
import { optimizePositions } from './positions.mjs';
import { scoreGradient, weightsFor } from './scoring.mjs';
import { euclidean, median, vector, weightedMedian } from './selection.mjs';

export { generateCandidates, FAMILY_COUNTS, formatGradient };

function validateOptions(options) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('options must be an object');
  }
  if (options.scoring !== undefined && typeof options.scoring !== 'boolean') {
    throw new TypeError('scoring must be a boolean');
  }
  if (options.optimizePositions !== undefined && typeof options.optimizePositions !== 'boolean') {
    throw new TypeError('optimizePositions must be a boolean');
  }
  if (!Number.isFinite(options.topRatio ?? 0.5) || (options.topRatio ?? 0.5) <= 0 || (options.topRatio ?? 0.5) > 1) {
    throw new RangeError('topRatio must be greater than 0 and at most 1');
  }
  if (!Number.isFinite(options.scorePower ?? 3) || (options.scorePower ?? 3) < 0) {
    throw new RangeError('scorePower must be non-negative');
  }
  if (options.targetContrast !== undefined && (!Number.isFinite(options.targetContrast) || options.targetContrast < 1 || options.targetContrast > 21)) {
    throw new RangeError('targetContrast must be between 1 and 21');
  }
  if (options.background !== undefined) parseHex(options.background);
  weightsFor(options.weights);
}

function applyStrength(original, candidates, strength) {
  if (!Number.isFinite(strength) || strength < 0 || strength > 1) {
    throw new RangeError('strength must be between 0 and 1');
  }
  return candidates.map((candidate) => ({
    ...candidate,
    stops: candidate.stops.map((stop, index) => {
      if (original[index].lockColor) return { ...stop, color: original[index].color };
      const before = toLab(original[index].color);
      const after = toLab(stop.color);
      return {
        ...stop,
        color: toHex(fromLabVector([
          lerp(before.l, after.l, strength),
          lerp(before.a, after.a, strength),
          lerp(before.b, after.b, strength),
        ])),
      };
    }),
  }));
}

function normalizeCandidates(input, strength) {
  const original = normalizeStops(input);
  return { original, candidates: applyStrength(original, generateCandidates(original), strength) };
}

function rankCandidates(candidates, original, scoring, options) {
  const vectors = candidates.map((candidate) => vector(candidate.stops));
  const center = Array.from({ length: original.length * 3 }, (_, index) =>
    median(vectors.map((item) => item[index])));
  const scales = center.map((_, index) => {
    const values = vectors.map((item) => item[index]);
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance = values.reduce((sum, value) => sum + (value - average) ** 2, 0) / values.length;
    return Math.max(0.01, Math.sqrt(variance));
  });

  const ranked = candidates.map((candidate, index) => {
    const candidateVector = vectors[index];
    const normalized = candidateVector.map((value, i) => (value - center[i]) / scales[i]);
    return {
      ...candidate,
      vector: candidateVector,
      distance: euclidean(normalized, center.map(() => 0)),
      evaluation: scoring ? scoreGradient(candidate.stops, original, options) : null,
    };
  });
  ranked.sort((a, b) => scoring
    ? b.evaluation.score - a.evaluation.score || a.distance - b.distance
    : a.distance - b.distance || a.id - b.id);
  return ranked;
}

function aggregateStops(original, selected, scoring, scorePower) {
  const weights = scoring
    ? selected.map((candidate) => Math.max(1e-9, (candidate.evaluation.score / 100) ** scorePower))
    : selected.map(() => 1);
  const values = Array.from({ length: original.length * 3 }, (_, index) => {
    const samples = selected.map((candidate) => candidate.vector[index]);
    return scoring ? weightedMedian(samples, weights) : median(samples);
  });
  return original.map((stop, index) => ({
    ...stop,
    color: stop.lockColor ? stop.color : toHex(fromLabVector(values.slice(index * 3, index * 3 + 3))),
  }));
}

function validateMinGap(minGap, stopCount) {
  if (!Number.isFinite(minGap) || minGap < 0 || minGap > 1 / (stopCount - 1)) {
    throw new RangeError('minGap must be non-negative and smaller than the evenly spaced stop gap');
  }
}

function stripLocks(stops) {
  return stops.map(({ lockColor, lockPosition, ...stop }) => stop);
}

function describeChanges(original, result) {
  const stops = result.map((stop, index) => {
    const before = toLab(original[index].color);
    const after = toLab(stop.color);
    const distance = Math.hypot(before.l - after.l, before.a - after.a, before.b - after.b);
    return {
      index: index + 1,
      from: original[index].color,
      to: stop.color,
      oklabDistance: Number(distance.toFixed(6)),
      percent: Number((distance * 100).toFixed(2)),
    };
  });
  const meanPercent = stops.reduce((sum, stop) => sum + stop.percent, 0) / stops.length;
  return { metric: 'oklab-distance-x100', meanPercent: Number(meanPercent.toFixed(2)), stops };
}

function buildResult(original, final, ranked, selected, scoring, evaluation, originalEvaluation, selection, options) {
  const best = ranked[0];
  return {
    original: stripLocks(original),
    result: stripLocks(final),
    change: describeChanges(original, final),
    selection,
    scoring,
    score: evaluation?.score ?? null,
    evaluation,
    originalEvaluation,
    sampleCount: ranked.length,
    selectedSampleCount: selected.length,
    bestSample: {
      id: best.id,
      family: best.family,
      variant: best.variant,
      stops: stripLocks(best.stops),
      ...(best.evaluation ?? {}),
    },
    candidates: options.includeCandidates
      ? ranked.map((candidate) => ({
        id: candidate.id,
        family: candidate.family,
        variant: candidate.variant,
        stops: stripLocks(candidate.stops),
        score: candidate.evaluation?.score ?? null,
        scores: candidate.evaluation?.scores ?? null,
      }))
      : undefined,
    interpolation: options.includeInterpolation ? sampleGradient(final) : undefined,
  };
}

export function harmonizeGradient(input, options = {}) {
  validateOptions(options);
  const scoring = options.scoring ?? false;
  const topRatio = options.topRatio ?? 0.5;
  const scorePower = options.scorePower ?? 3;
  const { original, candidates } = normalizeCandidates(input, options.strength ?? 1);
  const ranked = rankCandidates(candidates, original, scoring, options);
  const selectedCount = scoring ? Math.max(1, Math.ceil(ranked.length * topRatio)) : 53;
  const selected = ranked.slice(0, selectedCount);
  const proposed = aggregateStops(original, selected, scoring, scorePower);
  const minGap = options.minGap ?? 0.001;
  validateMinGap(minGap, original.length);
  const positioned = options.optimizePositions ? optimizePositions(proposed, minGap) : proposed;
  const proposedEvaluation = scoring ? scoreGradient(positioned, original, options) : null;
  const best = ranked[0];
  const useBest = scoring && (
    proposedEvaluation.score < best.evaluation.score ||
    (!proposedEvaluation.contrast.passes && best.evaluation.contrast.passes)
  );
  const final = useBest ? best.stops : positioned;
  const evaluation = useBest ? best.evaluation : proposedEvaluation;
  const originalEvaluation = scoring ? scoreGradient(original, original, options) : null;
  return buildResult(
    original,
    final,
    ranked,
    selected,
    scoring,
    evaluation,
    originalEvaluation,
    useBest ? 'best-sample-fallback' : 'median',
    options,
  );
}

export const harmonizePair = (start, end, options = {}) => harmonizeGradient([start, end], options);
