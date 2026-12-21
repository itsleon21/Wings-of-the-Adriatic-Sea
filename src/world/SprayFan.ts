import * as T from 'three';

/** Successive sections of water ejected by a chine. Sections keep their launch
 * velocities when the hull turns, so the fan separates naturally on liftoff. */
export class SprayFan {
 readonly mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 private sections:{x:number;portY:number;starboardY:number;z:number;vx:number;vz:number;sideX:number;sideZ:number;portLift:number;starLift:number;age:number;phase:number;left:number;right:number}[]=[];
 private elapsed=0;
 private phase=0;
 private active=false;
 private positions=new Float32Array(48*6*3);
 private coords=new Float32Array(48*6*3);
 constructor(){
  const geometry=new T.BufferGeometry(),indices:number[]=[];
  geometry.setAttribute('position',new T.BufferAttribute(this.positions,3).setUsage(T.DynamicDrawUsage));
  for(let row=0;row<47;row++)for(let side=0;side<2;side++)for(let col=0;col<2;col++){
   const a=row*6+side*3+col;
   indices.push(a,a+6,a+1,a+1,a+6,a+7);
  }
  geometry.setAttribute('sprayCoord',new T.BufferAttribute(this.coords,3).setUsage(T.DynamicDrawUsage));
  geometry.setIndex(indices);
  // Keep the vertex layout identical for warmup and the first wet run.
  geometry.setAttribute('normal',new T.BufferAttribute(new Float32Array(this.positions.length),3).setUsage(T.DynamicDrawUsage));
  this.mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color:0xadd0ce,roughness:.43,metalness:0,
   transparent:true,opacity:.43,side:T.DoubleSide,depthWrite:false}));
  this.mesh.material.onBeforeCompile=shader=>{
   shader.vertexShader='attribute vec3 sprayCoord;varying vec3 sprayUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n sprayUV=sprayCoord;');
   shader.fragmentShader=`varying vec3 sprayUV;
   float sprayHash(vec2 p){
    vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
   }
   float sprayNoise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(sprayHash(i),sprayHash(i+vec2(1,0)),f.x),
               mix(sprayHash(i+vec2(0,1)),sprayHash(i+vec2(1)),f.x),f.y);
   }
   `+shader.fragmentShader.replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
    float across=sprayUV.x,age=sprayUV.y,phase=sprayUV.z;
    vec2 uv=vec2(phase*.86+age*1.3,across*4.);
    float foam=.68*sprayNoise(uv)+.32*sprayNoise(uv*3.7);
    float breakup=smoothstep(.14,.62,foam-.32*age-.19*across);
    float edge=smoothstep(0.,.13,across)*(1.-smoothstep(.52,1.,across));
    diffuseColor.a*=smoothstep(0.,.045,age)*edge*(1.-smoothstep(.10,.52,age))*breakup;
    if(diffuseColor.a<.015)discard;`);
  };
  this.mesh.name='Aerated water thrown from the chines';
  this.mesh.material.forceSinglePass=true;
  this.mesh.frustumCulled=false;
 }
 reset(){this.sections.length=0;this.active=false;this.elapsed=0;this.phase=0;this.mesh.visible=false;}
 update(dt:number,x:number,z:number,heading:number,speed:number,onWater:boolean,span:number,fore:number,
  impact:number,left:number,right:number,heightAt:(x:number,z:number)=>number,portStrike=0,starStrike=0){
  const flowing=onWater&&speed>5;
  if(flowing&&!this.active)this.sections.length=0;
  this.active=flowing;
  for(const s of this.sections)s.age+=dt;
  while(this.sections.length&&this.sections[this.sections.length-1].age>.60)this.sections.pop();
  this.elapsed+=dt;
  if(flowing)this.phase+=speed*dt;
  if(flowing&&this.elapsed>=.027){
   this.elapsed%=.027;
   const sx=Math.cos(heading),sz=-Math.sin(heading),fx=sz,fz=-sx;
   const px=x+fx*fore,pz=z+fz*fore;
   const launch=(strike:number)=>Math.min(5.25,.063*speed+impact*2.65+1.28*strike);
   this.sections.unshift({x:px,z:pz,
    portY:heightAt(px-sx*span,pz-sz*span),starboardY:heightAt(px+sx*span,pz+sz*span),vx:fx*speed*.51,vz:fz*speed*.51,sideX:sx,sideZ:sz,
    portLift:launch(portStrike),starLift:launch(starStrike),age:0,phase:this.phase,left,right});
  }
  const g=this.mesh.geometry;
  this.mesh.visible=this.sections.length>1;
  if(!this.mesh.visible)return;
  for(let i=0;i<this.sections.length;i++){
   const s=this.sections[i],age=s.age;
   for(let side=0;side<2;side++)for(let j=0;j<3;j++){
    const u=j*.5,sign=side?1:-1;
    const wet=side?s.right:s.left;
    const lift=side?s.starLift:s.portLift;
    const ragged=.15*Math.sin(s.phase*.83+sign)+.11*Math.sin(s.phase*2.33+side);
    const spread=wet*lift*(1+ragged)*age;
    const offset=sign*(span+spread*(.73+2.22*u));
    const k=(i*6+side*3+j)*3;
    this.coords[k]=u;this.coords[k+1]=age;this.coords[k+2]=s.phase+sign*1.37;
    this.positions[k]=s.x+s.vx*age+s.sideX*offset;
    this.positions[k+2]=s.z+s.vz*age+s.sideZ*offset;
    const load=wet;
    this.positions[k+1]=(side?s.starboardY:s.portY)+.04+(lift*(.34+u*(1.16+ragged))*load-4.905*age)*age;

   }
  }
  g.setDrawRange(0,(this.sections.length-1)*24);
  g.attributes.position.needsUpdate=true;
  g.attributes.sprayCoord.needsUpdate=true;
  // computeVertexNormals visits all indices, including retired sections
  // outside drawRange. Collapse the unused rows to avoid stray highlights.
  const end=this.sections.length*18;
  this.positions.fill(0,end);
  if(end<this.positions.length)this.positions.copyWithin(end,end-18,end);
  g.computeVertexNormals();
 }
}
