import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { harmonizeGradient, generateCandidates, FAMILY_COUNTS } from '../index.mjs';

const pair=['#FF1755','#893BFF'];
test('generates exactly 106 candidates across the defined families',()=>{const c=generateCandidates(pair);assert.equal(c.length,106);assert.deepEqual(Object.fromEntries(Object.keys(FAMILY_COUNTS).map(k=>[k,c.filter(x=>x.family===k).length])),FAMILY_COUNTS)});
test('candidate generation and result are deterministic',()=>{assert.deepEqual(generateCandidates(pair),generateCandidates(pair));assert.deepEqual(harmonizeGradient(pair),harmonizeGradient(pair))});
test('supports multiple stops and evenly spaced positions',()=>{const r=harmonizeGradient(['#FF0000','#00FF00','#0000FF']);assert.equal(r.result.length,3);assert.deepEqual(r.original.map(x=>x.position),[0,.5,1]);assert.equal(r.sampleCount,106)});
test('respects explicit positions and keeps them fixed by default',()=>{const r=harmonizeGradient([{position:0,color:'#FF0000'},{position:.3,color:'#00FF00'},{position:1,color:'#0000FF'}]);assert.deepEqual(r.result.map(x=>x.position),[0,.3,1])});
test('honors color and position locks',()=>{const r=harmonizeGradient([{position:0,color:'#FF0000',lockColor:true},{position:.3,color:'#00FF00',lockPosition:true},{position:1,color:'#0000FF'}],{optimizePositions:true});assert.equal(r.result[0].color,'#FF0000');assert.equal(r.result[1].position,.3)});
test('rejects malformed colors, ordering and options',()=>{assert.throws(()=>harmonizeGradient(['red','#FFFFFF']));assert.throws(()=>harmonizeGradient([{position:0,color:'#000000'},{position:.8,color:'#FFFFFF'},{position:.7,color:'#000000'},{position:1,color:'#FFFFFF'}]));assert.throws(()=>harmonizeGradient(pair,{topRatio:0}))});
test('handles achromatic stops',()=>{const r=harmonizeGradient(['#000000','#FFFFFF'],{scoring:true});assert.equal(r.result.length,2);assert.ok(r.result.every(s=>/^#[\dA-F]{6}$/.test(s.color)))});
test('supports scoring off and on with all ten metrics',()=>{assert.equal(harmonizeGradient(pair).score,null);const r=harmonizeGradient(pair,{scoring:true});assert.equal(r.sampleCount,106);assert.equal(Object.keys(r.evaluation.scores).length,10);assert.ok(r.originalEvaluation.score>=0&&r.originalEvaluation.score<=100)});
test('position optimizer keeps endpoints, order, and minimum gap',()=>{const r=harmonizeGradient(['#FF0000','#00FF00','#0000FF','#FFFFFF'],{optimizePositions:true,minGap:.08});const p=r.result.map(s=>s.position);assert.equal(p[0],0);assert.equal(p.at(-1),1);assert.ok(p.every((x,i)=>!i||x-p[i-1]>=.08-1e-9))});
test('position locks with impossible minimum gaps are rejected',()=>{assert.throws(()=>harmonizeGradient([{position:0,color:'#000000'},{position:.1,color:'#FFFFFF',lockPosition:true},{position:1,color:'#000000'}],{optimizePositions:true,minGap:.2}))});
test('shared segment endpoints are deduplicated in scoring interpolation',()=>{const r=harmonizeGradient(['#000000','#777777','#FFFFFF'],{scoring:true,includeInterpolation:true});assert.equal(r.evaluation.interpolation.length,33);assert.equal(r.interpolation.length,33)});
test('CLI pretty print shows change and scores; JSON includes change metrics',()=>{const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));const pretty=execFileSync(process.execPath,[cli,'#FF1755','#893BFF','--score','--pretty-print'],{encoding:'utf8'});assert.match(pretty,/Mean stop color change: [\d.]+%/);assert.match(pretty,/Δ [\d.]+%/);assert.match(pretty,/Original/);assert.match(pretty,/Adjusted/);assert.ok(pretty.indexOf('Original')<pretty.indexOf('Adjusted'));assert.match(pretty,/Score breakdown/);assert.match(pretty,/identity/);const json=JSON.parse(execFileSync(process.execPath,[cli,'#FF1755','#893BFF'],{encoding:'utf8'}));assert.equal(json.sampleCount,106);assert.equal(json.change.metric,'oklab-distance-x100');assert.equal(json.change.stops.length,2);assert.ok(json.change.meanPercent>=0)});


