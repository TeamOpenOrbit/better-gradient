import test from 'node:test';
import assert from 'node:assert/strict';
import { harmonizeGradient,generateCandidates,FAMILY_COUNTS } from '../index.mjs';

const pair=['#FF1755','#893BFF'];
test('generates exactly 106 candidates across families',()=>{const c=generateCandidates(pair);assert.equal(c.length,106);assert.deepEqual(Object.fromEntries(Object.keys(FAMILY_COUNTS).map(k=>[k,c.filter(x=>x.family===k).length])),FAMILY_COUNTS);});
test('candidate generation and harmonization are deterministic',()=>{assert.deepEqual(generateCandidates(pair),generateCandidates(pair));assert.deepEqual(harmonizeGradient(pair),harmonizeGradient(pair));});
test('supports multiple stops and explicit positions',()=>{const r=harmonizeGradient(['#FF0000','#00FF00','#0000FF']);assert.deepEqual(r.original.map(x=>x.position),[0,.5,1]);const explicit=harmonizeGradient([{position:0,color:'#FF0000'},{position:.3,color:'#00FF00'},{position:1,color:'#0000FF'}]);assert.deepEqual(explicit.result.map(x=>x.position),[0,.3,1]);});
test('honors color and position locks',()=>{const r=harmonizeGradient([{position:0,color:'#FF0000',lockColor:true},{position:.3,color:'#00FF00',lockPosition:true},{position:1,color:'#0000FF'}],{optimizePositions:true});assert.equal(r.result[0].color,'#FF0000');assert.equal(r.result[1].position,.3);});
test('validates options and handles achromatic stops',()=>{assert.throws(()=>harmonizeGradient(pair,{topRatio:0}));const r=harmonizeGradient(['#000000','#FFFFFF'],{scoring:true});assert.equal(r.result.length,2);});
test('scored result is no worse than its highest scoring candidate',()=>{const r=harmonizeGradient(pair,{scoring:true,includeCandidates:true});assert.ok(r.score>=Math.max(...r.candidates.map(c=>c.score))-1e-8);});
test('position optimization maintains gaps and rejects impossible locked gaps',()=>{const r=harmonizeGradient(['#FF0000','#00FF00','#0000FF','#FFFFFF'],{optimizePositions:true,minGap:.08}),p=r.result.map(s=>s.position);assert.ok(p.every((x,i)=>!i||x-p[i-1]>=.08-1e-9));assert.throws(()=>harmonizeGradient([{position:0,color:'#000000'},{position:.1,color:'#FFFFFF',lockPosition:true},{position:1,color:'#000000'}],{optimizePositions:true,minGap:.2}));});
test('shared sample endpoints are counted once',()=>{const r=harmonizeGradient(['#000000','#777777','#FFFFFF'],{scoring:true,includeInterpolation:true});assert.equal(r.evaluation.interpolation.length,33);assert.equal(r.interpolation.length,33);});
