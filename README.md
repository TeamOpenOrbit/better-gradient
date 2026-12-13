# better-gradient

A deterministic Node.js library and CLI that generates 106 perceptual multi-stop gradient candidates and summarizes their central distribution. It uses Culori for OKLCH/OKLab conversion and sRGB gamut mapping.

## Install and use

For local global use, run `npm link` from this project directory. The CLI is then available as `bgradient` in the current Node/npm environment. Remove the global link with `npm unlink -g better-gradient`.

```sh
npm install
bgradient '#FF1755' '#893BFF'
bgradient '#FF1755' '#FFDD00' '#2977FF' '#893BFF' --score --format css
bgradient '#FF1755' '#893BFF' --score --pretty-print
```

Two colors are the shorthand for two stops. For explicit positions, pass JSON:

```sh
bgradient --stops '[{"position":0,"color":"#FF1755"},{"position":0.35,"color":"#FFDD00"},{"position":1,"color":"#893BFF"}]' --score
```

CLI options: `--score`, `--top-ratio 0.5`, `--score-power 3`, `--background '#FFFFFF'`, `--contrast 4.5`, `--strength 1`, `--optimize-positions`, `--min-gap 0.01`, `--format json|hex|css`, `--pretty-print` for a terminal-friendly report with long original and adjusted gradient bars, plus average and per-stop OKLab color-change percentages, and a score breakdown when scoring is enabled, `--candidates`, and `--interpolation`. Detailed candidate and interpolation arrays are opt-in. Use `--pretty-print` with the default JSON format; it prints a human-readable terminal report instead of raw JSON.

## Library

```js
import { harmonizeGradient } from 'better-gradient';

const result = harmonizeGradient([
  '#FF1755',
  { position: 0.35, color: '#FFDD00' },
  '#893BFF'
], {
  scoring: true,
  topRatio: 0.5,
  scorePower: 3,
  optimizePositions: false,
  weights: { identity: 25, readability: 15 }
});
console.log(result.result); // [{ position, color }, ...]
```

Stops may be HEX strings or `{ position, color, lockColor, lockPosition }` objects. Unspecified positions are evenly spaced; all positions must be strictly increasing, with endpoints at 0 and 1. Positions stay fixed unless `optimizePositions` is true. Color locks are honored during candidate transforms and final aggregation. Position locks divide the optimization into independently fitted sections. `minGap` defaults to 0.01.

`strength` ranges from 0 (original stops) to 1 (full candidate transform). `generateCandidates(stops)` returns the deterministic candidate set; each candidate has an id, family, variant, and complete stop array. The family counts are 16 lightness, 16 chroma, 12 hue, 12 lightness balance, 12 chroma balance, 12 hue convergence, 12 adaptive softening, and 14 hybrid.

The default unscored selection is the 53 candidates nearest the component-wise median in OKLab 3n-dimensional space, followed by component-wise medians. With `scoring: true`, candidates are ranked by score and the top fraction is aggregated with a weighted median; candidate weights are `(score / 100) ** scorePower`. Default score weights are identity 20, chroma 15, lightness 10, smoothness 10, harmony 10, readability 0, segmentConsistency 8, junctionSmoothness 8, perceptualUniformity 10, and diversity 4. Readability is opt-in: pass `weights: { readability: 10 }` (or another positive value) when optimizing for text contrast against the configured background. Overrides are normalized automatically. Each adjacent segment is evaluated at 17 evenly spaced positions; shared stop endpoints are counted once. Perceptual uniformity measures the variation in OKLab change per unit of gradient position, accounting for nonuniform stop spacing. The aggregated result is reevaluated and replaced by the best individual candidate if that candidate scores higher (or is the only one meeting the requested contrast).

`includeCandidates` and `includeInterpolation` add detailed data to the result. `formatGradient(result, 'json'|'hex'|'css')` formats output.

Every result includes a `change` object with the mean and per-stop color shift from the original. `percent` is OKLab Euclidean distance multiplied by 100 (a normalized color-distance indicator, not an RGB channel percentage); `metric` names this calculation.

## Limitations

This is a deterministic heuristic, not a validated model of human vision or an objective definition of beauty. OKLab is used as a perceptually oriented color space, while the scoring rules encode configurable design preferences. They cannot infer brand intent, cultural context, surrounding UI, display calibration, or every accessibility need. Contrast scoring uses one background and a target ratio. Review the generated stops in their real design context.

## Development

```sh
npm test
bgradient '#FF1755' '#893BFF' --score --pretty-print
```




