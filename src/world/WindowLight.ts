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
    // Recover the pane basis from the merged facade, including side windows.
    vec2 dx=dFdx(pane),dy=dFdy(pane);
    vec3 vx=-dFdx(vViewPosition),vy=-dFdy(vViewPosition);
    float hand=sign(dx.x*dy.y-dx.y*dy.x);
    vec3 axisU=(vx*dy.y-vy*dx.y)*hand,axisV=(vy*dx.x-vx*dy.x)*hand;
    vec3 eye=normalize(vViewPosition);
    vec2 slope=vec2(dot(eye,axisU),dot(eye,axisV))/max(vec2(.0000001),vec2(length(axisU),length(axisV)));
    vec2 offset=clamp(slope/max(.35,abs(dot(eye,normal))),vec2(-1.5),vec2(1.5))*vec2(.21,.12);
    vec2 back=pane-offset;
    float inside=smoothstep(-.04,.09,min(min(back.x,1.-back.x),min(back.y,1.-back.y)));
    vec2 lamp=(back-vec2(.25+.48*phase,.33))*vec2(1.75,1.12);
    float curtain=.24+.50*exp(-dot(lamp,lamp)*3.7);
    float pleats=(pane.x-offset.x*.28)*5.4+phase;
    curtain+=.048*cos(6.283*pleats)*(1.-smoothstep(.16,.52,fwidth(pleats)));
    float rebate=smoothstep(.015,.095,min(pane.x,1.-pane.x));
    // Recessed glazing, divided lights and a darker lintel. Keep the sky
    // reflection in the standard PBR specular lobe as the camera moves.
    float jamb=min(min(pane.x,1.-pane.x),min(pane.y,1.-pane.y));
    float recess=smoothstep(.0,.14,jamb)*(1.-.42*smoothstep(.64,.96,pane.y));
    vec2 sash=vec2(pane.x*3.,pane.y*4.);
    vec2 coverage=1.-smoothstep(vec2(.02),vec2(.06)+fwidth(sash),abs(fract(sash+.5)-.5));
    float bar=max(coverage.x,coverage.y)*(1.-smoothstep(.25,.77,max(fwidth(sash.x),fwidth(sash.y))));
    diffuseColor.rgb*=mix(.47,1.26,recess*(.42+.58*inside))*(.72+.46*phase);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.067,.054,.038),bar*.84);
    totalEmissiveRadiance*=1.-.81*bar;
    totalEmissiveRadiance*=vRoomTint*mix(.12,curtain,inside)*mix(.52,1.,rebate);`);
  }
 };
 material.customProgramCacheKey=()=>guestRoom?'hotel-curtain-glass':'church-room-glass';
 return material;
}
