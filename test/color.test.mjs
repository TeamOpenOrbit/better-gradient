import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeStops,parseHex,interpolateStops,sampleGradient } from '../src/color.mjs';

test('normalizes HEX colors and evenly spaced stops',()=>{const stops=normalizeStops(['#ff0000','#00ff00','#0000ff']);assert.deepEqual(stops.map(s=>s.position),[0,.5,1]);assert.ok(stops.every(s=>/^#[\dA-F]{6}$/.test(s.color)));assert.equal(stops[0].color,'#FF0000');assert.equal(stops[1].color,'#00FF00');});
test('rejects malformed colors and invalid stop order',()=>{assert.throws(()=>parseHex('red'));assert.throws(()=>normalizeStops([{position:0,color:'#000000'},{position:.8,color:'#FFFFFF'},{position:.7,color:'#000000'},{position:1,color:'#FFFFFF'}]));});
test('interpolates and samples shared endpoints once',()=>{const stops=normalizeStops(['#000000','#777777','#FFFFFF']);assert.match(interpolateStops(stops,.5),/^#[\dA-F]{6}$/);assert.equal(sampleGradient(stops).length,33);});
