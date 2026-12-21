import * as T from 'three';
import {hotelIsland,hotelScale} from '../world/WorldConfig.ts';

// Hotel-local metres after the garden taper. Store low planting, tree crowns,
// masonry contact and the roof footprint independently of mesh batching.
export function terraceShade(){
 const width=256,height=448,data=new Uint8Array(width*height*4);
 const texture=new T.DataTexture(data,width,height);
 texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
 texture.needsUpdate=true;
 const area=new T.Vector4(hotelIsland.x,hotelIsland.z,width*hotelScale,height*hotelScale);
 function stamp(x:number,z:number,w:number,h:number,channel:number,falloff:number){
  const u=x+width/2-.5,v=z+height/2-.5;
  for(let j=Math.max(0,Math.ceil(v-h-falloff));j<=Math.min(height-1,v+h+falloff);j++){
   for(let i=Math.max(0,Math.ceil(u-w-falloff));i<=Math.min(width-1,u+w+falloff);i++){
    const dist=Math.hypot(Math.max(0,Math.abs(i-u)-w),Math.max(0,Math.abs(j-v)-h));
    const t=Math.max(0,1-dist/falloff),k=4*(j*width+i)+channel;
    data[k]=Math.max(data[k],Math.round(255*t*t*(3-2*t)));
   }
  }
 }
 function building(box:T.Box3){
  const c=box.getCenter(new T.Vector3()),s=box.getSize(new T.Vector3());
  stamp(c.x,c.z,s.x/2,s.z/2,2,9);
  stamp(c.x,c.z,s.x/2,s.z/2,3,2);
 }
 return {area,texture,building,plant(x:number,z:number,r:number,tall:boolean){
  stamp(x,z,0,0,tall?1:0,r);
 }};
}

export const terraceLight=/* glsl */`
 vec2 courtyard=vec2(terraceArea.y-vIslandSurface.z,vIslandSurface.x-terraceArea.x)/terraceArea.zw+.5;
 float terraceY=vIslandSurface.y-terraceLevel;
 vec4 bed=texture2D(terraceMap,courtyard);
 float paving=smoothstep(.62,.94,surfaceNormal.y)*(1.-smoothstep(.45,1.2,abs(terraceY)));
 float rootShade=max(bed.r,.83*bed.g);
 float enclosure=max(rootShade,bed.b)*exp(-abs(terraceY)*.52);
 reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(.39,.49,.57),enclosure);
 vec2 towardLight=vec2(-terraceSun.z,terraceSun.x)/(max(.35,terraceSun.y)*terraceArea.zw);
 vec4 shadeNear=texture2D(terraceMap,courtyard+towardLight*4.);
 vec4 shadeFar=texture2D(terraceMap,courtyard+towardLight*10.);
 float projected=max(max(.65*shadeNear.r,shadeFar.g),max(shadeNear.a,shadeFar.a));
 float penumbra=projected*paving*smoothstep(.04,.34,terraceSun.y)*(1.-.75*islandWetness);
 reflectedLight.directDiffuse*=1.-.47*penumbra-.16*enclosure;
 reflectedLight.directSpecular*=1.-.57*penumbra;
`;
