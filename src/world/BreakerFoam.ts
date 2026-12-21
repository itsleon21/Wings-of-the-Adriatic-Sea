import * as T from 'three';
import type {IslandDefinition} from './WorldConfig.ts';

interface ShoreDomain {island:IslandDefinition;rx:number;rz:number}
interface Cell {index:number;phase:number;strength:number;group:number;source:number;rate:number}

/** Persistent swash. Move spent foam downhill without crossing a dry cell or atlas edge. */
export class BreakerFoam {
 readonly texture:T.DataTexture;
 private cells:Cell[]=[];
 private residual:Float32Array;
 private next:Float32Array;
 private lastTime=-Infinity;
 constructor(domains:ShoreDomain[],bed:Uint8Array,bedSize:number){
  const size=96,width=size*domains.length;
  const data=new Uint8Array(width*size);
  this.residual=new Float32Array(data.length);
  this.next=new Float32Array(data.length);
  this.texture=new T.DataTexture(data,width,size,T.RedFormat);
  this.texture.minFilter=this.texture.magFilter=T.LinearFilter;
  this.texture.needsUpdate=true;
  domains.forEach(({island,rx,rz},tile)=>{
   const depthAt=(col:number,row:number)=>{
    const u=(col+.5)/size,v=(row+.5)/size;
    const i=(Math.round(v*(bedSize-1))*domains.length+tile)*bedSize+Math.round(u*(bedSize-1));
    return 20-bed[i]*40/255;
   };
   for(let row=0;row<size;row++)for(let col=0;col<size;col++){
    const depth=depthAt(col,row);
    if(depth<.15||depth>8)continue;
    const index=row*width+tile*size+col;
    const x=island.x+((col+.5)/size-.5)*rx*2.4,z=island.z+((row+.5)/size-.5)*rz*2.4;
    const patch=Math.sin(x*.053+Math.sin(z*.083))*Math.cos(z*.077+x*.021);
    let source=index,grade=0,rate=0;
    for(const [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0]]){
     if(col+dx<0||col+dx>=size||row+dz<0||row+dz>=size)continue;
     const upstream=depthAt(col+dx,row+dz);
     const metres=(dx?rx:rz)*2.4/size;
     const slope=(depth-upstream)/metres;
     if(upstream>=.15&&slope>grade){
      grade=slope;source=index+dx+dz*width;
      rate=Math.min(2.1,Math.sqrt(9.81*slope)*.9)/metres;
     }
    }
    this.cells.push({index,source,rate,group:x*.014-z*.019+patch,
     phase:depth*.91+1.2*Math.sin(x*.019+z*.027)+patch,
     strength:(.52+.36*patch)*Math.min(1,depth/.9,(8-depth)/3)});
   }
  });
 }
 update(time:number,wind:number){
  const dt=time-this.lastTime;
  if(dt>=0&&dt<.12)return;
  const data=this.texture.image.data as Uint8Array;
  const decay=dt<0?0:Math.exp(-dt/2.15);
  for(const c of this.cells){
   const packet=Math.sin(c.group-.31*time);
   const phase=c.phase+time*.84+.71*packet+.29*Math.sin(c.group*1.7+time*.49);
   const crest=T.MathUtils.smoothstep(Math.sin(phase),.68,.99);
   const injection=255*crest*c.strength*(.52+.48*wind)*(.82+.18*packet);
   const retreat=.5-.5*Math.cos(phase);
   const transfer=Math.min(1,c.rate*Math.min(.4,dt)*(.32+.95*retreat));
   const remaining=this.residual[c.index];
   const drift=remaining+Math.max(0,transfer)*(this.residual[c.source]-remaining);
   this.next[c.index]=Math.max(drift*decay,injection);
   data[c.index]=Math.round(this.next[c.index]);
  }
  const prev=this.residual;this.residual=this.next;this.next=prev;
  this.lastTime=time;
  this.texture.needsUpdate=true;
 }
}
