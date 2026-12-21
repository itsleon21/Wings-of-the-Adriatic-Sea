import {fitCockpit} from './CockpitTrim.ts';
import {stationZ} from './MC72Dimensions.ts';
import * as T from 'three';

export function instrumentAngle(value:number,maximum:number){
 const reading=Number.isFinite(value)?T.MathUtils.clamp(value,0,maximum):0;
 // A 270-degree sweep, clockwise from the lower left, viewed from the pilot's seat.
 return (225-reading/maximum*270)*Math.PI/180;
}
interface Dial {minimum?:number;maximum:number;label:string;unit:string;x:number;y:number;radius:number;divisions:number}
const redwingDials:Dial[]=[
 {maximum:300,label:'AIR SPEED',unit:'km/h',x:-.17,y:.09,radius:.062,divisions:30},
 {maximum:2000,label:'ALTITUDE',unit:'m',x:0,y:.11,radius:.078,divisions:40},
 {maximum:2000,label:'PROPELLER',unit:'r/min',x:.18,y:.09,radius:.057,divisions:40},
];

// Locations measured at the instrument bezels in each assembled GLB, in metres.
// The face must sit behind the pilot-side lip but in front of baked pointers.
export function panelLayout(id:string){
 const m5=id==='m5',macchi=id==='mc72',british=id==='s6'||id==='gloster6';
 if(!m5&&!macchi&&!british)return {z:.334,dials:redwingDials};
 const z=m5?-2.225:macchi?stationZ(748)+.008:(id==='s6'?.62-.395*.60:.13-.266*.60)+.045;
 const seats=m5?[[-.14,.18,.043],[0,.18,.061],[.14,.18,.037]]:
  macchi?[[-.082,.439,.032],[0,.439,.039],[.082,.439,.032]]:
  [[-.115,.665,.047],[0,.685,.051],[.115,.665,.045]];
 const speeds=m5?200:macchi?750:650;
 const dials:Dial[]=redwingDials.map((dial,i)=>({...dial,x:seats[i][0],y:seats[i][1],radius:seats[i][2]/.84,
  maximum:[speeds,2000,m5?1500:macchi?2500:2000][i],divisions:[m5?20:25,40,m5?15:macchi?25:20][i]}));
 if(macchi){
  const speed=dials[0],alt=dials[1];
  [speed.x,alt.x]=[alt.x,speed.x];
  [speed.radius,alt.radius]=[alt.radius,speed.radius];
 }
 if(british)dials.push(
  {maximum:100,label:'THROTTLE',unit:'%',x:-.065,y:.585,radius:.033,divisions:20},
  {minimum:-30,maximum:30,label:'CLIMB',unit:'m/s',x:.065,y:.585,radius:.033,divisions:30});
 return {z,dials};
}

