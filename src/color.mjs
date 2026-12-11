import { converter, formatHex, clampChroma } from 'culori';

export const toLch = converter('oklch');
export const toLab = converter('oklab');
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const hueDelta = (a, b) => ((b - a + 540) % 360) - 180;
export const modHue = h => ((h % 360) + 360) % 360;
export function parseHex(value) {
  if (typeof value !== 'string' || !/^#?[\da-f]{6}$/i.test(value)) throw new TypeError(`Expected a 6-digit HEX color, received ${String(value)}`);
  const color = toLch(value.startsWith('#') ? value : `#${value}`);
  return { mode: 'oklch', l: color.l, c: color.c, h: color.h ?? 0 };
}
export function normalizeLch(c) {
  return clampChroma({ mode:'oklch', l:clamp(c.l,0,1), c:Math.max(0,c.c), h:modHue(c.h ?? 0) }, 'oklch');
}
export function toHex(c) { return formatHex(normalizeLch(c)).toUpperCase(); }
export function labVector(c) { const x=toLab(toHex(c)); return [x.l,x.a,x.b]; }
export function fromLabVector(v) { return toLch({mode:'oklab',l:v[0],a:v[1],b:v[2]}); }
export function normalizeStops(input) {
  if (!Array.isArray(input) || input.length < 2) throw new TypeError('stops must contain at least two colors');
  const stops = input.map((entry,i) => {
    const object = typeof entry === 'string' ? {color:entry} : entry;
    if (!object || typeof object !== 'object') throw new TypeError(`Invalid stop at index ${i}`);
    const position = object.position === undefined ? i/(input.length-1) : object.position;
    if (!Number.isFinite(position) || position < 0 || position > 1) throw new RangeError(`Stop ${i} position must be between 0 and 1`);
    return {position, color:toHex(parseHex(object.color)), lockColor:object.lockColor === true, lockPosition:object.lockPosition === true};
  });
  if (stops.some((s,i)=>i && s.position <= stops[i-1].position)) throw new RangeError('Stop positions must be strictly increasing');
  if (stops[0].position !== 0 || stops.at(-1).position !== 1) throw new RangeError('First and last stop positions must be 0 and 1');
  return stops;
}
export function lchStops(stops) { return stops.map(s => ({...s, lch:parseHex(s.color)})); }
export function interpolateSegment(a,b,t) {
  const x=toLab(a.color), y=toLab(b.color);
  return fromLabVector([lerp(x.l,y.l,t),lerp(x.a,y.a,t),lerp(x.b,y.b,t)]);
}
export function sampleGradient(stops, perSegment=17) {
  const points=[];
  for(let i=0;i<stops.length-1;i++) for(let j=0;j<perSegment;j++) {
    if(i && j===0) continue;
    const t=j/(perSegment-1), a=stops[i], b=stops[i+1];
    points.push({position:lerp(a.position,b.position,t),color:toHex(interpolateSegment(a,b,t)),segment:i});
  }
  return points;
}
export function interpolateStops(stops,position) {
  if(position<=0) return stops[0].color;
  if(position>=1) return stops.at(-1).color;
  const i=stops.findIndex((s,j)=>j<stops.length-1 && position>=s.position && position<=stops[j+1].position);
  const a=stops[i],b=stops[i+1]; return toHex(interpolateSegment(a,b,(position-a.position)/(b.position-a.position)));
}
export const clamp01 = x => clamp(x,0,1);
