import * as T from 'three';
import {random} from './WorldConfig.ts';

/** Periodic gradients of crossing short water waves. Mips average slope toward zero.
 * R retains the independent scalar noise used for seabed, foam and wind patches. */
export function seaSurfaceNoise() {
 const size=128, rng=random(98731), data=new Uint8Array(size*size*4);
 const slopeX=new Float32Array(size*size), slopeZ=new Float32Array(size*size);
 for(let band=0;band<30;band++){
  const theta=(rng()-.5)*2.45+(band%4===0?2.2:.82);
  const frequency=2.7+Math.pow(rng(),1.4)*16;
  const kx=Math.round(frequency*Math.cos(theta)),kz=Math.round(frequency*Math.sin(theta));
  const scale=(.16+(.11*rng()))/Math.sqrt(Math.hypot(kx,kz));
  const phase=rng()*6.283185, cycle=new Float32Array(size);
  for(let i=0;i<size;i++)cycle[i]=Math.cos(phase+i*Math.PI*2/size)*scale;
  for(let z=0;z<size;z++)for(let x=0;x<size;x++){
   const i=z*size+x,wave=cycle[(x*kx+z*kz)&(size-1)];
   slopeX[i]+=wave*kx/frequency;slopeZ[i]+=wave*kz/frequency;
  }
 }
 for(let i=0;i<slopeX.length;i++){
  data[i*4]=Math.floor(rng()*256);
  data[i*4+1]=Math.round(127.5+127.5*T.MathUtils.clamp(slopeX[i],-1,1));
  data[i*4+2]=Math.round(127.5+127.5*T.MathUtils.clamp(slopeZ[i],-1,1));
  data[i*4+3]=255;
 }
 const texture=new T.DataTexture(data,size,size,T.RGBAFormat);
 texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.generateMipmaps=true;
 texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
 return texture;
}