function dialTexture(d:Dial){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
 const c=canvas.getContext('2d')!;c.translate(256,256);c.fillStyle='#121c20';c.fillRect(-256,-256,512,512);
 const ring=c.createRadialGradient(-70,-90,15,0,0,254);ring.addColorStop(0,'#253134');ring.addColorStop(1,'#10191c');c.fillStyle=ring;c.beginPath();c.arc(0,0,254,0,Math.PI*2);c.fill();
 c.strokeStyle='#9caa9f';c.lineWidth=2;c.beginPath();c.arc(0,0,237,0,Math.PI*2);c.stroke();
 for(let i=0;i<=d.divisions;i++){
  const a=instrumentAngle(i/d.divisions*d.maximum,d.maximum),major=i%5===0,inner=major?185:204;
  c.strokeStyle=major?'#eee8d2':'#a8afa0';c.lineWidth=major?5:2;
  c.beginPath();c.moveTo(Math.cos(a)*inner,-Math.sin(a)*inner);c.lineTo(Math.cos(a)*222,-Math.sin(a)*222);c.stroke();
  if(major){const value=Math.round(T.MathUtils.lerp(d.minimum??0,d.maximum,i/d.divisions));c.fillStyle='#eee8d2';c.font='31px Georgia';c.textAlign='center';c.textBaseline='middle';c.fillText(String(d.maximum>1000?value/100:value),Math.cos(a)*159,-Math.sin(a)*159);}
 }
 c.textAlign='center';c.fillStyle='#c6c7b3';c.font='21px Georgia';c.fillText(d.label,0,-38);c.font='22px Georgia';c.fillText(d.maximum>1000?'×100 '+d.unit:d.unit,0,64);
 // Countersunk face screws and restrained perimeter glazing, not a flat HUD overlay.
 for(const x of[-168,168]){c.fillStyle='#65706b';c.beginPath();c.arc(x,152,7,0,Math.PI*2);c.fill();c.strokeStyle='#182023';c.lineWidth=2;c.beginPath();c.moveTo(x-4,148);c.lineTo(x+4,156);c.stroke();}
 // Feather the shadow cast by the retaining lip onto the face.
 const shade=c.createRadialGradient(0,9,199,0,0,256);
 shade.addColorStop(0,'rgba(0,0,0,0)');shade.addColorStop(1,'rgba(0,0,0,.65)');
 c.fillStyle=shade;c.fillRect(-256,-256,512,512);
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}

/** Mounted on the existing airframe panel. Face overlays cover the old
 * baked needles; new pointers have their pivot at the centre of each instrument. */
