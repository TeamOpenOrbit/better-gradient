import { toLab, fromLabVector, toHex, parseHex, normalizeStops, lerp, hueDelta, modHue, sampleGradient, interpolateStops } from './color.mjs';
import { scoreGradient, weightedMedian, weightsFor } from './scoring.mjs';

export const FAMILY_COUNTS=Object.freeze({'lightness':16,'chroma':16,'hue':12,'lightness-balance':12,'chroma-balance':12,'hue-convergence':12,'adaptive-softening':12,'hybrid':14});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const pct=(x,d=4)=>Number(x.toFixed(d));
function lch(stops){return stops.map(s=>({...s,lch:parseHex(s.color)}))}
function candidate(base,family,index,count){
  const t=(index+1)/count, ls=base.map(s=>s.lch.l), cs=base.map(s=>s.lch.c), hs=base.map(s=>s.lch.h);
  const meanL=ls.reduce((a,b)=>a+b,0)/ls.length, meanC=cs.reduce((a,b)=>a+b,0)/cs.length;
  const out=base.map((s,i)=>{let {l,c,h}=s.lch; const center=(i/(base.length-1))*2-1, prev=base[Math.max(0,i-1)].lch, next=base[Math.min(base.length-1,i+1)].lch;
    switch(family){
      case 'lightness': l=lerp(l,clamp(meanL+(t-.5)*.28,.38,.82),.08+t*.32); break;
      case 'chroma': c*=1-(.02+t*.34); break;
      case 'hue': if(c>.004) h+= (t-.5)*28; break;
      case 'lightness-balance': l=lerp(l,lerp(meanL,(prev.l+next.l)/2,.5),.12+t*.58); break;
      case 'chroma-balance': c=lerp(c,lerp(meanC,(prev.c+next.c)/2,.5),.12+t*.58); break;
      case 'hue-convergence': {const target=base[0].lch.h+hueDelta(base[0].lch.h,base.at(-1).lch.h)*(i/(base.length-1)); if(c>.004)h+=hueDelta(h,target)*(.08+t*.36);break;}
      case 'adaptive-softening': c-=Math.max(0,c-.105)*(.08+t*.65); l=lerp(l,clamp(l,.42,.84),.03+t*.14); break;
      case 'hybrid': l=lerp(l,clamp(meanL+center*(meanL-l)*.25,.4,.82),.1+t*.32);c=lerp(c,Math.min(meanC,.16),.1+t*.38); if(c>.004)h+=hueDelta(h,base[0].lch.h+hueDelta(base[0].lch.h,base.at(-1).lch.h)*(i/(base.length-1)))*(.04+t*.18);break;
    }
    const color=s.lockColor?s.color:toHex({l,c,h}); return {...s,color};
  });
  return out.map(({lch,...s})=>s);
}
export function generateCandidates(stopsInput){
  const stops=normalizeStops(stopsInput), base=lch(stops), candidates=[];
  for(const [family,count] of Object.entries(FAMILY_COUNTS)) for(let i=0;i<count;i++) candidates.push({id:candidates.length+1,family,variant:i+1,stops:candidate(base,family,i,count)});
  return candidates;
}
function vec(stops){return stops.flatMap(s=>{const x=toLab(s.color);return [x.l,x.a,x.b]})}
function distance(a,b){return Math.sqrt(a.reduce((sum,x,i)=>sum+(x-b[i])**2,0))}
function median(a){const s=[...a].sort((x,y)=>x-y),n=s.length;return n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2}
function optimizePositions(stops,minGap){
  const n=stops.length, result=stops.map(s=>({...s})), locked=[0,...stops.map((s,i)=>s.lockPosition?i:-1).filter(i=>i>0&&i<n-1),n-1];
  for(let a=0;a<locked.length-1;a++){const left=locked[a],right=locked[a+1],span=stops[right].position-stops[left].position,k=right-left;if(span<(k*minGap)-1e-10)throw new RangeError('Locked positions leave insufficient room for minimumGap');
    const d=[];for(let i=left;i<right;i++)d.push(Math.hypot(...(()=>{const x=toLab(stops[i].color),y=toLab(stops[i+1].color);return [x.l-y.l,x.a-y.a,x.b-y.b]})()));
    const free=span-k*minGap,total=d.reduce((x,y)=>x+y,0)||k;
    for(let j=1;j<k;j++){const cumulative=d.slice(0,j).reduce((x,y)=>x+y,0)||j;result[left+j].position=stops[left].position+j*minGap+free*cumulative/total;}
  }
  return result;
}
function normalizeCandidates(input, strength){
  const original=normalizeStops(input); if(!Number.isFinite(strength)||strength<0||strength>1)throw new RangeError('strength must be between 0 and 1');
  return {original, candidates:generateCandidates(original).map(c=>({...c,stops:c.stops.map((s,i)=>({...s,color:original[i].lockColor?original[i].color:toHex((()=>{const a=toLab(original[i].color),b=toLab(s.color);return fromLabVector([lerp(a.l,b.l,strength),lerp(a.a,b.a,strength),lerp(a.b,b.b,strength)])})())}))}))};
}
export function harmonizeGradient(input,options={}){
  if(!options||typeof options!=='object'||Array.isArray(options))throw new TypeError('options must be an object');
  const {original,candidates}=normalizeCandidates(input,options.strength??1), scoring=options.scoring??false, topRatio=options.topRatio??.5, scorePower=options.scorePower??3;
  if(typeof scoring!=='boolean')throw new TypeError('scoring must be a boolean');
  if(options.optimizePositions!==undefined&&typeof options.optimizePositions!=='boolean')throw new TypeError('optimizePositions must be a boolean');
  weightsFor(options.weights);
  if(!Number.isFinite(topRatio)||topRatio<=0||topRatio>1)throw new RangeError('topRatio must be greater than 0 and at most 1');
  if(!Number.isFinite(scorePower)||scorePower<0)throw new RangeError('scorePower must be non-negative');
  if(options.targetContrast!==undefined&&(!Number.isFinite(options.targetContrast)||options.targetContrast<1||options.targetContrast>21))throw new RangeError('targetContrast must be between 1 and 21');
  if(options.background!==undefined)parseHex(options.background);
  const vectors=candidates.map(c=>vec(c.stops));
  const center=Array.from({length:original.length*3},(_,i)=>median(vectors.map(v=>v[i])));
  const scales=center.map((_,i)=>{const values=vectors.map(v=>v[i]),m=values.reduce((a,b)=>a+b,0)/values.length;return Math.max(0.01,Math.sqrt(values.reduce((sum,x)=>sum+(x-m)**2,0)/values.length))});
  const ranked=candidates.map((c,index)=>{const vector=vectors[index];const evaluation=scoring?scoreGradient(c.stops,original,options):null;const normalizedDistance=distance(vector.map((x,i)=>(x-center[i])/scales[i]),center.map(()=>0));return {...c,vector,distance:normalizedDistance,evaluation}});
  ranked.sort((a,b)=>scoring?(b.evaluation.score-a.evaluation.score||a.distance-b.distance):(a.distance-b.distance||a.id-b.id));
  const selectedCount=scoring?Math.max(1,Math.ceil(ranked.length*topRatio)):53, selected=ranked.slice(0,selectedCount);
  const weights=scoring?selected.map(x=>Math.max(1e-9,(x.evaluation.score/100)**scorePower)):selected.map(()=>1);
  const values=Array.from({length:original.length*3},(_,i)=>scoring?weightedMedian(selected.map(x=>x.vector[i]),weights):median(selected.map(x=>x.vector[i])));
  const proposed=original.map((s,i)=>({...s,color:s.lockColor?s.color:toHex(fromLabVector(values.slice(i*3,i*3+3)))}));
  const minGap=options.minGap??0.001;if(!Number.isFinite(minGap)||minGap<0||minGap>1/(original.length-1))throw new RangeError('minGap must be non-negative and smaller than the evenly spaced stop gap');
  const result=options.optimizePositions?optimizePositions(proposed,minGap):proposed;
  const evaluation=scoring?scoreGradient(result,original,options):null;
  const best=ranked[0]; let final=result,finalEvaluation=evaluation,selection='median';
  if(scoring&&(evaluation.score<best.evaluation.score-2||(!evaluation.contrast.passes&&best.evaluation.contrast.passes))){final=best.stops;finalEvaluation=best.evaluation;selection='best-sample-fallback';}
  const originalEvaluation=scoring?scoreGradient(original,original,options):null;
  const changes=final.map((stop,i)=>{
    const before=toLab(original[i].color),after=toLab(stop.color);
    const distance=Math.hypot(before.l-after.l,before.a-after.a,before.b-after.b);
    return {index:i+1,from:original[i].color,to:stop.color,oklabDistance:Number(distance.toFixed(6)),percent:Number((distance*100).toFixed(2))};
  });
  const meanChangePercent=changes.reduce((sum,change)=>sum+change.percent,0)/changes.length;
  return {original:original.map(({lockColor,lockPosition,...s})=>s),result:final.map(({lockColor,lockPosition,...s})=>s),change:{metric:'oklab-distance-x100',meanPercent:Number(meanChangePercent.toFixed(2)),stops:changes},selection,scoring,score:finalEvaluation?.score??null,evaluation:finalEvaluation,originalEvaluation,sampleCount:candidates.length,selectedSampleCount:selected.length,bestSample:{id:best.id,family:best.family,variant:best.variant,stops:best.stops.map(({lockColor,lockPosition,...s})=>s),...(best.evaluation??{})},candidates:options.includeCandidates?ranked.map(c=>({id:c.id,family:c.family,variant:c.variant,stops:c.stops.map(({lockColor,lockPosition,...s})=>s),score:c.evaluation?.score??null,scores:c.evaluation?.scores??null})):undefined,interpolation:options.includeInterpolation?sampleGradient(final):undefined};
}
export const harmonizePair=(start,end,options={})=>harmonizeGradient([start,end],options);
export function formatGradient(result,format='json'){
 const stops=result.result;
 if(format==='hex')return stops.map(s=>s.color).join(' ');
 if(format==='css')return `linear-gradient(90deg, ${stops.map(s=>`${s.color} ${pct(s.position*100,2)}%`).join(', ')})`;
 if(format==='json')return JSON.stringify(result,null,2);
 throw new TypeError(`Unknown output format: ${format}`);
}



