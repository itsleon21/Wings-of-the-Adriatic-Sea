import * as T from 'three';

/** Successive sections of water ejected by a chine. Sections keep their launch
 * velocities when the hull turns, so the fan separates naturally on liftoff. */
export class SprayFan {
 readonly mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 private sections:{x:number;y:number;z:number;vx:number;vz:number;sideX:number;sideZ:number;lift:number;age:number;phase:number;left:number;right:number}[]=[];
 private elapsed=0;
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
  this.mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color:0xadd0ce,roughness:.25,metalness:0,
   transparent:true,opacity:.48,side:T.DoubleSide,depthWrite:false}));
  this.mesh.material.onBeforeCompile=shader=>{
   shader.vertexShader='attribute vec3 sprayCoord;varying vec3 sprayUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n sprayUV=sprayCoord;');
   shader.fragmentShader='varying vec3 sprayUV;\n'+shader.fragmentShader.replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
    float across=sprayUV.x,age=sprayUV.y,phase=sprayUV.z;
    float filament=.5+.5*sin(phase*4.3+across*14.+sin(phase*2.1-across*7.));
    float holes=smoothstep(.1,.82,filament+.25*cos(phase*8.7+across*26.));
    float lip=sin(across*3.14159);
    diffuseColor.a*=lip*(1.-smoothstep(.16,.53,age))*mix(.09,1.,holes);
    if(diffuseColor.a<.015)discard;`);
  };
  this.mesh.name='Aerated water thrown from the chines';
  this.mesh.frustumCulled=false;
 }
 reset(){this.sections.length=0;this.active=false;this.elapsed=0;this.mesh.visible=false;}
 update(dt:number,x:number,z:number,heading:number,speed:number,onWater:boolean,span:number,fore:number,
  impact:number,left:number,right:number,heightAt:(x:number,z:number)=>number){
  const flowing=onWater&&speed>5;
  if(flowing&&!this.active)this.sections.length=0;
  this.active=flowing;
  for(const s of this.sections)s.age+=dt;
  while(this.sections.length&&this.sections[this.sections.length-1].age>.60)this.sections.pop();
  this.elapsed+=dt;
  if(flowing&&this.elapsed>=.027){
   this.elapsed%=.027;
   const sx=Math.cos(heading),sz=-Math.sin(heading),fx=sz,fz=-sx;
   const px=x+fx*fore,pz=z+fz*fore;
   this.sections.unshift({x:px,y:heightAt(px,pz),z:pz,vx:fx*speed*.51,vz:fz*speed*.51,sideX:sx,sideZ:sz,
    lift:Math.min(4.8,.055*speed+impact*2.7),age:0,phase:px*.93+pz*.71,left,right});
  }
  const g=this.mesh.geometry;
  this.mesh.visible=this.sections.length>1;
  if(!this.mesh.visible)return;
  for(let i=0;i<this.sections.length;i++){
   const s=this.sections[i],age=s.age;
   for(let side=0;side<2;side++)for(let j=0;j<3;j++){
    const u=j*.5,sign=side?1:-1;
    const wet=side?s.right:s.left;
    const spread=wet*s.lift*(1+.24*Math.sin(s.phase+side))*age;
    const offset=sign*(span+spread*(.6+2.7*u));
    const k=(i*6+side*3+j)*3;
    this.coords[k]=u;this.coords[k+1]=age;this.coords[k+2]=s.phase+sign*1.37;
    this.positions[k]=s.x+s.vx*age+s.sideX*offset;
    this.positions[k+2]=s.z+s.vz*age+s.sideZ*offset;
    const load=wet;
    this.positions[k+1]=s.y+.04+(s.lift*(.3+u*1.7)*load-4.905*age)*age;

   }
  }
  g.setDrawRange(0,(this.sections.length-1)*24);
  g.attributes.position.needsUpdate=true;
  g.attributes.sprayCoord.needsUpdate=true;
  g.computeVertexNormals();
 }
}
