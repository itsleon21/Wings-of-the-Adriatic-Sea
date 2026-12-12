import * as T from 'three';
import {random} from '../world/WorldConfig.ts';

/** A tiling optical-depth map of high ice filaments. Generated once, sampled at
 * the ray's intersection with the high cloud layer, also visible in the sky probe. */
export function cirrusVeil() {
 const size=256, data=new Uint8Array(size*size), grid=64;
 const rng=random(48931), lattice=Float32Array.from({length:grid*grid},rng);
 const at=(x:number,y:number)=>lattice[(y%grid+grid)%grid*grid+(x%grid+grid)%grid];
 function noise(u:number,v:number,fx:number,fy:number) {
  const x=u*fx,y=v*fy,i=Math.floor(x),j=Math.floor(y),dx=x-i,dy=y-j;
  const edgeX=dx*dx*(3-2*dx),edgeY=dy*dy*(3-2*dy);
  const x0=(i%fx+fx)%fx,x1=(x0+1)%fx,y0=(j%fy+fy)%fy,y1=(y0+1)%fy;
  const a=at(x0,y0)+(at(x1,y0)-at(x0,y0))*edgeX;
  const b=at(x0,y1)+(at(x1,y1)-at(x0,y1))*edgeX;
  return a+(b-a)*edgeY;
 }
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const u=(i+.5)/size,v=(j+.5)/size;
  const drift=.15*(noise(u+.28,v,3,4)-.5)+.026*Math.sin(2*Math.PI*u);
  const wisps=.56*noise(u,v+drift,7,23)+.30*noise(u+.41,v+drift,13,48)+.14*noise(u,v+drift+.29,21,64);
  const envelope=T.MathUtils.smoothstep(noise(u+.51,v+.23,4,5),.39,.80);
  data[j*size+i]=Math.round(255*envelope*T.MathUtils.smoothstep(wisps,.34,.80));
 }
 const texture=new T.DataTexture(data,size,size,T.RedFormat);
 texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.generateMipmaps=true;
 texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
 return texture;
}
