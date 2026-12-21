import * as T from 'three';
import {getAircraft} from './AircraftCatalog.ts';
import type {AircraftId} from './FlightConfig.ts';

const finishes={
 redwing:[.271,.09,.106,0x412722,0xbd8b50],
 m5:[.212,.18,.091,0x80421d,0xcba069],
 mc72:[.138,.439,.065,0x2d3536,0x98958a],
 s6:[.198,.645,.112,0x213039,0xa9b5b8],
 gloster6:[.196,.645,.112,0x3a332b,0xb88c51],
};

// Cabinet, coaming and linkage dimensions are relative to the pilot-facing gauge plane.
export function fitCockpit(root:T.Group,id:string,z:number){
 const [width,y,height,paint,trim]=finishes[id as keyof typeof finishes];
 const eye=getAircraft(id as AircraftId).cockpitEye;
 const depth=eye[2]-z;
 const frame=new T.Group();frame.position.set(0,y,z);root.add(frame);
 const backing=new T.MeshStandardMaterial({color:paint,metalness:id==='m5'?.04:.35,roughness:.5});
 const metal=new T.MeshStandardMaterial({color:trim,metalness:.74,roughness:.32});
 const leather=new T.MeshStandardMaterial({color:id==='m5'?0x502716:0x211b18,roughness:.78});
 const black=new T.MeshStandardMaterial({color:0x111817,roughness:.36});
 const wood=id==='m5'||id==='redwing';
 if(wood){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#f6e6ce';ctx.fillRect(0,0,512,256);
  for(let row=0;row<256;row++){
   ctx.strokeStyle='rgba(70,38,17,'+(.12+.10*Math.sin(row*8.43))+')';
   ctx.beginPath();
   for(let x=0;x<=512;x+=4)ctx.lineTo(x,row+3*Math.sin(.03*x+.06*row)+1.7*Math.sin(.058*x+row*.11));
   ctx.stroke();
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  backing.map=texture;
 }
 function place(parent:T.Group,geometry:T.BufferGeometry,material:T.Material,x:number,y:number,z:number){
  const mesh=new T.Mesh(geometry,material);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
 }
 const shape=new T.Shape();
 const arch=id==='mc72'?.34:id==='s6'?.31:id==='gloster6'?.18:.24;
 shape.moveTo(-width,-height);
 shape.lineTo(-width,height*(1-arch));
 shape.quadraticCurveTo(0,height*(1+arch),width,height*(1-arch));
 shape.lineTo(width,-height);shape.lineTo(-width,-height);
 const panel=new T.ShapeGeometry(shape),uv=panel.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setXY(i,.5+uv.getX(i)/(2*width),.5+uv.getY(i)/(2*height));
 place(frame,panel,backing,0,0,-.001);
 const rail=new T.QuadraticBezierCurve3(new T.Vector3(-width,height*(1-arch),0),
  new T.Vector3(0,height*(1+arch),0),new T.Vector3(width,height*(1-arch),0));
 place(frame,new T.TubeGeometry(rail,32,width*.039,10,false),leather,0,0,0);
 const stitches=Math.max(26,Math.round(width*340));
 const thread=new T.InstancedMesh(new T.CapsuleGeometry(.00046,.0023,3,6),
  new T.MeshStandardMaterial({color:wood?0xc8ab7b:0x888576,roughness:.88}),stitches);
 for(let i=0;i<stitches;i++){
  const u=(i+.5)/stitches,p=rail.getPoint(u),t=rail.getTangent(u);
  thread.setMatrixAt(i,new T.Matrix4().makeRotationZ(Math.atan2(t.y,t.x)-1.44).setPosition(p.x,p.y,width*.039));
 }
 frame.add(thread);
 for(const side of [-1,1]){
  for(const v of [-.84,.47]){
   const bolt=place(frame,new T.SphereGeometry(.004,10,6),metal,side*width*.94,height*v,.0005);
   bolt.scale.z=.48;
   place(frame,new T.BoxGeometry(.005,.0009,.001),black,bolt.position.x,bolt.position.y,.0022).rotation.z=v;
  }
  const railX=side*width*.98;
  place(frame,new T.BoxGeometry(.017,.055,depth*.72),backing,railX,-height*.91,depth*.36);
  place(frame,new T.BoxGeometry(.006,.007,depth*.72),metal,railX,-height*.91+.029,depth*.36);
 }
 const lever=new T.Group();frame.add(lever);
 lever.position.set(-width*.87,-height,depth*.43);
 const leverLength=height*1.12;
 place(lever,new T.CylinderGeometry(.004,.006,leverLength,12),metal,0,leverLength*.5,0);
 place(lever,new T.SphereGeometry(.013,16,10),leather,0,leverLength,0);
 const stick=new T.Group();frame.add(stick);stick.position.set(0,-height*2,depth*.46);
 place(stick,new T.CylinderGeometry(.008,.012,height*1.33,14),metal,0,height*.66,0);
 if(id==='s6'||id==='gloster6'){
  place(stick,new T.TorusGeometry(.036,.006,10,32),black,0,height*1.33,0);
 }else{
  place(stick,new T.CylinderGeometry(.012,.012,.055,16),leather,0,height*1.32,0);
 }
 const pedals=[-1,1].map(side=>{
  const pedal=new T.Group();
  pedal.name=side<0?'Port rudder pedal':'Starboard rudder pedal';
  pedal.position.set(width*.48*side,-height*2.02,depth*.14);
  frame.add(pedal);
  place(pedal,new T.CylinderGeometry(.005,.006,height*.64,8),metal,0,height*.32,0);
  place(pedal,new T.BoxGeometry(width*.43,.032,.012),black,0,height*.64,0);
  for(const y of [-.009,0,.009])place(pedal,new T.BoxGeometry(width*.39,.002,.003),metal,0,height*.64+y,.007);
  return pedal;
 });
 return {lever,stick,pedals};
}
