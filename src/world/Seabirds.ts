import * as T from 'three';
import {harbor,islands} from './WorldConfig.ts';
const lighthouse=islands.find(island=>island.id==='lighthouse')!;
const coral=islands.find(island=>island.id==='coral')!;
const coralFlocks=[
 {x:-.86,z:.22,height:29,radius:70,speed:.085},
 {x:.78,z:.52,height:46,radius:104,speed:-.067},
 {x:.25,z:-1.05,height:72,radius:135,speed:.059},
];
export class Seabirds{
 readonly mesh:T.InstancedMesh;private dummy=new T.Object3D();private time=0;
 constructor(){
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute([
   0,0,-.45,-.17,0,.35,.17,0,.35,
   -.1,0,0,-1.7,.12,.12,-.85,0,.47,
   -.1,0,0,-.85,0,.47,-.15,0,.3,
   .1,0,0,.85,0,.47,1.7,.12,.12,
   .1,0,0,.15,0,.3,.85,0,.47],3));geo.computeVertexNormals();
  const material=new T.MeshStandardMaterial({color:0xe0d9c1,roughness:.9,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{shader.uniforms.birdTime={get value(){return mesh.userData.time??0;}};shader.vertexShader='uniform float birdTime;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   float phase=instanceMatrix[3].x*.17;transformed.y+=pow(abs(position.x)/1.7,1.4)*sin(birdTime*4.6+phase)*.45;`);};
  const mesh=this.mesh=new T.InstancedMesh(geo,material,24+coralFlocks.length*8);mesh.name='Coastal and coral seabird flocks';mesh.frustumCulled=false;this.update(0);
 }
 update(dt:number,activity=1,feeding=0){this.time+=dt;this.mesh.userData.time=this.time;
  this.mesh.visible=activity>0;
  if(!this.mesh.visible)return;
  for(let i=0;i<this.mesh.count;i++){
   const d=i<16?harbor:lighthouse,a=this.time*(.055+(i%4)*.004)+i*2.399,r=85+(i%6)*18,cx=d.x-(i<16?d.rx*.69:0),cz=d.z+(i<16?0:50),h=i<16?57-feeding*18:161;
   if(i<24){
    this.dummy.position.set(cx+Math.cos(a)*r,h+Math.sin(a*.7+i)*12,cz+Math.sin(a)*r);
    this.dummy.rotation.set(0,-a,Math.sin(a+i)*.12);
   }else{
    const member=(i-24)%8,flock=coralFlocks[Math.floor((i-24)/8)];
    const phase=this.time*flock.speed+member*.19+flock.x;
    const radius=flock.radius+12*Math.sin(member*2.4);
    this.dummy.position.set(coral.x+flock.x*coral.rx+radius*Math.cos(phase),
     flock.height*(1-.54*feeding)+5*Math.sin(phase+member)-feeding*5*Math.sin(phase*3+member*.24),coral.z+flock.z*coral.rz+radius*.69*Math.sin(phase));
    this.dummy.rotation.set(0,Math.atan2(Math.sin(phase)*flock.speed,-.69*Math.cos(phase)*flock.speed),.12*Math.sign(flock.speed));
   }
   const threshold=(i*17%47)/80;
   this.dummy.scale.setScalar((.9+(i%3)*.15)*T.MathUtils.smoothstep(activity,threshold,threshold+.39));this.dummy.updateMatrix();this.mesh.setMatrixAt(i,this.dummy.matrix);
  }this.mesh.instanceMatrix.needsUpdate=true;
 }
}
