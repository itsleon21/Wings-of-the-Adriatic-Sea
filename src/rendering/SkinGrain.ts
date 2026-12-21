import * as T from 'three';
import type {QualityId} from './QualityConfig.ts';

// One linear R8 height/roughness field for the fleet. Streaks are authored
// in physical units and wrap at the edges. No per-aircraft texture copies.
export function skinGrain(size:number){
 const pixels=new Uint8Array(size*size);
 let seed=1931;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<pixels.length;i++)pixels[i]=112+(rand()*32|0);
 for(let line=0;line<5300;line++){
  const x=rand()*size,y=rand()*size,run=Math.ceil(size*(.0009+rand()**4*.019));
  const skew=(rand()-.5)*.28;
  const dark=rand()<.71?-1:1;
  for(let j=0;j<run;j++){
   const ix=(x+j)&(size-1),iy=(y+j*skew)&(size-1);
   const w=1-Math.abs(j*2/run-1);
   pixels[iy*size+ix]=128+dark*w*88;
   pixels[((iy+1)&(size-1))*size+ix]=128-dark*w*23;
  }
 }
 const map=new T.DataTexture(pixels,size,size,T.RedFormat);
 map.name='Enamel / burnished grain';map.wrapS=map.wrapT=T.RepeatWrapping;
 map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
 map.needsUpdate=true;return map;
}
export const skinField={value:skinGrain(1024)};
export function setSkinQuality(id:QualityId){
 const size=id==='cinema'||id==='ultra'?4096:id==='performance'?1024:2048;
 if(skinField.value.image.width===size)return;
 skinField.value.dispose();skinField.value=skinGrain(size);
}
