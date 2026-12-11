#!/usr/bin/env node
import { harmonizeGradient, formatGradient, interpolateStops } from './gradient.mjs';
const argv=process.argv.slice(2), values=new Map(), flags=new Set(), positional=[];
if(argv.includes('--help')||argv.includes('-h')){
 console.log('Usage: bgradient <HEX...> [options]');
 console.log('Options: --stops JSON --score --top-ratio N --score-power N --background HEX --contrast N --strength N --optimize-positions --min-gap N --format json|hex|css --pretty-print --candidates --interpolation');
 process.exit(0);
}
for(let i=0;i<argv.length;i++){
 const arg=argv[i];
 if(!arg.startsWith('--')){positional.push(arg);continue;}
 const eq=arg.indexOf('='); if(eq>=0){values.set(arg.slice(2,eq),arg.slice(eq+1));continue;}
 const key=arg.slice(2);
 if(['score','optimize-positions','candidates','interpolation','pretty-print'].includes(key)){flags.add(key);continue;}
 if(i+1>=argv.length)throw new Error(`Missing value for --${key}`);
 values.set(key,argv[++i]);
}
const flag=(name,fallback)=>values.has(name)?values.get(name):fallback;
function parseStopsArgument(value){
 try{return JSON.parse(value)}catch{
  // Windows PowerShell's legacy native-argument mode can strip JSON quotes.
  const repaired=value
   .replace(/([{,]\s*)([A-Za-z_$][\w$]*)(\s*:)/g,'$1"$2"$3')
   .replace(/(:\s*)(#[\da-f]{6})(\s*[,}\]])/gi,'$1"$2"$3');
  return JSON.parse(repaired);
 }
}
function pretty(result){
 const shifts=result.change.stops.map(stop=>stop.percent);
 const averageShift=result.change.meanPercent;
 const colorize=Boolean(process.stdout.isTTY&&!process.env.NO_COLOR);
 const width=Math.max(12,Math.min(72,(process.stdout.columns||80)-6));
 const bar=stops=>Array.from({length:width},(_,i)=>{
  if(!colorize)return '█';
  const hex=interpolateStops(stops,i/(width-1)),n=parseInt(hex.slice(1),16),r=n>>16&255,g=n>>8&255,b=n&255;
  return `\x1b[48;2;${r};${g};${b}m \x1b[0m`;
 }).join('');
 console.log('Better Gradient');
 console.log(`Aggregation: ${result.scoring ? 'weighted median' : 'component median'} · ${result.selectedSampleCount}/${result.sampleCount} candidates`);
 console.log(`Mean stop color change: ${averageShift.toFixed(2)}% (OKLab distance × 100)`);
 console.log('');
 for(const [label,stops] of [['Original',result.original],['Adjusted',result.result]]){
  console.log(label);
  console.log(`  ${bar(stops)}`);
  stops.forEach((s,i)=>console.log(`  ${String(i+1).padStart(2,'0')}  ${s.position.toFixed(3)}  ${s.color}${label==='Adjusted' ? `  Δ ${shifts[i].toFixed(2)}%` : ''}`));
  console.log('');
 }
 if(result.scoring&&result.evaluation){
  console.log(`Score: ${result.score.toFixed(2)}/100  ·  contrast min ${result.evaluation.contrast.minimum.toFixed(2)}:1 (target ${result.evaluation.contrast.target}:1)`);
  console.log('Score breakdown');
  for(const [key,value] of Object.entries(result.evaluation.scores))console.log(`  ${key.padEnd(22)} ${value.toFixed(2)}`);
 }
}
try{
 let stops;const stopArg=flag('stops');
 if(stopArg!==undefined)stops=parseStopsArgument(stopArg);
 else if(positional.length===1&&positional[0].startsWith('['))stops=JSON.parse(positional[0]);
 else stops=positional;
 if(!Array.isArray(stops)||stops.length<2)throw new Error('Usage: bgradient <HEX...> [--stops JSON] [--score] [--optimize-positions]');
 const output=harmonizeGradient(stops,{scoring:flags.has('score'),topRatio:Number(flag('top-ratio',.5)),scorePower:Number(flag('score-power',3)),background:flag('background','#313338'),targetContrast:Number(flag('contrast',4.5)),strength:Number(flag('strength',1)),optimizePositions:flags.has('optimize-positions'),minGap:Number(flag('min-gap',.001)),includeCandidates:flags.has('candidates'),includeInterpolation:flags.has('interpolation')});
 if(flags.has('pretty-print')){
  if(flag('format','json')!=='json')throw new Error('--pretty-print can only be used with JSON output (the default)');
  pretty(output);
 }else console.log(formatGradient(output,flag('format','json')));
}catch(error){console.error(`bgradient: ${error.message}`);process.exitCode=1}
