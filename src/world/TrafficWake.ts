import {displacementGLSL} from './SeaSpectrum.ts';
import * as T from 'three';
import {Ocean,shoreGLSL} from './Ocean.ts';
import {oceanWaveGLSL} from './OceanWaves.ts';

interface Crest {x:number;z:number;yaw:number;time:number;speed:number;strength:number;segment:number}
interface Track {x:number;z:number;segment:number;wet:boolean;samples:Crest[]}

// One mesh for nearby traffic. Pairs of historical bow-wave crests spread away from
// the sailing line while the narrower churn starts aft and follows turns already made.
export class TrafficWake{
 readonly mesh:T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
 private tracks=new WeakMap<T.Object3D,Track>();
 private previous=-Infinity;
 private positions=new Float32Array(8192*4*3);
 private foam=new Float32Array(8192*4*2);
 constructor(ocean:Ocean){
  const geo=new T.BufferGeometry(),indices=[];
  for(let i=0;i<this.foam.length/8;i++){const n=4*i;indices.push(n,n+1,n+2,n+1,n+3,n+2);}
  geo.setIndex(indices);geo.setDrawRange(0,0);
  geo.setAttribute('position',new T.BufferAttribute(this.positions,3).setUsage(T.DynamicDrawUsage));
  geo.setAttribute('band',new T.BufferAttribute(this.foam,2).setUsage(T.DynamicDrawUsage));
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:ocean.wakeUniforms,
   vertexShader:`#include <common>
#include <logdepthbuf_pars_vertex>
uniform float time;uniform vec4 storm;attribute vec2 band;varying vec2 vBand;varying vec2 vWorld;
${shoreGLSL}
${oceanWaveGLSL}
${displacementGLSL}
void main(){vec3 p=position;vWorld=p.xz;vBand=band;
float fade=smoothstep(1.,7.,-seaBed(p.xz))*(1.-smoothstep(1000.,2800.,distance(cameraPosition.xz,p.xz)));
p.y+=displacedWater(p.xz,time,storm.x).x*fade;
vec4 mvPosition=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mvPosition;
#include <logdepthbuf_vertex>
}`,fragmentShader:`#include <logdepthbuf_pars_fragment>
uniform float dayGain;varying vec2 vBand;varying vec2 vWorld;
void main(){float rough=.72+.28*sin(vWorld.x*1.6+sin(vWorld.y*2.1))*cos(vWorld.y*2.5);
float opacity=vBand.y*(1.-smoothstep(.15,1.,abs(vBand.x)))*rough;
if(opacity<.008)discard;gl_FragColor=vec4(vec3(.68,.83,.81)*clamp(dayGain,.08,1.1),opacity);
#include <logdepthbuf_fragment>
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});
  this.mesh=new T.Mesh(geo,mat);this.mesh.frustumCulled=false;this.mesh.name='Traffic bow waves and trailing wash';
  ocean.excludeFromReflection(this.mesh);
 }
 update(time:number,viewer:T.Vector3,groups:readonly (readonly T.Object3D[])[]){
  const dt=time-this.previous;
  if(dt>=0&&dt<.12)return;
  if(dt<=0||dt>1)this.tracks=new WeakMap();
  this.previous=time;
  let vertices=0;
  for(const group of groups)for(const obj of group){
   const hull=obj.userData.hullContact;if(!hull)continue;
   const {x,z}=obj.position;
   if(Math.hypot(viewer.x-x,viewer.z-z)>1050){this.tracks.delete(obj);continue;}
   let track=this.tracks.get(obj);
   if(!track){this.tracks.set(obj,{x,z,segment:0,wet:false,samples:[]});continue;}
   const speed=Math.hypot(x-track.x,z-track.z)/dt,contact=obj.userData.wetContact??1;
   const wet=speed>.32&&speed<42&&contact>.02;
   const length=hull.length*obj.scale.x,beam=hull.beam*obj.scale.x,draft=hull.draft*obj.scale.x;
   if(wet){
    if(!track.wet)track.segment++;
    const strength=Math.min(.88,.12+speed/Math.sqrt(9.81*length)*.9)*contact;
    track.samples.push({x,z,yaw:obj.rotation.y,time,speed,strength,segment:track.segment});
   }
   track.x=x;track.z=z;track.wet=wet;
   const life=Math.min(11,5+draft*2.5),samples=track.samples;
   while(samples.length&&time-samples[0].time>life)samples.shift();
   for(const side of [-1,0,1]){
    for(let i=1;i<samples.length;i++){
     if(samples[i-1].segment!==samples[i].segment||vertices+4>this.positions.length/3)continue;
     for(let j=i-1;j<=i;j++){
      const p=samples[j],age=time-p.time,c=Math.cos(p.yaw),s=Math.sin(p.yaw);
      const distance=age*p.speed,along=side?-.43*length:.43*length;
      const width=side?(.10*beam+.08*distance):(.20*beam+.046*distance);
      const spread=side*(beam*(.06+.45*Math.min(1,distance/(length*.8)))+.19*distance);
      for(const edge of [-1,1]){
       const offset=spread+edge*width,k=vertices++;
       this.positions[k*3]=p.x+c*offset+s*along;this.positions[k*3+1]=.085;
       this.positions[k*3+2]=p.z-s*offset+c*along;
       this.foam[k*2]=edge;this.foam[k*2+1]=p.strength*(1-age/life)**1.5*(side?1:.62);
      }
     }
    }
   }
  }
  const geo=this.mesh.geometry;
  geo.setDrawRange(0,vertices/4*6);
  for(const key of ['position','band']){
   const a=geo.getAttribute(key) as T.BufferAttribute;
   a.clearUpdateRanges();if(vertices){a.addUpdateRange(0,vertices*a.itemSize);a.needsUpdate=true;}
  }
 }
}
