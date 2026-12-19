import * as T from 'three';
import {terrainHeight,type IslandDefinition} from './WorldConfig.ts';

const size=96;
const dawnSlope=.35;
const dawnX=1/Math.hypot(1,dawnSlope);
const dawnZ=dawnSlope*dawnX;
/** The eastern headlands mask the rising sun over the harbour water. Bake the
 * maximum rise/run toward dawn once, avoiding an extra shadow render per frame. */
export function pineDawnHorizon(d:IslandDefinition,cached?:Uint8Array){
 const width=d.rz*2.32,depth=d.rx*2.32;
 const data=cached??new Uint8Array(size*size);
 if(!cached)for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const x=d.x+((i+.5)/size-.5)*width,z=d.z+((j+.5)/size-.5)*depth;
  if(terrainHeight(d,x,z)>5)continue;
  let slope=0;
  for(let dist=8;dist<=820 && x+dawnX*dist<d.x+d.rz*1.12;dist+=8){
   slope=Math.max(slope,(terrainHeight(d,x+dawnX*dist,z+dawnZ*dist)-.35)/dist);
  }
  data[j*size+i]=Math.round(T.MathUtils.clamp(slope*2,0,1)*255);
 }
 const texture=new T.DataTexture(data,size,size,T.RedFormat);
 texture.magFilter=texture.minFilter=T.LinearFilter;
 texture.needsUpdate=true;
 return {texture,domain:new T.Vector4(d.x,d.z,width,depth)};
}


export const pineDawnGLSL=`
 uniform vec4 pineDomain;uniform sampler2D pineHorizon;
 vec2 pineDawnUV(vec2 p){return (p-pineDomain.xy)/pineDomain.zw+.5;}
 float pineDawnShade(vec2 uv,vec3 sun,float height){
  if(sun.x<=.7||sun.y<=0.||sun.y>=.44||any(lessThanEqual(uv,vec2(0.)))||any(greaterThanEqual(uv,vec2(1.))))return 0.;
  float horizon=max(0.,texture2D(pineHorizon,uv).r*.5-height*.004);
  float slope=sun.y/max(.001,length(sun.xz));
  float dawnAlignment=1.-smoothstep(.04,.13,abs(sun.z/sun.x-.35));
  return smoothstep(.005,.04,horizon)*(1.-smoothstep(horizon-.023,horizon+.023,slope))*dawnAlignment;
 }`;
