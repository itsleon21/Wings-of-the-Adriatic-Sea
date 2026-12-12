import * as T from 'three';
import type {IslandDefinition} from './WorldConfig.ts';

interface ShoreDomain {island:IslandDefinition;rx:number;rz:number}

/** Persistent whitewater on the shallow parts of the shore atlas, in world coordinates. */
export class BreakerFoam {
 readonly texture:T.DataTexture;
 private cells:{index:number;phase:number;strength:number}[]=[];
 private lastTime=-Infinity;
 constructor(domains:ShoreDomain[],bed:Uint8Array,bedSize:number){
  const size=96,width=size*domains.length;
  const data=new Uint8Array(width*size);
  this.texture=new T.DataTexture(data,width,size,T.RedFormat);
  this.texture.minFilter=this.texture.magFilter=T.LinearFilter;
  this.texture.needsUpdate=true;
  domains.forEach(({island,rx,rz},tile)=>{
   for(let row=0;row<size;row++)for(let col=0;col<size;col++){
    const u=(col+.5)/size,v=(row+.5)/size;
    const i=(Math.round(v*(bedSize-1))*domains.length+tile)*bedSize+Math.round(u*(bedSize-1));
    const depth=20-bed[i]*40/255;
    if(depth<.15||depth>8)continue;
    const x=island.x+(u-.5)*rx*2.4,z=island.z+(v-.5)*rz*2.4;
    const patch=Math.sin(x*.053+Math.sin(z*.083))*Math.cos(z*.077+x*.021);
    this.cells.push({index:row*width+tile*size+col,
     phase:depth*.91+1.2*Math.sin(x*.019+z*.027)+patch,
     strength:(.52+.36*patch)*Math.min(1,depth/.9,(8-depth)/3)});
   }
  });
 }
 update(time:number,wind:number){
  const dt=time-this.lastTime;
  if(dt>=0&&dt<.12)return;
  const data=this.texture.image.data as Uint8Array;
  const decay=dt<0?0:Math.exp(-dt/1.65);
  for(const cell of this.cells){
   const crest=T.MathUtils.smoothstep(Math.sin(cell.phase+time*.84),.79,.99);
   const injection=255*crest*cell.strength*(.52+.48*wind);
   data[cell.index]=Math.round(Math.max(data[cell.index]*decay,injection));
  }
  this.lastTime=time;
  this.texture.needsUpdate=true;
 }
}
