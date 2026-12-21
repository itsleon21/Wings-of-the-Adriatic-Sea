import * as T from 'three';import {islands,terrainRadii} from '../world/WorldConfig.ts';
/** A compact static light bake for warm street bounce; real nearby lamps add moving specular light. */
type Source={x:number;y:number;z:number};
export function createSettlementLightMap(lamps:readonly Source[],windows:readonly Source[]=[]){
 const towns=islands.filter(d=>d.id==='harbor'||d.id==='town'),size=256,width=size*towns.length,data=new Uint8Array(width*size*4),areas=towns.map(d=>{const {rx,rz}=terrainRadii(d);return new T.Vector4(d.x,d.z,rx*2.25,rz*2.25);});
 for(const tile of towns.keys())for(const pane of [false,true])for(const p of pane?windows:lamps){
  const range=pane?21:50,sigma=pane?6:17;
  const area=areas[tile],cx=(p.x-area.x)/area.z*size+size/2,cz=(p.z-area.y)/area.w*size+size/2,rx=range/area.z*size,rz=range/area.w*size;
  if(cx< -rx||cx>size+rx||cz< -rz||cz>size+rz)continue;
  for(let z=Math.max(0,Math.floor(cz-rz));z<=Math.min(size-1,Math.ceil(cz+rz));z++)for(let x=Math.max(0,Math.floor(cx-rx));x<=Math.min(size-1,Math.ceil(cx+rx));x++){
   const dx=(x+.5-cx)*area.z/size,dz=(z+.5-cz)*area.w/size,value=Math.round(Math.exp(-(dx*dx+dz*dz)/(2*sigma*sigma))*255),k=(z*width+tile*size+x)*4;
   if(pane){
    if(value>data[k+2]){data[k+2]=value;data[k+3]=Math.round(T.MathUtils.clamp(p.y/300,0,1)*255);}
   }else if(value>data[k]){data[k]=value;data[k+1]=Math.round(T.MathUtils.clamp((p.y-4.8)/300,0,1)*255);}
  }
 }
 const texture=new T.DataTexture(data,width,size);texture.minFilter=texture.magFilter=T.LinearFilter;texture.needsUpdate=true;texture.name='Two harbour districts / baked warm street bounce';return{texture,areas};
}
