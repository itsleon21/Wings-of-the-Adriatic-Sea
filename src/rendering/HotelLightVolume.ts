import * as T from 'three';

export interface HotelLamp {
 centre:T.Vector3;
 colour:T.Color;
 reach:number;
 power:number;
 outward?:T.Vector3;
}

// Authored villa coordinates, before the island's rotation and uniform scale.
// The entrance, guest rooms and garden lights all share one filtered irradiance field.
const first=new T.Vector3(-112,0,-200),step=4,width=57,height=34,depth=103;

export class HotelLightVolume {
 readonly dusk={value:0};
 private texture:T.Data3DTexture;
 private toGrid:T.Matrix4;

 constructor(lights:HotelLamp[],hotelWorld:T.Matrix4){
  const pixels=new Uint8Array(width*height*depth*4);
  for(const light of lights){
   const offset=light.centre.clone().sub(first).divideScalar(step),r=light.reach/step;
   for(let z=Math.max(0,Math.ceil(offset.z-r));z<=Math.min(depth-1,Math.floor(offset.z+r));z++)
    for(let y=Math.max(0,Math.ceil(offset.y-r));y<=Math.min(height-1,Math.floor(offset.y+r));y++)
     for(let x=Math.max(0,Math.ceil(offset.x-r));x<=Math.min(width-1,Math.floor(offset.x+r));x++){
      const dx=(x-offset.x)*step,dy=(y-offset.y)*step,dz=(z-offset.z)*step;
      const dist2=dx*dx+dy*dy+dz*dz,fade=1-dist2/(light.reach*light.reach);
      if(fade<=0)continue;
      const n=light.outward,front=n?T.MathUtils.smoothstep(dx*n.x+dy*n.y+dz*n.z,-4,1):1;
      const gain=255*light.power*fade*fade*front/(1+.023*dist2),i=4*((z*height+y)*width+x);
      const c=light.colour;
      pixels[i]=Math.min(255,Math.round(pixels[i]+gain*c.r));
      pixels[i+1]=Math.min(255,Math.round(pixels[i+1]+gain*c.g));
      pixels[i+2]=Math.min(255,Math.round(pixels[i+2]+gain*c.b));
     }
  }
  this.texture=new T.Data3DTexture(pixels,width,height,depth);
  this.texture.minFilter=this.texture.magFilter=T.LinearFilter;this.texture.needsUpdate=true;
  const scale=new T.Vector3(1/(step*width),1/(step*height),1/(step*depth));
  this.toGrid=new T.Matrix4().makeScale(scale.x,scale.y,scale.z)
   .multiply(new T.Matrix4().makeTranslation(step*.5-first.x,step*.5-first.y,step*.5-first.z))
   .multiply(hotelWorld.clone().invert());
 }

 illuminate(material:T.MeshStandardMaterial){
  const before=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
   before.call(material,shader,renderer);
   Object.assign(shader.uniforms,{hotelLampField:{value:this.texture},hotelToLightField:{value:this.toGrid},hotelDusk:this.dusk});
   shader.vertexShader='uniform mat4 hotelToLightField; varying vec3 vHotelLightCoord;\n'+shader.vertexShader.replace(
    '#include <project_vertex>','#include <project_vertex>\nvHotelLightCoord=(hotelToLightField*modelMatrix*vec4(transformed,1.)).xyz;');
   shader.fragmentShader='uniform highp sampler3D hotelLampField; uniform float hotelDusk; varying vec3 vHotelLightCoord;\n'+shader.fragmentShader.replace(
    '#include <aomap_fragment>','#include <aomap_fragment>\nif(hotelDusk>.001)reflectedLight.indirectDiffuse+=diffuseColor.rgb*texture(hotelLampField,vHotelLightCoord).rgb*hotelDusk;');
  };
  material.customProgramCacheKey=()=>key+'|hotel-window-spill';
 }

 dispose(){this.texture.dispose();}
}
