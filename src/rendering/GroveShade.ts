import * as T from 'three';
import {terrainRadii,type IslandDefinition} from '../world/WorldConfig.ts';

// The same footprints survive all mesh LODs. Two heights approximate the
// parallax between low scrub and umbrella pines without another shadow pass.
export function groveShade(island:IslandDefinition){
 const {rx,rz}=terrainRadii(island),size=island.id==='town'?768:512;
 const region=new T.Vector4(island.x,island.z,rx*2.25,rz*2.25);
 const pixels=new Uint8Array(size*size*2);
 const texture=new T.DataTexture(pixels,size,size,T.RGFormat);
 texture.generateMipmaps=true;
 texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
 texture.needsUpdate=true;
 function stamp(x:number,z:number,radius:number,tall:boolean){
  const scaleX=size/region.z,scaleZ=size/region.w;
  const u=(x-region.x)*scaleX+size/2-.5,v=(z-region.y)*scaleZ+size/2-.5;
  const a=Math.max(1.3,radius*scaleX),b=Math.max(1.3,radius*scaleZ);
  for(let j=Math.max(0,Math.ceil(v-b));j<=Math.min(size-1,v+b);j++){
   for(let i=Math.max(0,Math.ceil(u-a));i<=Math.min(size-1,u+a);i++){
    const t=Math.max(0,1-((i-u)/a)**2-((j-v)/b)**2);
    const k=2*(j*size+i)+Number(tall);
    pixels[k]=Math.max(pixels[k],Math.round(255*t*t*(3-2*t)));
   }
  }
 }
 return {region,texture,stamp};
}

export const shadeGround=/* glsl */`
 vec2 groveUV=(vIslandSurface.xz-groveArea.xy)/groveArea.zw+.5;
 vec2 canopy=texture2D(groveMap,groveUV).rg;
 float cover=max(canopy.r,canopy.g);
 float lowSun=smoothstep(.015,.38,groveSun.y);
 vec2 shift=groveSun.xz/(max(.36,groveSun.y)*groveArea.zw);
 float shadowLow=texture2D(groveMap,groveUV+shift*3.).r;
 float shadowHigh=texture2D(groveMap,groveUV+shift*10.).g;
 float fringe=smoothstep(.04,.43,cover)*(1.-smoothstep(.48,.98,cover));
 // Leaf litter at the transition from open grass to sheltered understory.
 reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(.89,.79,.62),fringe*.59);
 float castShade=max(shadowLow,shadowHigh)*lowSun*(1.-islandWetness*.65);
 reflectedLight.directDiffuse*=1.-.47*castShade-.14*cover;
 reflectedLight.directSpecular*=1.-.5*castShade;
 reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(.38,.48,.55),cover);
`;

// Estimate the sky blocked by raised ground. Opposite slopes cancel on a plane.
export function valleyShade(position:T.BufferAttribute|T.InterleavedBufferAttribute,n:number){
 const bytes=new Uint8Array(position.count),stride=n+1;
 const dx=Math.abs(position.getX(1)-position.getX(0)),dz=Math.abs(position.getZ(stride)-position.getZ(0));
 for(let i=0;i<bytes.length;i++){
  const x=i%stride,z=Math.floor(i/stride),h=position.getY(i);
  let obstruction=0;
  for(const step of [1,3,8]){
   const ax=Math.min(step,x,n-x),az=Math.min(step,z,n-z);
   const sx=ax?(position.getY(i-ax)+position.getY(i+ax)-2*h)/(ax*dx):0;
   const sz=az?(position.getY(i-az*stride)+position.getY(i+az*stride)-2*h)/(az*dz):0;
   obstruction+=Math.min(1,Math.max(0,sx)+Math.max(0,sz));
  }
  bytes[i]=Math.round(255-36*obstruction);
 }
 return new T.BufferAttribute(bytes,1,true);
}
