import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreGradient,DEFAULT_WEIGHTS } from '../src/scoring.mjs';
import { normalizeStops } from '../src/color.mjs';

test('readability is opt-in and can be enabled by weight',()=>{assert.equal(DEFAULT_WEIGHTS.readability,0);const stops=normalizeStops(['#000000','#FFFFFF']);assert.ok(scoreGradient(stops,stops,{weights:{readability:1}}).scores.readability>=0);});
test('scores all configured criteria and returns bounded score',()=>{const s=normalizeStops(['#FF1755','#893BFF']),r=scoreGradient(s,s);assert.equal(Object.keys(r.scores).length,10);assert.ok(r.score>=0&&r.score<=100);});
test('perceptual uniformity uses color change per gradient position',()=>{const uniform=normalizeStops(['#000000','#FFFFFF']),compressed=normalizeStops([{position:0,color:'#000000'},{position:.1,color:'#333333'},{position:1,color:'#FFFFFF'}]);assert.ok(scoreGradient(uniform,uniform).scores.perceptualUniformity>scoreGradient(compressed,compressed).scores.perceptualUniformity);});
