import * as T from 'three';
import {random} from '../world/WorldConfig.ts';
export class StormState{
 flash=0;strike=false;private until=9;private age=10;private rng=random(9044);
 update(dt:number,night:number,rain:number){
  this.strike=false;if(night<.35||rain<.3){this.flash=0;return;}if(dt<=0)return;
  this.until-=dt;this.age+=dt;
  if(this.until<=0){this.age=0;this.until=14+this.rng()*15;this.strike=true;}
  this.flash=(Math.exp(-this.age*24)+.45*Math.exp(-Math.abs(this.age-.23)*40))*night*rain;
 }
}
export class NightStorm{
 thunder=false;distance=0;localFlash=0;
 private pending:{delay:number;distance:number}[]=[];
 private strikeDistance=0;
 private rng=random(709);
 readonly state=new StormState();private light=new T.AmbientLight(0xc2d5ff,0);private bolt:T.LineSegments;
 constructor(scene:T.Scene){this.bolt=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xddeaff,transparent:true,opacity:0,depthWrite:false,toneMapped:false}));this.bolt.frustumCulled=false;scene.add(this.light,this.bolt);}
 update(dt:number,night:number,rain:number,camera:T.Camera,cell?:import("./WeatherConfig.ts").RainCell){
  this.thunder=false;
  for(const wave of this.pending)wave.delay-=dt;
  const due=this.pending.findIndex(w=>w.delay<=0);
  if(due>=0){
   this.distance=this.pending.splice(due,1)[0].distance;
   this.thunder=true;
  }
  const electric=cell?.electric;
  this.state.update(dt,electric?.65+.35*night:night,cell?(electric?cell.strength:0):rain);
  const s=this.state;
  if(s.strike){
   this.strikeDistance=cell?Math.hypot(cell.x-camera.position.x,cell.z-camera.position.z,830-camera.position.y):1800;
   this.pending.push({delay:this.strikeDistance/343,distance:this.strikeDistance});
  }
  this.localFlash=s.flash/(1+(this.strikeDistance/1550)**2);
  this.light.intensity=this.localFlash*(.65+night);
  this.bolt.visible=s.flash>.02;(this.bolt.material as T.LineBasicMaterial).opacity=Math.min(1,s.flash*1.4);
  if(s.strike){const forward=new T.Vector3(0,0,-1).applyQuaternion(camera.quaternion);forward.y=0;forward.normalize();const origin=cell?new T.Vector3(cell.x,0,cell.z):camera.position.clone().addScaledVector(forward,1800),vertices:number[]=[];let previous=new T.Vector3(origin.x,1100,origin.z);const rng=this.rng,ground=rng()<.32;for(let i=1;i<=12;i++){const next=new T.Vector3(origin.x+(rng()-.5)*180,1100-i*(ground?1100/12:29),origin.z+(rng()-.5)*80);vertices.push(...previous.toArray(),...next.toArray());if(i===5){const branch=next.clone().add(new T.Vector3(130,-130,30));vertices.push(...next.toArray(),...branch.toArray());}previous=next;}this.bolt.geometry.dispose();this.bolt.geometry=new T.BufferGeometry();this.bolt.geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));}
 }
 dispose(){this.light.removeFromParent();this.bolt.removeFromParent();this.bolt.geometry.dispose();(this.bolt.material as T.Material).dispose();}
}
