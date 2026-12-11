import { converter } from 'culori';
import { toHex, toLab, toLch, sampleGradient, clamp01 } from './color.mjs';

export const DEFAULT_WEIGHTS = Object.freeze({identity:20,chroma:15,lightness:10,smoothness:10,harmony:10,readability:10,segmentConsistency:8,junctionSmoothness:8,perceptualUniformity:5,diversity:4});
const toRgb=converter('rgb');
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
const gauss=(x,s)=>Math.exp(-0.5*(x/s)**2);
const dist=(a,b)=>Math.hypot(a.l-b.l,a.a-b.a,a.b-b.b);
function weightsFor(overrides={}) {
  if(!overrides || typeof overrides!=='object' || Array.isArray(overrides)) throw new TypeError('weights must be an object');
  for(const k of Object.keys(overrides)) if(!(k in DEFAULT_WEIGHTS)) throw new TypeError(`Unknown score weight: ${k}`);
  const w={...DEFAULT_WEIGHTS,...overrides};
  for(const [k,v] of Object.entries(w)) if(!Number.isFinite(v)||v<0) throw new RangeError(`Weight ${k} must be a non-negative number`);
  const total=Object.values(w).reduce((a,b)=>a+b,0); if(total<=0) throw new RangeError('At least one score weight must be positive');
  return Object.fromEntries(Object.entries(w).map(([k,v])=>[k,v/total]));
}
const linear=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
const luminance=c=>{const r=toRgb(c);return .2126*linear(r.r)+.7152*linear(r.g)+.0722*linear(r.b)};
const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const hueDist=(a,b)=>Math.abs(((b-a+540)%360)-180);
function calculate(stops, original, options) {
  const pts=sampleGradient(stops), orig=sampleGradient(original), labs=pts.map(p=>toLab(p.color)), origLabs=orig.map(p=>toLab(p.color));
  const identity=mean(stops.map((s,i)=>dist(toLab(s.color),toLab(original[i].color))));
  const identityScore=gauss(identity,.12);
  const chromas=pts.map((p,i)=>({c:toLch(p.color).c,oc:toLch(orig[i].color).c}));
  const chromaScore=mean(chromas.map(({c,oc})=>gauss(Math.max(0,c-.19),.075)*gauss(Math.max(0,Math.min(oc,.17)*.6-c),.055)));
  const lightnessScore=mean(pts.map((p,i)=>{const l=toLch(p.color).l,ol=toLch(orig[i].color).l;return gauss(Math.max(0,Math.min(.45,ol)-l,l-Math.max(.85,ol)),.15)}));
  const distances=labs.slice(1).map((x,i)=>dist(x,labs[i]));
  const dmean=mean(distances), variation=dmean?Math.sqrt(mean(distances.map(x=>(x-dmean)**2)))/dmean:0;
  const smoothness=gauss(variation,.5);
  const hueScores=stops.map((s,i)=>{const a=toLch(s.color),b=toLch(original[i].color); if(a.c<.015||b.c<.015)return 1;return .4*Math.max(...[0,30,60,90,120,150,180].map(x=>gauss(hueDist(a.h,b.h)-x,12)))+.6*gauss(hueDist(a.h,b.h)-hueDist(b.h,toLch(original[(i+1)%original.length].color).h),40)});
  const harmony=mean(hueScores);
  const background=options.background??'#313338', target=options.targetContrast??4.5;
  const ratios=pts.map(p=>contrast(p.color,background)); const readability=.75*clamp01(Math.min(...ratios)/target)+.25*clamp01(mean(ratios)/target);
  const segScores=[];
  for(let i=0;i<stops.length-1;i++){const seg=pts.filter(p=>p.segment===i).map(p=>toLab(p.color));const ds=seg.slice(1).map((x,j)=>dist(x,seg[j]));const m=mean(ds);segScores.push(m?gauss(Math.sqrt(mean(ds.map(x=>(x-m)**2)))/m,.45):1)}
  const segmentConsistency=gauss(Math.sqrt(mean(segScores.map(x=>(x-mean(segScores))**2))),.22);
  const junctions=[];
  for(let i=1;i<stops.length-1;i++){const left=dist(toLab(stops[i].color),toLab(interpolateAt(stops[i-1],stops[i],.9))),right=dist(toLab(interpolateAt(stops[i],stops[i+1],.1)),toLab(stops[i].color));junctions.push(gauss(Math.abs(left-right),.035))}
  const junctionSmoothness=junctions.length?mean(junctions):1;
  const stepMean=mean(distances), perceptualUniformity=stepMean?gauss(Math.sqrt(mean(distances.map(x=>(x-stepMean)**2)))/stepMean,.55):1;
  const diversity=stops.length>2?clamp01(mean(stops.slice(1).map((s,i)=>dist(toLab(s.color),toLab(stops[i].color))/.15))):1;
  const scores={identity:identityScore,chroma:chromaScore,lightness:lightnessScore,smoothness,harmony,readability,segmentConsistency,junctionSmoothness,perceptualUniformity,diversity};
  const weights=weightsFor(options.weights);
  const score=Object.entries(scores).reduce((sum,[k,v])=>sum+clamp01(v)*weights[k],0)*100;
  return {score:Number(score.toFixed(4)),scores:Object.fromEntries(Object.entries(scores).map(([k,v])=>[k,Number((clamp01(v)*100).toFixed(2))])),contrast:{minimum:Number(Math.min(...ratios).toFixed(4)),average:Number(mean(ratios).toFixed(4)),target,passes:Math.min(...ratios)>=target},interpolation:pts.map(p=>p.color)};
}
function interpolateAt(a,b,t){const x=toLab(a.color),y=toLab(b.color);return {mode:'oklab',l:x.l+(y.l-x.l)*t,a:x.a+(y.a-x.a)*t,b:x.b+(y.b-x.b)*t}}
export function scoreGradient(stops, original=stops, options={}) { return {...calculate(stops,original,options),stopCount:stops.length}; }
export function weightedMedian(values,weights) {
  if(values.length!==weights.length||!values.length) throw new TypeError('values and weights must be non-empty arrays of equal length');
  const sorted=values.map((value,i)=>({value,weight:weights[i]})).sort((a,b)=>a.value-b.value);const total=sorted.reduce((s,x)=>s+x.weight,0);let acc=0;
  for(const x of sorted){acc+=x.weight;if(acc>=total/2)return x.value;}return sorted.at(-1).value;
}
export { weightsFor };
