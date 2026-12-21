import {shoreDomains} from '../world/CoastalAtlas.ts';

// The widest support is the regional tint (squared radius 2.26).
// Include the whole depth and foam tiles (1.2) plus a rounding margin.
const margin=1.51;
type Node = number | {axis:'x'|'z';cut:number;left:Node;right:Node};
function partition(ids:number[]):Node{
 if(ids.length===1)return ids[0];
 for(let offset=0;offset<ids.length/2;offset++){
  for(const axis of ['x','z'] as const){
   const sorted=ids.slice().sort((i,j)=>shoreDomains[i].island[axis]-shoreDomains[j].island[axis]);
   const extent=axis==='x'?'rx':'rz';
   for(const n of [Math.floor(ids.length/2)-offset,Math.ceil(ids.length/2)+offset]){
    if(!n||n>=ids.length)continue;
    const a=sorted.slice(0,n),b=sorted.slice(n);
    const hi=Math.max(...a.map(i=>shoreDomains[i].island[axis]+margin*shoreDomains[i][extent]));
    const lo=Math.min(...b.map(i=>shoreDomains[i].island[axis]-margin*shoreDomains[i][extent]));
    if(hi<lo)return {axis,cut:(hi+lo)/2,left:partition(a),right:partition(b)};
   }
  }
 }
 throw Error('Water shelf bounds overlap. Rebuild the shelf lookup for this map.');
}
export const shelfTree=partition(shoreDomains.map((_,i)=>i));
function emit(node:Node):string{
 if(typeof node==='number')return String(node);
 return '(p.'+(node.axis==='x'?'x':'y')+'<'+node.cut.toFixed(6)+'?'+emit(node.left)+':'+emit(node.right)+')';
}
export const shelfGLSL='int shelfAt(vec2 p){return '+emit(shelfTree)+';}';
