import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
test('CLI pretty report includes score and change metrics',()=>{const output=execFileSync(process.execPath,[cli,'#FF1755','#893BFF','--score','--pretty-print'],{encoding:'utf8'});assert.match(output,/Mean stop color change: [\d.]+%/);assert.match(output,/Δ [\d.]+%/);assert.match(output,/Score breakdown/);});
test('CLI JSON output includes change metrics',()=>{const output=JSON.parse(execFileSync(process.execPath,[cli,'#FF1755','#893BFF'],{encoding:'utf8'}));assert.equal(output.change.metric,'oklab-distance-x100');assert.equal(output.change.stops.length,2);assert.ok(output.change.meanPercent>=0);});
test('CLI repairs PowerShell-stripped quotes in stop JSON',()=>{const stops='[{position:0,color:#FF1755},{position:0.35,color:#FFDD00},{position:1,color:#893BFF}]',output=JSON.parse(execFileSync(process.execPath,[cli,'--stops',stops,'--score'],{encoding:'utf8'}));assert.equal(output.original.length,3);assert.equal(output.original[1].position,.35);});
test('CLI help explains common workflows, defaults, and examples',()=>{const output=execFileSync(process.execPath,[cli,'--help'],{encoding:'utf8'});assert.match(output,/START HERE/);assert.match(output,/INPUT COLORS/);assert.match(output,/default: 0\.5/);assert.match(output,/--stops/);assert.match(output,/EXAMPLES/);});
