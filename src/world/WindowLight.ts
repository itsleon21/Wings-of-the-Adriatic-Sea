import * as T from 'three';

// Oil lamps, tungsten lamps and softly curtained rooms, from amber to ivory.
const glassTints=[0xffa963,0xffbb79,0xffce99,0xffdeb5,0xffeaca,0xfff1de];
export function roomLight(seed:number){
 const bits=Math.imul(Math.round(seed)^0x53a9,1597334677)>>>0;
 return new T.Color(glassTints[bits%glassTints.length]).multiplyScalar(.69+.29*(bits>>>16)/65535);
}
export function tintGlass(geometry:T.BufferGeometry,seed:number,guestRoom=false){
 const tint=roomLight(seed),positions=geometry.attributes.position,count=positions.count,colors=new Float32Array(count*3);
 if(guestRoom){
  const bits=Math.imul(Math.round(seed)^0x3971,668265263)>>>0,phase=(bits>>>12)/1048576;
  tint.multiplyScalar(bits%7===0?.055:.47+.53*phase);
  geometry.computeBoundingBox();const bounds=geometry.boundingBox!,extent=bounds.getSize(new T.Vector3());
  const alongX=extent.x>extent.z,coords=new Float32Array(count*3);
  for(let i=0;i<count;i++)coords.set([alongX?(positions.getX(i)-bounds.min.x)/extent.x:(positions.getZ(i)-bounds.min.z)/extent.z,
   (positions.getY(i)-bounds.min.y)/Math.max(.01,extent.y),phase],i*3);
  geometry.setAttribute('roomPane',new T.BufferAttribute(coords,3));
 }
 for(let i=0;i<count;i++)tint.toArray(colors,i*3);
 geometry.setAttribute('roomTint',new T.BufferAttribute(colors,3));
 return tint;
}
export function roomGlass(material:T.MeshStandardMaterial,guestRoom=false){
 material.emissive.setHex(0xffffff);material.emissiveIntensity=0;
 material.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec3 roomTint; varying vec3 vRoomTint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRoomTint=roomTint;');
  shader.fragmentShader='varying vec3 vRoomTint;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vRoomTint;');
  if(guestRoom){
   shader.vertexShader='attribute vec3 roomPane;varying vec3 vRoomPane;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRoomPane=roomPane;');
   shader.fragmentShader='varying vec3 vRoomPane;\n'+shader.fragmentShader.replace('totalEmissiveRadiance*=vRoomTint;',`
    vec2 pane=vRoomPane.xy;float phase=vRoomPane.z;
    vec2 lamp=(pane-vec2(.25+.48*phase,.33))*vec2(1.75,1.12);
    float curtain=.24+.50*exp(-dot(lamp,lamp)*3.7);
    float pleats=pane.x*5.4+phase;
    curtain+=.048*cos(6.283*pleats)*(1.-smoothstep(.16,.52,fwidth(pleats)));
    float rebate=smoothstep(.015,.095,min(pane.x,1.-pane.x));
    totalEmissiveRadiance*=vRoomTint*curtain*mix(.52,1.,rebate);`);
  }
 };
 material.customProgramCacheKey=()=>guestRoom?'hotel-curtain-glass':'church-room-glass';
 return material;
}