export class CockpitInstruments {
 readonly root=new T.Group();private pointers:T.Group[]=[];private readings:number[]=[];
 private faces:T.MeshPhysicalMaterial[]=[];private needleMaterial:T.MeshStandardMaterial;
 private dials:Dial[];
 private trim:ReturnType<typeof fitCockpit>;
 private thermal?:T.Mesh<T.RingGeometry,T.MeshBasicMaterial>;
 constructor(id='redwing'){
  const {z,dials}=panelLayout(id);this.dials=dials;this.trim=fitCockpit(this.root,id,z);this.readings=dials.map(()=>0);
  this.root.name=id+' / working cockpit instruments';
  const needleMaterial=this.needleMaterial=new T.MeshStandardMaterial({color:0xf0e6c4,roughness:.52});
  const hubMaterial=new T.MeshStandardMaterial({color:0x494b43,metalness:.65,roughness:.38});
  const rimMaterial=new T.MeshStandardMaterial({color:id==='m5'?0xb7884e:0x787c7b,metalness:.76,roughness:.34});
  dials.forEach(d=>{
   const r=d.radius*.84,dial=new T.Group();dial.position.set(d.x,d.y,z);this.root.add(dial);
   if(id==='gloster6'||id==='s6'){
    // Inclined housings let the pilot see the faces over the steep cockpit sill.
    const tilt=id==='gloster6'?.61:.42;
    dial.rotation.x=-tilt;
    const lower=d.y<.62;
    dial.position.z+=lower?.105:r*Math.sin(tilt)+.002;
    const length=lower?.141:r*1.54;
    const shell=new T.Mesh(new T.CylinderGeometry(r*1.07,r*1.05,length,32),hubMaterial);
    shell.rotation.x=Math.PI/2;shell.position.z=-length*.5-.001;dial.add(shell);
   }
   const texture=dialTexture(d),material=new T.MeshPhysicalMaterial({map:texture,emissiveMap:texture,roughness:.71,clearcoat:.32,clearcoatRoughness:.19});this.faces.push(material);
   // Shallow curved cover with an environment-dependent clearcoat reflection.
   const disk=new T.RingGeometry(0,r,64,6),pos=disk.attributes.position;
   const sag=Math.min(.0012,r*.03);
   for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i);
    pos.setZ(i,sag*(1-(x*x+y*y)/(r*r)));
    const n=new T.Vector3(2*sag*x/(r*r),2*sag*y/(r*r),1).normalize();
    disk.attributes.normal.setXYZ(i,n.x,n.y,n.z);
   }
   const face=new T.Mesh(disk,material);dial.add(face);
   if(id!=='redwing'){
    const rim=new T.Mesh(new T.TorusGeometry(r*1.048,r*.073,10,64),rimMaterial);
    rim.position.z=.0007;dial.add(rim);
   }
   // Recessed brass retainer and slotted screws sit outside the scale.
   const retaining=new T.Mesh(new T.TorusGeometry(r*.981,r*.018,8,72),rimMaterial);
   retaining.position.z=.001;dial.add(retaining);
   const screws=new T.InstancedMesh(new T.CylinderGeometry(r*.043,r*.05,.0014,12).rotateX(Math.PI*.5),hubMaterial,4);
   const slots=new T.InstancedMesh(new T.BoxGeometry(.069*r,.014*r,.00032),new T.MeshStandardMaterial({color:0x181711}),4);
   const bolt=new T.Matrix4();
   for(let i=0;i<4;i++){
    const a=.7854+Math.PI*.5*i,x=Math.cos(a)*r*1.04,y=Math.sin(a)*r*1.04;
    const top=.001+r*.075;
    screws.setMatrixAt(i,bolt.makeRotationZ(i*.82).setPosition(x,y,top));
    slots.setMatrixAt(i,bolt.setPosition(x,y,top+.0008));
   }
   dial.add(screws,slots);
   if(d.label==='PROPELLER'){
    const arc=new T.RingGeometry(r*.91,r*.95,48,1,Math.PI*1.25,Math.PI*.5);
    this.thermal=new T.Mesh(arc,new T.MeshBasicMaterial({color:0x80dbc0}));
    this.thermal.position.z=.0015;dial.add(this.thermal);
   }
   const pointer=new T.Group();pointer.position.z=.0018;dial.add(pointer);this.pointers.push(pointer);
   const shape=new T.Shape();shape.moveTo(-r*.18,-r*.055);shape.lineTo(r*.79,0);shape.lineTo(-r*.18,r*.055);shape.closePath();
   const needle=new T.Mesh(new T.ShapeGeometry(shape),needleMaterial);pointer.add(needle);
   const hub=new T.Mesh(new T.SphereGeometry(r*.075,12,8),hubMaterial);hub.scale.z=.35;hub.position.z=.0006;pointer.add(hub);
   pointer.rotation.z=instrumentAngle(-(d.minimum??0),d.maximum-(d.minimum??0));
  });
 }
 update(dt:number,airspeed:number,altitude:number,rpm:number,throttle=0,climb=0,heat=0,pitch=0,roll=0,yaw=0){
  this.trim.lever.rotation.x=.49-throttle*.96;
  this.trim.pedals[0].rotation.x=yaw*.42;
  this.trim.pedals[1].rotation.x=-yaw*.42;
  this.trim.stick.rotation.set(pitch*.22,0,-roll*.26);
  if(this.thermal){
   this.thermal.geometry.setDrawRange(0,6*Math.round(48*heat/1.25));
   this.thermal.material.color.setHex(heat>=1?0xff5032:heat>=.78?0xffb236:0x80dbc0);
  }
  const values=[airspeed*3.6,altitude,rpm,throttle*100,climb],blend=1-Math.exp(-Math.max(0,dt)*9);
  for(let i=0;i<this.dials.length;i++){
   const {minimum=0,maximum}=this.dials[i];
   const value=Number.isFinite(values[i])?T.MathUtils.clamp(values[i],minimum,maximum):0;
   this.readings[i]+=(value-this.readings[i])*blend;
   this.pointers[i].rotation.z=instrumentAngle(this.readings[i]-minimum,maximum-minimum);
  }
 }
 setNightness(n:number){for(const m of this.faces){m.emissive.setRGB(.33+.12*n,.32+.15*n,.29+.10*n);m.emissiveIntensity=1;}this.needleMaterial.emissive.setRGB(.05*n,.06*n,.035*n);}
}
