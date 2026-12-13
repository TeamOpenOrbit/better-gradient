import { normalizeStops, parseHex, toHex, lerp, hueDelta } from './color.mjs';

export const FAMILY_COUNTS = Object.freeze({
  lightness: 16,
  chroma: 16,
  hue: 12,
  'lightness-balance': 12,
  'chroma-balance': 12,
  'hue-convergence': 12,
  'adaptive-softening': 12,
  hybrid: 14,
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function toLchStops(stops) {
  return stops.map((stop) => ({ ...stop, lch: parseHex(stop.color) }));
}

function interpolateHueToEndpoint(base, index) {
  const startHue = base[0].lch.h;
  const endHue = base.at(-1).lch.h;
  return startHue + hueDelta(startHue, endHue) * (index / (base.length - 1));
}

function transformStop(stop, index, base, family, strength, meanLightness, meanChroma) {
  let { l, c, h } = stop.lch;
  const center = (index / (base.length - 1)) * 2 - 1;
  const previous = base[Math.max(0, index - 1)].lch;
  const next = base[Math.min(base.length - 1, index + 1)].lch;

  switch (family) {
    case 'lightness':
      l = lerp(l, clamp(meanLightness + (strength - 0.5) * 0.28, 0.38, 0.82), 0.08 + strength * 0.32);
      break;
    case 'chroma':
      c *= 1 - (0.02 + strength * 0.34);
      break;
    case 'hue':
      if (c > 0.004) h += (strength - 0.5) * 28;
      break;
    case 'lightness-balance':
      l = lerp(l, lerp(meanLightness, (previous.l + next.l) / 2, 0.5), 0.12 + strength * 0.58);
      break;
    case 'chroma-balance':
      c = lerp(c, lerp(meanChroma, (previous.c + next.c) / 2, 0.5), 0.12 + strength * 0.58);
      break;
    case 'hue-convergence': {
      const targetHue = interpolateHueToEndpoint(base, index);
      if (c > 0.004) h += hueDelta(h, targetHue) * (0.08 + strength * 0.36);
      break;
    }
    case 'adaptive-softening':
      c -= Math.max(0, c - 0.105) * (0.08 + strength * 0.65);
      l = lerp(l, clamp(l, 0.42, 0.84), 0.03 + strength * 0.14);
      break;
    case 'hybrid': {
      l = lerp(l, clamp(meanLightness + center * (meanLightness - l) * 0.25, 0.4, 0.82), 0.1 + strength * 0.32);
      c = lerp(c, Math.min(meanChroma, 0.16), 0.1 + strength * 0.38);
      if (c > 0.004) h += hueDelta(h, interpolateHueToEndpoint(base, index)) * (0.04 + strength * 0.18);
      break;
    }
  }

  return { ...stop, color: stop.lockColor ? stop.color : toHex({ l, c, h }) };
}

function createCandidate(base, family, index, count) {
  const strength = (index + 1) / count;
  const lightnessValues = base.map((stop) => stop.lch.l);
  const chromaValues = base.map((stop) => stop.lch.c);
  const meanLightness = lightnessValues.reduce((sum, value) => sum + value, 0) / base.length;
  const meanChroma = chromaValues.reduce((sum, value) => sum + value, 0) / base.length;
  const stops = base.map((stop, stopIndex) =>
    transformStop(stop, stopIndex, base, family, strength, meanLightness, meanChroma));
  return stops.map(({ lch, ...stop }) => stop);
}

export function generateCandidates(stopsInput) {
  const base = toLchStops(normalizeStops(stopsInput));
  const candidates = [];

  for (const [family, count] of Object.entries(FAMILY_COUNTS)) {
    for (let index = 0; index < count; index += 1) {
      candidates.push({
        id: candidates.length + 1,
        family,
        variant: index + 1,
        stops: createCandidate(base, family, index, count),
      });
    }
  }
  return candidates;
}
