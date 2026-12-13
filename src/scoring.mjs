import { clamp01 } from './color.mjs';
import { calculateMetrics } from './scoring/metrics.mjs';
import { DEFAULT_WEIGHTS,weightsFor } from './scoring/weights.mjs';
export { DEFAULT_WEIGHTS,weightsFor };
export function scoreGradient(stops,original=stops,options={}){const {scores,contrast,interpolation}=calculateMetrics(stops,original,options),weights=weightsFor(options.weights),score=Object.entries(scores).reduce((sum,[key,value])=>sum+clamp01(value)*weights[key],0)*100;return {score:Number(score.toFixed(4)),scores:Object.fromEntries(Object.entries(scores).map(([key,value])=>[key,Number((clamp01(value)*100).toFixed(2))])),contrast,interpolation,stopCount:stops.length};}
