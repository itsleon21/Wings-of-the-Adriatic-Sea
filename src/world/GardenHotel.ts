import {indexStaticSurface} from '../rendering/StaticBatches.ts';
import {terraceShade} from '../rendering/TerraceShade.ts';
import {boatplaneHulls} from './HullContact.ts';
import {AircraftModel} from '../aircraft/AircraftModel.ts';
import {buildHarborBoat,docksideVesselScale} from './VesselModel.ts';
import {LighthouseBeacon} from './LighthouseBeacon.ts';
import {courtyardBake} from '../rendering/CourtyardBake.ts';
import {foliateCrown,cypressCrown} from './PlantGeometry.ts';
import {roomGlass,tintGlass} from './WindowLight.ts';
import {HotelLightVolume,type HotelLamp} from '../rendering/HotelLightVolume.ts';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {hotelIsland,hotelScale,hotelWidthScale,hotelArchitectureWidth,hotelElevation,hotelPlan,hotelGardenX,insideHotel,random} from './WorldConfig.ts';
/** Original Hotel Adriano, authored from the supplied four-view reference in metre units. */
export class GardenHotel{
 readonly mooredAircraft=new AircraftModel('m5');
 private nightBoats=new T.Group();
 private fineGarden:T.Mesh[]=[];
 private distantGarden=new T.Group();
 setDetail(close:boolean){
  this.distantGarden.visible=!close;
  for(const mesh of this.fineGarden)mesh.visible=close;
 }
 updateView(eye:T.Vector3,projectionScale:number){
  const radius=Math.max(1,projectionScale)*(this.distantGarden.visible?1450:1700);
  const close=eye.distanceToSquared(this.root.position)<radius*radius;
  if(close===this.distantGarden.visible)this.setDetail(close);
 }
 get activeVisitorBerths(){
  return this.nightBoats.visible?this.nightBoats.children.filter(boat=>boat.visible).map(boat=>boat.getWorldPosition(new T.Vector3())):[];
 }
 get visitorBerths(){
  return this.nightBoats.children.map(boat=>boat.getWorldPosition(new T.Vector3()).setY(0));
 }
 private beacon=new LighthouseBeacon(550,170,.30);
 private lanterns=new T.MeshStandardMaterial({color:0xffe3b3,emissive:0xffb65e,emissiveIntensity:0});
 private lightPools=new T.MeshBasicMaterial({color:0xffb560,transparent:true,opacity:0,depthWrite:false});
 readonly root=new T.Group();
 private windows=roomGlass(new T.MeshStandardMaterial({color:0x233943,roughness:.19,metalness:.06}),true);
 private windowSpill:HotelLightVolume;
 constructor(blockers:T.Box3[]){
  const d=hotelIsland,rng=random(d.seed),batches=new Map<T.Material,T.BufferGeometry[]>();this.root.name='Garden Hotel / villa, sea walls and flowering garden';this.root.position.set(d.x,0,d.z);this.root.rotation.y=Math.PI/2;this.root.scale.setScalar(hotelScale);
  const mat=(color:number,roughness=.88)=>new T.MeshStandardMaterial({color,roughness});
  const stone=mat(0xc5b798),trim=mat(0xe5dbc1),plaster=mat(0xd6c8ab),roof=mat(0xa95130),wood=mat(0x8c724f),iron=mat(0x46574d,.55),lawn=mat(0x879363),copper=mat(0x465b59,.56),shadow=mat(0x354b45),water=mat(0x669c91,.25);
  stone.color.setHex(0xd8d1c5);stone.map=stoneTexture();stone.bumpMap=stone.map;stone.bumpScale=.19;roof.map=roofTexture();roof.bumpMap=roof.map;roof.bumpScale=.15;roof.color.setHex(0xffffff);roof.userData.architecture=true;plaster.userData.architecture=true;
  const shutters=mat(0xab9c77);
  const foliage=[0x3e5931,0x516c36,0x667b3e,0x7f8a47,0x4b6a48,0x8b9858].map(c=>mat(c));
  const flowers=[0xe6c6d5,0xd0b3dc,0xf1e4c0,0xd7bc69,0xe2a6ae,0xadbbd3].map(c=>mat(c));
  const lamps:HotelLamp[]=[],lanternColour=new T.Color(0xffb873);

  const terrace=terraceShade();
  for(const m of foliage)m.userData.leafy=true;
  for(const m of [plaster,trim,stone,lawn])m.userData.terrace=terrace;
  lawn.userData.turf=true;
  stone.addEventListener('dispose',()=>terrace.texture.dispose());
  let architecture=false;
  const add=(geo:T.BufferGeometry,m:T.Material,x=0,y=0,z=0,r=new T.Euler())=>{
   geo.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(r),new T.Vector3(1,1,1)));
   const positions=geo.getAttribute('position');
   for(let i=0;i<positions.count;i++)positions.setXYZ(i,hotelGardenX(positions.getX(i)*(architecture?hotelArchitectureWidth:hotelWidthScale),positions.getZ(i)),hotelElevation(positions.getY(i)),positions.getZ(i));
   if(m===plaster){
    geo.computeBoundingBox();
    if(geo.boundingBox!.min.y<=hotelElevation(27.5))terrace.building(geo.boundingBox!);
   }
   geo.computeVertexNormals();
   if(geo.index){const name=geo.name,g=geo.toNonIndexed();g.name=name;geo.dispose();geo=g;}
   const p=geo.attributes.position,n=geo.attributes.normal,uv=new Float32Array(p.count*2);
   for(let i=0;i<p.count;i++){const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i)),nz=Math.abs(n.getZ(i));uv[i*2]=(nx>nz?p.getZ(i):p.getX(i))*.05;uv[i*2+1]=(ny>.7?p.getZ(i):p.getY(i))*.05;}
   geo.setAttribute('uv',new T.BufferAttribute(uv,2));
   if(m===this.windows){
    const colour=tintGlass(geo,x*37+y*11+z*7,true),centre=geo.boundingBox!.getCenter(new T.Vector3());
    lamps.push({centre,colour,outward:new T.Vector3(0,0,1).applyEuler(r),reach:17,power:.35});
   }else if(m===this.lanterns){
    geo.computeBoundingBox();const bounds=geo.boundingBox!,smallBulb=bounds.max.y-bounds.min.y<.9;
    lamps.push({centre:bounds.getCenter(new T.Vector3()),colour:lanternColour,reach:smallBulb?7:26,power:smallBulb?.12:.76});
   }
   if(geo.name){const mesh=new T.Mesh(geo,m);mesh.name=geo.name;mesh.castShadow=mesh.receiveShadow=true;this.root.add(mesh);return;}const parts=batches.get(m)??[];parts.push(geo);batches.set(m,parts);
  };
  const box=(m:T.Material,x:number,y:number,z:number,w:number,h:number,l:number,rot=0)=>add(new T.BoxGeometry(w,h,l),m,x,y,z,new T.Euler(0,rot,0));
  const cyl=(m:T.Material,x:number,y:number,z:number,r:number,h:number,r2=r,n=12)=>add(new T.CylinderGeometry(r,r2,h,n),m,x,y,z);
  const arch=(m:T.Material,x:number,y:number,z:number,w:number,h:number,rot=0)=>{const s=new T.Shape();s.moveTo(-w/2,0);s.lineTo(w/2,0);s.lineTo(w/2,h-w/2);s.absarc(0,h-w/2,w/2,0,Math.PI,false);s.lineTo(-w/2,0);add(new T.ExtrudeGeometry(s,{depth:.3,bevelEnabled:false,curveSegments:16}),m,x,y,z,new T.Euler(0,rot,0));};
  const hip=(x:number,y:number,z:number,w:number,l:number,h:number)=>{const v=[-w/2,0,-l/2,w/2,0,-l/2,w/2,0,l/2,-w/2,0,l/2,0,h,-l*.28,0,h,l*.28],ids=[0,4,1,1,4,5,1,5,2,2,5,3,3,5,4,3,4,0];const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(ids.flatMap(i=>v.slice(i*3,i*3+3)),3));g.computeVertexNormals();g.name=`Hotel pitched roof ${x}/${y}/${z}`;add(g,roof,x,y,z);};
  const balustrade=(x:number,z:number,length:number,alongX=true,y=29)=>{box(trim,x,y+1.7,z,alongX?length:1.2,.65,alongX?1.2:length);box(trim,x,y-1.5,z,alongX?length:1.4,.6,alongX?1.4:length);for(let i=0;i<=length/2.6;i++){const t=-length/2+i*2.6;const xx=x+(alongX?t:0),zz=z+(alongX?0:t);cyl(trim,xx,y,zz,.32,2.7,.44,7);cyl(trim,xx,y+.8,zz,.48,.5,.36,7);}};
  // Narrow frontage, long garden plot. Retaining walls follow an asymmetric, stepped garden perimeter.
  const outline=hotelPlan;
  const shape=new T.Shape();outline.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();const podium=new T.ExtrudeGeometry(shape,{depth:33,bevelEnabled:false});podium.rotateX(-Math.PI/2);add(podium,stone,0,-6,0);
  const deck=new T.ShapeGeometry(shape);deck.rotateX(-Math.PI/2);add(deck,trim,0,27.04,0);
  // Seaward retaining wall has a moulded cornice, corner piers, grilles and hanging ivy.
  for(let i=0;i<outline.length;i++){
   const [ax,az]=outline[i], [bx,bz]=outline[(i+1)%outline.length];
   const length=Math.hypot(bx-ax,bz-az),angle=-Math.atan2(bz-az,bx-ax);
   box(trim,(ax+bx)/2,26.4,(az+bz)/2,length,1.3,2,angle);
   box(trim,(ax+bx)/2,29.4,(az+bz)/2,length,.65,1.2,angle);
   for(let j=0;j<=length/3;j++){
    const t=j/Math.ceil(length/3);cyl(trim,ax+(bx-ax)*t,28,(az+(bz-az)*t),.3,2.5,.4,7);
   }
   box(stone,ax,11,az,4,32,4);box(trim,ax,29.5,az,5,1.2,5);
  }
  // Battered masonry ribs grow out of the sea wall and stop at the coping.
  const wallStone=mat(0xccc3af);wallStone.map=stone.map;wallStone.userData.terrace=terrace;wallStone.bumpMap=stone.map;wallStone.bumpScale=.14;
  for(let i=0;i<outline.length;i++){
   const [ax,az]=outline[i],[bx,bz]=outline[(i+1)%outline.length];
   const len=Math.hypot(bx-ax,bz-az),nx=(bz-az)/len,nz=(ax-bx)/len;
   const bays=Math.max(1,Math.round(len/48));
   for(let j=0;j<bays;j++){
    const t=(j+.28)/bays,x=ax+(bx-ax)*t,z=az+(bz-az)*t;
    if(x>119&&z>105||az===190&&Math.abs(x-45)<13)continue;
    const g=new T.BoxGeometry(4.1,28,1),v=g.attributes.position;
    for(let k=0;k<v.count;k++){
     const u=v.getX(k),h=v.getY(k)+13,reach=(v.getZ(k)+.5)*(1.0+3.7*(26-h)/28);
     v.setXYZ(k,x+u*(bx-ax)/len+nx*reach,h,z+u*(bz-az)/len+nz*reach);
    }
    g.computeVertexNormals();add(g,wallStone);
   }
  }
  // Stair lodge and sloping stone buttresses on the landing side.
  box(plaster,111,34.5,103,24,15,28);hip(111,42,103,27,32,10);
  for(const z of [96,109]){
   arch(shadow,123.25,31,z,5,8,Math.PI/2);
   arch(this.windows,123.62,31.5,z,3.7,6.7,Math.PI/2);
   box(trim,123.5,31,z,2,.8,6);
  }
  for(const x of [-84,-54,-4,74]){
   arch(stone,x,15,190.35,4.6,6.2);arch(shadow,x,15.6,190.72,2.4,4.8);
  }
  for(const x of [-95,-66,67,95]){
   const rib=new T.BoxGeometry(7,27,1),v=rib.attributes.position;
   for(let i=0;i<v.count;i++){
    const h=v.getY(i)+12.8;
    v.setXYZ(i,v.getX(i)*(1.25-h*.01),h,(v.getZ(i)+.5)*(3.35-h*.086));
   }
   add(rib,wallStone,x,0,189.95);
  }
  arch(wood,114,27.2,117.25,4.8,8);
  arch(trim,45,-1,190.65,17,12);arch(iron,45,-.5,191.02,14,10.5);for(let x=39;x<=51;x+=1.4)box(iron,x,4,191.5,.22,9,.25);
  // Close-fitting timber boardwalk; one side staircase climbs all the way from the sea.
  box(wood,0,5.67,198,268,.65,9);box(wood,129,5.67,78,9,.65,231);
  for(let x=-130;x<134;x+=4){box(wood,x,6.05,198,.12,.12,9);for(const z of[194.8,201.2])cyl(wood,x,.35,z,.25,10.6,.3,7);}
  for(let z=-36;z<193.5;z+=4){box(wood,129,6.05,z,9,.12,.12);cyl(wood,131,.35,z,.25,10.6,.3,7);}
  // Moorings supplies the east jetty. Steps join its 3.3 m deck to the lower boardwalk.
  for(const side of [-1,1])for(let i=0;i<5;i++){
   const height=6.06+(i+1)*.33;
   box(wood,-85+side*(14.2-i*1.2),height-.19,198,1.21,.38,8.9);
  }
  // The transverse finger is reserved for the parked flying boat.
  box(wood,178.5,5.67,-24,108,.65,9);
  for(let x=128;x<=232;x+=4){
   box(wood,x,6.05,-24,.12,.12,9);
   for(const z of[-27.2,-20.8])cyl(wood,x,.35,z,.25,10.6,.3,7);
  }
  this.nightBoats.name='Hotel / night visitors at both jetties';
  const berthLights=new T.MeshBasicMaterial({color:0xffd095,toneMapped:false});
  for(const [i,slot] of [[-170,203,0],[-170,172,0],[216,-4,Math.PI/2],[161,1,Math.PI/2],[-290,216,.3],[-245,187,-.35],[288,-75,1.23],[310,19,1.72]].entries()){
   const boat=buildHarborBoat(i+1);
   boat.name='Hotel / night jetty berth '+(i+1);
   boat.scale.setScalar(1.3*docksideVesselScale);boat.position.set(slot[0]*hotelWidthScale,0,slot[1]);boat.rotation.y=slot[2];
   const lamp=new T.Mesh(new T.SphereGeometry(.5,6,4),berthLights);
   lamp.position.set(0,3,0);boat.add(lamp);this.nightBoats.add(boat);
  }
  this.nightBoats.visible=false;this.root.add(this.nightBoats);
  // A single watertight stair body, not disconnected floating tread boxes.
  const stairProfile=new T.Shape();stairProfile.moveTo(-194.5,5.1);stairProfile.lineTo(-194.5,5.95);
  for(let i=0;i<48;i++){
   const z=194.5-(i+1)*1.6;stairProfile.lineTo(-z,5.95+i*(21.05/47));
   if(i<47)stairProfile.lineTo(-z,5.95+(i+1)*(21.05/47));
  }
  stairProfile.lineTo(-(194.5-48*1.6),5.1);stairProfile.closePath();
  const stairBody=new T.ExtrudeGeometry(stairProfile,{depth:6,bevelEnabled:false});stairBody.rotateY(Math.PI/2);
  add(stairBody,stone,126,0,0);
  box(trim,126,27,115,12,.7,8);
  for(const side of [-1,1]){
   const x=129+side*2.8;
   for(let i=0;i<=48;i+=4)cyl(trim,x,7.15+i*(21.05/48),194.5-i*1.6,.3,2.4);
   const delta=new T.Vector3(0,21.05,-48*1.6),rail=new T.BoxGeometry(.65,.65,delta.length());
   const rotation=new T.Euler(Math.atan2(21.05,48*1.6),0,0);add(rail,trim,x,17.675,194.5-24*1.6,rotation);
  }
  // Park the touring flying boat parallel to the side pier in world metres.
  const flyingBoat=this.mooredAircraft;
  flyingBoat.root.name='Hotel side pier / moored M5';
  flyingBoat.root.rotation.y=Math.PI/2;
  flyingBoat.root.scale.setScalar(1.18/hotelScale);
  flyingBoat.root.position.set(193*hotelWidthScale,boatplaneHulls.m5.waterline*1.18/hotelScale,-49);
  this.root.add(flyingBoat.root);this.root.updateMatrixWorld(true);
  blockers.push(new T.Box3().setFromObject(flyingBoat.root));
  architecture=true;
  // One connected villa at the seaward end; every elevation uses the same coordinates.
  // Two storeys with eaves at 75 and a ridge at 105 in villa coordinates.
  box(plaster,0,51,104,114,48,84);box(trim,0,28,104,118,2,88);
  // Broad hipped street roof, ridge parallel to the front elevation.
  const mainRoof=new T.BufferGeometry();
  const eaves=[[-61,75,58],[61,75,58],[61,75,150],[-61,75,150]],ridge=[[-39,105,104],[39,105,104]];
  const roofVertices=[...eaves,...ridge],faces=[0,4,1,1,4,5,1,5,2,2,5,4,2,4,3,3,4,0];
  mainRoof.setAttribute('position',new T.Float32BufferAttribute(faces.flatMap(i=>roofVertices[i]),3));mainRoof.computeVertexNormals();
  mainRoof.name='Hotel pitched roof 0/75/104';add(mainRoof,roof);
  box(roof,0,105.3,104,79,.9,1.45);
  // Rear cross-wing touches the main block, rather than a collection of detached roofs.
  box(plaster,12,47,42,90,40,48);hip(12,67,42,98,56,24);
  box(plaster,-35,37,46,35,20,50);hip(-35,47,46,41,56,10);
  // Rusticated surrounds on the garden wing.
  for(const z of [29,49])for(const y of [30,46]){
   for(const k of [-1,1])box(shutters,57.86,y+5.2,z+k*5.4,.6,9,2.1);
   box(trim,58,y+.25,z,1.8,.7,9.6);
   box(wood,58.14,y+5.4,z,.42,9,.34);
  }
  // Raised garden entrance and flared limestone steps.
  box(plaster,12,34,13,23,14,15);hip(12,41,13,29,21,9);
  arch(stone,12,30.6,5.24,11.3,10.3,Math.PI);
  arch(wood,12,30.9,4.86,8.6,9.2,Math.PI);
  box(iron,12,34.4,4.43,.28,7,.28);
  for(let i=0;i<6;i++){
   const rise=4.2-i*.63;
   box(stone,12,27+rise/2,3.6-i*1.85,15+i*1.5,rise,1.95);
  }
  for(const y of [28,50,74.6]){
   box(trim,0,y,146.3,115,.7,1.4);
   for(const side of [-1,1])box(trim,side*57.3,y,104,1.4,.7,84);
  }
  for(const x of [-55,55])for(let y=30;y<75;y+=3)box(stone,x,y,146.8,3,1.35,1.5);
  const frontWindow=(x:number,y:number,w=7,h=10)=>{
   arch(trim,x,y,146.8,w+1.7,h+1.1);arch(shadow,x,y+.45,147.14,w+.85,h+.65);
   arch(this.windows,x,y+.7,147.5,w,h);
   box(wood,x,y-.24,147.28,w+1.6,.35,1.2);
   box(trim,x,y+.2,147.6,w+2,.6,1.8);
   box(trim,x,y+h*.5,147.94,.44,h-.5,.4);box(trim,x,y+h*.62,147.94,w,.39,.4);
   if(x!==0)for(const side of [-1,1]){
    const sx=x+side*(w/2+1.8);
    box(wood,sx,y+h*.47,147.1,2.55,h,.62);
    box(shutters,sx,y+h*.47,147.48,2.1,h-.55,.44);
    for(let j=1;j<7;j++)box(wood,sx,y+j*h*.13,147.75,2,.18,.24);
   }
  };
  for(const x of [-46,-33,-20,20,33,46])for(const y of [32,55])frontWindow(x,y,6.5,13);
  // Subdivide the central loggia into three lights.
  for(const side of [-1,1]){
   box(stone,side*3.35,58,148.16,.64,14,.67);
   box(trim,side*3.35,51.5,148.24,1.05,.95,1);
  }
  // Shadow reveals around the projecting centre bay.
  for(const side of [-1,1]){
   box(wood,side*11.7,51,146.55,.9,47,1.4);
   box(stone,side*10.6,51,147.25,1.65,47,2.9);
   for(let i=0;i<10;i++)box(trim,side*54.7,30+i*4.7,146.85,3.9,2.75,1.8);
  }
  for(const y of [48.5,72.8])box(wood,0,y,146.15,113,.48,.54);
  for(const side of [-1,1])for(const z of [76,96,118,136])for(const y of [30,54]){
   arch(trim,side*57.3,y,z,8.4,11.1,side*Math.PI/2);
   arch(this.windows,side*57.65,y+.7,z,6.8,9.8,side*Math.PI/2);
   box(trim,side*58.2,y+.3,z,1.9,.65,9.6);
   for(const k of [-1,1]){
    box(wood,side*57.55,y+5.3,z+k*5.7,.45,10,2.65);
    box(shutters,side*57.84,y+5.3,z+k*5.7,.44,9.3,2.13);
   }
   box(wood,side*58.1,y+5.3,z,.35,8.4,.38);
   box(wood,side*58.1,y+6.6,z,.35,.38,6.6);
  }
  // Recessed garden loggia, sill courses and cornice returns.
  for(const y of [28,44,66.5]){
   box(trim,12,y,17.5,90,1,1.6);
   box(trim,57.35,y,40,1.55,1,45);
  }
  for(const x of [-20,0,26,44])for(const y of [30,46]){
   box(trim,x,y+.3,17,9,.75,2);
   for(const side of [-1,1])box(shutters,x+side*5.25,y+5,17.1,2,9,.65);
   box(wood,x,y+5,16.9,.32,9,.34);
   arch(trim,x,y,17.7,8,11,Math.PI);arch(this.windows,x,y+.6,17.3,6.5,9.5,Math.PI);
  }
  for(const side of [-1,1])for(const z of [29,49])for(const y of [30,46]){
   const x=side<0?-52.6:57.3;
   arch(trim,x,y,z,8,11,side*Math.PI/2);arch(this.windows,x+side*.35,y+.6,z,6.4,9.5,side*Math.PI/2);
  }
  arch(trim,0,27.3,147,16,20);arch(wood,0,28,147.4,13.6,18.4);
  arch(shadow,0,30,147.8,10,14);box(trim,0,37,148,.4,16,.3);
  frontWindow(0,50,13,18);
  // Central curved gable is tied to the facade and supported by the main wall.
  const gable=new T.Shape();gable.moveTo(-14,0);gable.lineTo(14,0);
  gable.bezierCurveTo(12,8,7,8,7,15);gable.bezierCurveTo(7,22,4,26,0,27);
  gable.bezierCurveTo(-4,26,-7,22,-7,15);gable.bezierCurveTo(-7,8,-12,8,-14,0);
  add(new T.ExtrudeGeometry(gable,{depth:2,bevelEnabled:true,bevelSegments:2,bevelSize:.35,bevelThickness:.2,curveSegments:20}),trim,0,72,145.9);
  arch(this.windows,0,78,148.25,6,9);
  // Carved scrolls trace the gable, with a recessed quatrefoil below the clock.
  const profile=gable.getPoints(24).map(v=>new T.Vector3(v.x,v.y,0));
  for(const [z,r,m] of [[148.25,.95,wood],[148.99,.64,stone]] as const){
   add(new T.TubeGeometry(new T.CatmullRomCurve3(profile),64,r,7,false),m,0,72,z);
  }
  add(new T.CircleGeometry(3.3,24),shadow,0,92.1,148.35);
  add(new T.TorusGeometry(3.4,.57,6,28),stone,0,92.1,148.85);
  for(let i=0;i<8;i++){
   const spoke=new T.BoxGeometry(.33,5.9,.33).rotateZ(i*Math.PI/8);
   add(spoke,trim,0,92.1,148.74);
  }
  for(const y of [47,75]){
   box(shadow,0,y-.95,150,19,.85,8);
   box(wood,0,y+2.35,153.5,17,3,.56);
   box(stone,0,y+4.9,154,19,.8,1.8);
   for(const side of [-1,1])balustrade(side*8.45,151,6,false,y+2.7);
   box(trim,0,y,150.5,17,1.2,8);balustrade(0,154,17,true,y+2.7);
   for(const x of [-6,6])box(stone,x,y-1.8,149.5,1.4,3.4,3);
  }
  for(const x of [-8.6,8.6]){
   box(trim,x,51,147.9,1.65,47,2.9);
   for(const y of [28.4,47,72.8])box(stone,x,y,148.2,2.7,1.2,3.4);
  }
  // Dormer boxes intersect the sloping roof, avoiding buried or floating ornaments.
  for(const x of [-34,34]){
   const faceZ=134,base=84;
   box(plaster,x,base+3,faceZ-6,10,9,12);
   const pediment=new T.Shape();pediment.moveTo(-5,0);pediment.lineTo(5,0);pediment.lineTo(0,6);pediment.closePath();
   add(new T.ExtrudeGeometry(pediment,{depth:12,bevelEnabled:false}),plaster,x,base+7.5,faceZ-12);
   for(const side of [-1,1]){
    const slope=new T.BoxGeometry(8.6,.7,14).rotateZ(-side*.84);
    add(slope,roof,x+side*2.7,base+10.7,faceZ-5.8);
   }
   arch(trim,x,base+.5,faceZ+.25,6.8,9.3);arch(this.windows,x,base+1,faceZ+.65,5.2,8);

  }
  // Two gabled attic lights on the narrow ends of the main hip.
  for(const side of [-1,1]){
   box(plaster,side*51,87,104,14,10,10);
   const pediment=new T.Shape();pediment.moveTo(-5,0);pediment.lineTo(0,6);pediment.lineTo(5,0);pediment.closePath();
   add(new T.ExtrudeGeometry(pediment,{depth:14,bevelEnabled:false}),plaster,side*44,92,104,new T.Euler(0,side*Math.PI/2,0));
   for(const k of [-1,1])add(new T.BoxGeometry(16,.8,9).rotateX(k*.84),roof,side*51,95,104+k*2.6);
   arch(wood,side*58.1,83,104,7,9,side*Math.PI/2);
   arch(this.windows,side*58.55,83.5,104,5.4,8,side*Math.PI/2);
  }
  // Garden-facing dormers project from the rear hip.
  for(const x of [-31,31]){
   box(plaster,x,88,80,9,9,13);
   arch(shadow,x,84,73.24,6,8,Math.PI);arch(this.windows,x,84.5,72.85,4.2,7,Math.PI);
   for(const sign of [-1,1]){
    const pitch=new T.BoxGeometry(7.7,.9,15).rotateZ(-sign*.78);
    add(pitch,roof,x+sign*2.55,94,79.6);
   }
   const peak=new T.Shape();peak.moveTo(-4.5,0);peak.lineTo(0,4.6);peak.lineTo(4.5,0);peak.closePath();
   add(new T.ExtrudeGeometry(peak,{depth:12,bevelEnabled:false}),plaster,x,92,73.55);
  }
  // The chimney feet penetrate the slopes; weathering bands sit above the flashed joint.
  for(const [x,z,top] of [[-40,96,107.5],[37,111,109],[-20,39,92],[44,39,85]]){
   box(stone,x,top-8,z,2.8,16,3.3);box(roof,x,top-.4,z,3.7,.8,4.1);cyl(wood,x,top+1.1,z,.92,2.4);
  }
  const hipEnds=[[-61,75,58,-39,105,104],[-61,75,150,-39,105,104],[61,75,58,39,105,104],[61,75,150,39,105,104]];
  for(const [ax,ay,az,bx,by,bz] of hipEnds){
   const start=new T.Vector3(ax,ay,az),end=new T.Vector3(bx,by,bz),line=end.clone().sub(start);
   const cap=new T.CylinderGeometry(.72,.72,line.length(),8);
   cap.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),line.normalize()));
   add(cap,roof,(ax+bx)/2,(ay+by)/2+.35,(az+bz)/2);
  }
  // A recessed double door and segmented limestone arch give the central bay depth.
  for(const x of [-2.4,2.4]){
   box(wood,x,33.7,148.1,4.4,11.3,.45);
   box(iron,x>0?1:-1,34.2,148.48,.25,1.7,.32);
  }
  for(let k=0;k<11;k++){
   const a=(k+.5)*Math.PI/11,cut=new T.BoxGeometry(2.0,1.15,.85).rotateZ(a-Math.PI/2);
   add(cut,trim,Math.cos(a)*7.25,39.2+Math.sin(a)*7.25,148.2);
  }
  // Structural tower: a continuous shaft from terrace to belfry, penetrating the roof.
  const towerX=0,towerZ=119;
  const shaft=new T.BoxGeometry(13,95,13).toNonIndexed();shaft.name='Hotel continuous tower shaft';add(shaft,plaster,towerX,74.5,towerZ);
  for(const y of [106,110,122])box(trim,towerX,y,towerZ,15,1,15);
  for(let side=0;side<4;side++){
   const angle=side*Math.PI/2,face=new T.Group();face.name='Hotel clock face';
   face.add(new T.Mesh(new T.CircleGeometry(4.4,32),stone));
   face.add(new T.Mesh(new T.TorusGeometry(4.52,.45,8,32),iron));
   for(let hour=0;hour<12;hour++){
    const a=hour*Math.PI/6,mark=new T.Mesh(new T.BoxGeometry(.39,.86,.22),iron);
    mark.position.set(Math.sin(a)*3.65,Math.cos(a)*3.65,.18);mark.rotation.z=-a;face.add(mark);
   }
   for(const [length,turn] of [[2.5,-Math.PI/3],[1.7,Math.PI/6]]){
    const hand=new T.Mesh(new T.BoxGeometry(.45,length,.2),iron);
    hand.position.set(-Math.sin(turn)*length/2,Math.cos(turn)*length/2,.35);hand.rotation.z=turn;face.add(hand);
   }
   face.position.set((towerX+Math.sin(angle)*6.6)*hotelArchitectureWidth,hotelElevation(116),towerZ+Math.cos(angle)*6.6);face.rotation.y=angle;this.root.add(face);
  }
  for(const y of [105.1,121.2])box(iron,0,y,119,15,.7,15);
  for(const x of [-5.9,5.9])for(const z of [113,125])box(stone,x,114,z,1.7,13,1.75);
  cyl(trim,0,123,119,7.7,1.4,7.7,16);
  for(let i=0;i<8;i++){const a=i*Math.PI/4;cyl(trim,Math.cos(a)*5.3,127.5,119+Math.sin(a)*5.3,.55,8);}
  // Visible bell and arched lintels connect the open lantern columns to the dome.
  cyl(iron,0,126,119,1.25,3,2.65,16);
  for(let i=0;i<8;i++){
   const a=(i+.5)*Math.PI/4;
   const archRib=new T.TorusGeometry(1.97,.28,5,12,Math.PI);
   archRib.rotateY(a);add(archRib,trim,Math.sin(a)*4.9,129.2,119+Math.cos(a)*4.9);
  }
  cyl(trim,0,131.5,119,7.7,1,7.7,16);
  add(new T.SphereGeometry(7.3,24,16,0,Math.PI*2,0,Math.PI/2),copper,0,132,119);
  cyl(iron,0,132,119,8,.8,8,24);
  for(let j=0;j<8;j++){
   const rib=new T.TorusGeometry(7.35,.21,5,16,Math.PI/2).rotateY(j*Math.PI/4);
   add(rib,iron,0,132,119);
  }
  cyl(iron,0,142,119,.32,8);add(new T.SphereGeometry(1.46,12,8),copper,0,141.4,119);
  add(new T.ConeGeometry(.84,3,8),iron,0,146,119);
  this.beacon.root.position.set(0,hotelElevation(127.5),119);this.beacon.root.scale.setScalar(.30);this.root.add(this.beacon.root);

  architecture=false;
  // Front terrace is intimate: two striped parasols, cafe tables, lawns and climbing vines.
  const awnings=[mat(0xce6845),mat(0x76a8ab)],ivory=mat(0xf0e6c7);
  for(const [x,z,k]of[[-20,172,0],[30,174,1]]){cyl(wood,x,29.5,z,.4,4);cyl(trim,x,30,z,3,.5);cyl(wood,x,33,z,.12,9);for(let j=0;j<12;j++){const g=new T.ConeGeometry(6,2.4,1,1,true,j/12*Math.PI*2,Math.PI/6);add(g,j%2?ivory:awnings[k],x,37.3,z);}for(const side of[-1,1])box(wood,x+side*4.7,29,z,1.8,2.5,1.8);}
  box(lawn,-85,27.3,141,24,.5,48);box(lawn,85,27.3,144,23,.5,45);
  // Rear garden is a dense, irregular botanical composition, with linked paths and planted edges.
  // Inset garden floor follows the stepped sea-wall outline, leaving a pale coping walk.
  const gardenShape=new T.Shape();
  const gardenRim=[[-88,-183],[78,-183],[92,-147],[108,-105],[96,-62],[100,-30],[86,-5],[-89,-5],[-104,-30],[-88,-58],[-96,-110]];
  gardenRim.forEach(([x,z],i)=>i?gardenShape.lineTo(x,-z):gardenShape.moveTo(x,-z));gardenShape.closePath();
  const gardenFloor=new T.ShapeGeometry(gardenShape);gardenFloor.rotateX(-Math.PI/2);add(gardenFloor,lawn,0,27.35,0);
  const pathSamples:T.Vector3[]=[];
  const gardenPath=(points:number[][],width=5)=>{
   const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,27.6,z)));
   pathSamples.push(...curve.getPoints(64));
   const verts:number[]=[];
   for(let i=0;i<64;i++){
    const a=curve.getPoint(i/64),b=curve.getPoint((i+1)/64),n=new T.Vector3(b.z-a.z,0,a.x-b.x).normalize().multiplyScalar(width/2);
    const corners=[a.clone().add(n),a.clone().sub(n),b.clone().add(n),b.clone().sub(n)];
    for(const k of [0,1,2,1,3,2])verts.push(...corners[k].toArray());
   }
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.computeVertexNormals();add(geo,trim);
  };
  gardenPath([[14,-5],[0,-24],[-28,-59],[8,-94],[32,-132],[8,-175]],6);
  gardenPath([[-92,-150],[-55,-135],[0,-118],[55,-104],[94,-125]]);
  gardenPath([[-28,-59],[-73,-76],[-75,-125],[-55,-163],[-19,-155],[8,-175]],5.4);
  gardenPath([[55,-104],[69,-134],[48,-156],[8,-175]],4.6);
  gardenPath([[0,-24],[59,-54],[74,-77],[55,-104]]);

  const bush=(x:number,z:number,r:number,m:T.Material,y=28)=>{const g=foliateCrown(Math.abs(Math.round(x+z))%5,12);g.scale(r,1.1+r*.45,r*.85);add(g,m,x,y,z);};
  // Parterres flank the axial walk, with a clear route out to the pergola.
  for(const [x,z] of [[-37,-26],[58,-19]]){
   box(stone,x,27.86,z,33,1.05,15);
   box(lawn,x,28.42,z,30,.38,12);
   for(let i=-4;i<=4;i++){
    for(const k of [-1,1])bush(x+i*3.35,z+k*5,1.95,foliage[1],29);
    bush(x+i*3.2,z,2.1,flowers[x<0?1:3],29.4);
   }
  }
  for(let i=0;i<255;i++){
   const x=(rng()-.5)*190,z=-177+rng()*121;if(pathSamples.some(p=>Math.hypot(p.x-x,p.z-z)<7))continue;
   if(!insideHotel(hotelGardenX(x*hotelWidthScale,z),z))continue;
   const edge=Math.abs(x)>77||z< -148||z> -77;const r=2.3+rng()*3.6;bush(x,z,r,foliage[i%foliage.length],28+r*.2);
   if(edge||i%3===0)for(let j=0;j<3;j++)bush(x+(rng()-.5)*r*1.7,z+(rng()-.5)*r*1.7,1.9+rng()*1.8,flowers[(Math.floor((z+180)/29)+Math.floor((x+110)/43)+j%2)%flowers.length],30+r*.5+rng());
  }
  // Natural flowering trees: uneven crowns and a shaded rear grove, no evenly spaced orchard rows.
  const tree=(x:number,z:number,h:number,bloom=false)=>{
   cyl(wood,x,27+h*.32,z,.46,h*.66,.88,8);
   for(let j=0;j<8;j++){
    const a=rng()*6.28,r=rng()*6,g=foliateCrown(j%6,8);
    g.scale(3+rng()*3.7,2.5+rng()*3.5,3+rng()*3.7);
    const leaf=foliage[Math.floor(rng()*foliage.length)];
    const top=new T.Vector3(x+Math.cos(a)*r,27+h-4+rng()*5,z+Math.sin(a)*r);
    const base=new T.Vector3(x,27+h*(.39+.025*j),z),axis=top.clone().sub(base);
    const centre=base.lerp(top,.5);
    add(new T.CylinderGeometry(.13,.36,axis.length(),6),wood,centre.x,centre.y,centre.z,
     new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize())));
    add(g,leaf,top.x,top.y,top.z);
    if(bloom&&j%3===0){
     const petals=foliateCrown(j%5,5);petals.scale(2.4,1.3,2.25);
     add(petals,flowers[j%flowers.length],top.x,top.y+2.7,top.z);
    }
   }
  };
  for(const [cx,cz] of [[-62,-145],[55,-90],[70,-154],[-78,-66]]){
   for(let j=0;j<6;j++){
    const angle=rng()*Math.PI*2, radius=Math.sqrt(rng())*28;
    const x=cx+Math.cos(angle)*radius,z=cz+Math.sin(angle)*radius;
    if(insideHotel(hotelGardenX(x*hotelWidthScale,z),z)&&!pathSamples.some(p=>Math.hypot(p.x-x,p.z-z)<9)) tree(x,z,12+rng()*15,j%4===0);
   }
  }
  const sites=[[-88,-155],[-59,-162],[-29,-152],[22,-162],[68,-151],[94,-131],[-91,-111],[-72,-81],[-101,-40],[91,-70],[-96,35],[91,40],[-86,114],[82,115],[-85,158],[75,163]];
  sites.forEach(([x,z],i)=>tree(x+(rng()-.5)*8,z+(rng()-.5)*8,13+rng()*13,i%4===0));
  // Broad crowns interlock along the back wall; the middle stays open around the walks.
  for(const [x,z,r] of [[-69,-164,12],[-39,-168,10],[17,-164,13],[57,-159,11],[75,-111,10],
   [-79,-105,12],[-83,-81,9],[80,-77,10],[-79,-27,11],[76,5,10],[-91,134,11],[84,131,12]]){
   cyl(wood,x,33,z,.75,12,1.25,8);
   for(let j=0;j<4;j++){
    const a=j*2.4+x*.16,g=foliateCrown(j+1,9);g.scale(r*.91,r*(j===0?.90:.65),r);
    add(g,foliage[(j+Math.abs(x))%5],x+Math.cos(a)*r*.46,40+(j===0?4:Math.sin(a)*2),z+Math.sin(a)*r*.42);
   }
  }
  // Tall cypresses frame the roof and extend through the side garden, like the reference silhouette.
  for(const [x,z,h]of[[-101,136,91],[-86,151,70],[-110,109,64],[-82,59,76],[103,73,126],[-99,16,94],[107,45,74],[93,13,65],[-61,-28,68],[65,-61,79],[-65,-87,58],[57,-136,66],[-79,-145,43],[34,-155,48]]){
   // Position at the edge of the narrowed strip, clear of the unscaled facade.
   const px=z>0?Math.sign(x)*Math.max(Math.abs(x),92):x;
   cyl(wood,px,27+h*.075,z,.45,h*.15,.75,7);
   const crown=cypressCrown();
   const family=Math.abs(Math.round(x*13+z*7))%6;
   const width=[.84,1.15,.97,1.08,.91,1.04][family],lean=[-.38,.21,-.17,.07,.35,-.22][family];
   const contour=(y:number)=>width*(1+(.5-y)*(.16*family-.35));
   const points=crown.attributes.position;
   for(let i=0;i<points.count;i++){
    const y=points.getY(i),r=contour(y);
    points.setXYZ(i,points.getX(i)*r+lean*y*y,y,points.getZ(i)*r);
   }
   crown.computeVertexNormals();
   crown.scale(6.1+h*.033,h*.95,5.6+h*.027).rotateY(x*.37);add(crown,foliage[0],px,27+h*.065,z);
   // Upright branch sprays interrupt the outline while keeping the pointed leader.
   const branches=random(7281+x*13+z);
   for(let j=0;j<23;j++){
    const level=.06+.77*j/23,angle=j*2.4+branches()*.56;
    const spread=Math.sin(Math.PI*Math.pow(level,.69))*(7+h*.03)*contour(level);
    const radius=(2.25+branches()*1.45)*(1-level*.55);
    const spray=cypressCrown(6);
    spray.scale(radius,h*(.085+.072*branches()),radius*.83);
    spray.rotateZ(-.055-branches()*.08).rotateY(-angle);
    add(spray,foliage[[0,1,4][j%3]],px+Math.cos(x*.37)*lean*level*level*(6.1+h*.033)+Math.cos(angle)*spread*.77,27+h*(.065+.95*level),z-Math.sin(x*.37)*lean*level*level*(6.1+h*.033)+Math.sin(angle)*spread*.72);
   }

  }
  // Windward shrubs frame the facade and spill over the parapet.
  const border=random(592);
  for(const side of [-1,1]){
   for(let j=0;j<21;j++){
    const x=side*(73+border()*31),z=120+border()*44;
    if(side>0&&x>98&&z<129)continue;
    const r=6+border()*8;
    bush(x,z,r,foliage[j%5],28+r*.38);
   }
   for(let j=0;j<13;j++){
    const x=side*(46+border()*52);
    bush(x,187+border()*3,4+border()*6,foliage[j%5],28.3);
   }
  }
  // Overlapping tree groups on the sheltered side of the entrance.
  const grove=random(7512);
  for(const [cx,cz,h] of [[-56,164,20],[-82,148,16],[81,143,17],[-81,9,15],[85,-35,12],[43,-165,13]]){
   cyl(wood,cx,27+h*.33,cz,.5,h*.69,1,7);
   for(let i=0;i<7;i++){
    const a=i*2.4,r=i===0?0:grove()*7+3;
    const g=foliateCrown(i%5,9);
    g.scale(6+grove()*4,5+grove()*4,6+grove()*3);
    add(g,foliage[[1,2,4,2,1,3,4][i]],cx+r*Math.cos(a),27+h-r*.54,cz+r*Math.sin(a));
   }
  }
  // Side borders, ivy spilling over wall copings and a private garden pavilion.
  for(let i=0;i<140;i++){const side=i%2?1:-1,z=-171+rng()*340,x=side*(z< -45?94+rng()*5:108+rng()*7);bush(x,z,2+rng()*3,foliage[i%foliage.length],28);if(i%2===0)bush(x,z,1+rng(),flowers[i%flowers.length],31);}
  // Rooted fans follow the actual wall tangent. Keep the gate and stair clear.
  const ivy=random(2159);
  for(let i=0;i<outline.length;i++){
   const [ax,az]=outline[i],[bx,bz]=outline[(i+1)%outline.length];
   const length=Math.hypot(bx-ax,bz-az),dx=(bx-ax)/length,dz=(bz-az)/length;
   const front=az===190&&bz===190;
   const patches=front?[[.18,21,10],[.37,12,5],[.69,21,12],[.89,9,6]]:
    Array.from({length:Math.floor(length/48)},(_,j)=>[(j+.28+ivy()*.4)/Math.floor(length/48),8+ivy()*10,6+ivy()*9]);
   for(const [t,width,drop] of patches){
    const mat:number[]=[];
    let previous:number[]|undefined;
    const vertex=(u:number,h:number,reach:number)=>[ax+dx*u+dz*reach,h,az+dz*u-dx*reach];
    for(let offset=-width;offset<=width;offset+=1.6+ivy()*.91){
     const along=t*length+offset;
     if(along<2||along>length-2)continue;
     const x=ax+dx*along,z=az+dz*along;
     if(front&&Math.abs(x-45)<12||x>120&&z>87){previous=undefined;continue;}
     const lengthDown=drop*(1-Math.abs(offset/width)*.78)*(.56+.44*ivy());
     // Lace the tendrils together below the parapet, with an uneven hem.
     const strip=[...vertex(along,28.8,.8),...vertex(along,28.55-lengthDown*.88,.94+ivy()*.46)];
     if(previous)mat.push(...previous.slice(0,3),...strip,...previous.slice(0,3),...strip.slice(3),...previous.slice(3));
     previous=strip;
     const tone=1+Math.floor(ivy()*2);
     for(let k=0;k<=lengthDown;k+=1.15+ivy()*.68){
      const u=k/lengthDown,spread=(1-u*.74)*(2+ivy()*1.3);
      const sway=Math.sin(k*.54+t*16+offset*.28)*1.06,reach=1.08+ivy()*.62;
      const tuft=new T.IcosahedronGeometry(1,0);
      tuft.scale(spread,1.56+ivy()*.61,.72+.46*(1-u)).rotateY(-Math.atan2(dz,dx));
      const xx=x+dx*sway+dz*reach,zz=z+dz*sway-dx*reach;
      add(tuft,foliage[ivy()<.7?tone:4],xx,28.55-k,zz);
      if(ivy()<.09&&u<.76)add(new T.IcosahedronGeometry(.54,0),flowers[i%2?1:0],xx+dz*1.45,28.8-k,zz-dx*1.45);
     }
    }
    if(mat.length){
     const backing=new T.BufferGeometry();
     backing.setAttribute('position',new T.Float32BufferAttribute(mat,3));
     add(backing,foliage[1]);
    }
   }
  }
  architecture=true;
  // A climbing vine branches across the left string course below the shutters.
  for(const [origin,height,reach] of [[-52,26,33],[52,14,-8]]){
   for(let j=0;j<height+Math.abs(reach);j++){
    const x=origin+Math.sign(reach)*Math.max(0,j-height)+Math.sin(j*.44);
    const y=28+Math.min(j,height)+Math.sin(j*.41)*.72;
    const leaves=new T.IcosahedronGeometry(1,0);
    leaves.scale(1.6+ivy(),1.4+ivy(),1.1);
    add(leaves,foliage[1+Math.floor(ivy()*2)],x,y,147.64);
    if(j>height&&ivy()<.28)for(let k=1;k<2+ivy()*5;k++)
     add(new T.IcosahedronGeometry(1.16,0),foliage[1],x+.5*Math.sin(k),y-k,147.53);
   }
  }
  architecture=false;
  cyl(trim,-65,28,-114,9,1.4,9,8);for(let i=0;i<8;i++){const a=i*Math.PI/4;cyl(trim,-65+Math.cos(a)*7,33,-114+Math.sin(a)*7,.35,9);}add(new T.ConeGeometry(11,8,8),roof,-65,40,-114);
  cyl(stone,0,28,-118,8,1.2);cyl(water,0,28.7,-118,7,.2);cyl(trim,0,30,-118,.7,2.6);cyl(trim,0,31.5,-118,3,.5);
  // Baked radial falloff lights the paving without a real-time light per lantern.
  const size=64, texels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=(y*size+x)*4, radius=Math.hypot((x+.5)/32-1,(y+.5)/32-1);
   texels.set([255,255,255,Math.round(255*Math.max(0,1-radius)**2)],i);
  }
  const glow=new T.DataTexture(texels,size,size);glow.magFilter=T.LinearFilter;glow.needsUpdate=true;this.lightPools.map=glow;
  for(const [x,z] of [[-4,-162],[4,-138],[-4,-98],[4,-74],[-75,-114],[-38,-122],[40,-114],[76,-122],[-18,168],[25,168],[-94,135],[94,135],[-94,84],[94,84],[-94,28],[94,28],[-38,-8],[38,-8]]){
   cyl(iron,x,30,z,.28,5);cyl(this.lanterns,x,33,z,.85,1.7,.65,8);
   add(new T.ConeGeometry(1.15,.8,8),iron,x,34.3,z);
   const pool=new T.Mesh(new T.PlaneGeometry(22,22),this.lightPools);pool.rotation.x=-Math.PI/2;pool.position.set(hotelGardenX(x*hotelWidthScale,z),hotelElevation(27.8),z);this.root.add(pool);
  }
  // Italian seafront details use the same terrace coordinates, elevation and material batches.
  const terracotta=mat(0xad5e3c),potRim=mat(0xc57b4f),soil=mat(0x51412c),lemon=mat(0xe6be44,.52),vineLeaf=mat(0x55713a),bougainvillea=mat(0xba6887),ceramic=mat(0x71999a,.58);
  for(const [x,z] of [[-78,168],[78,168],[-78,184],[78,184],[30,-22],[61,-70]]){
   cyl(terracotta,x,28.5,z,2.4,2.9,1.7,12);cyl(potRim,x,29.8,z,2.55,.45,2.55,12);cyl(soil,x,29.95,z,2.20,.12,2.20,12);
   cyl(wood,x,32.2,z,.26,4.6,.42,7);
   const crown=new T.IcosahedronGeometry(1,1);crown.scale(3.4,3.8,3);add(crown,vineLeaf,x,35,z);
   for(let j=0;j<8;j++){const a=j*Math.PI/4;const fruit=new T.SphereGeometry(.48,7,5);fruit.scale(.72,1.1,.72);add(fruit,lemon,x+Math.cos(a)*2.8,34.8+Math.sin(a*2)*1.2,z+Math.sin(a)*2.5);}
  }
  for(const [x,z] of [[-61,180],[62,180]]){
   cyl(iron,x,28.6,z,.22,3.0,.30,8);cyl(trim,x,30.25,z,2.7,.35,2.7,20);cyl(ceramic,x,30.46,z,2.4,.08,2.4,20);
   for(const angle of[0,Math.PI*.66,Math.PI*1.33]){const xx=x+Math.cos(angle)*4.2,zz=z+Math.sin(angle)*4.2;cyl(wood,xx,28.1,zz,1.15,.25,1.15,12);for(const dx of[-.70,.70])box(iron,xx+dx,27.65,zz,.12,1.3,.12);box(iron,xx,29.2,zz+1,2.2,2.2,.13);}
   for(const dx of[-.8,.8]){cyl(trim,x+dx,30.65,z,.28,.34,.28,10);cyl(wood,x+dx,30.84,z,.20,.04,.20,10);}
  }
  // A vine-covered pergola straddles the existing garden walk behind the cross-wing.
  const px=46,pz=-49;
  for(const x of[px-9,px+9])for(const z of[pz-13,pz+13]){cyl(trim,x,27.4,z,1.0,.6,1.1,10);box(wood,x,30.8,z,.55,7.5,.55);cyl(terracotta,x,28.1,z,1.45,1.6,1.15,10);}
  for(const x of[px-9,px+9])box(wood,x,34.7,pz,.7,.65,29);
  for(let i=0;i<12;i++)box(wood,px,35,pz-14+i*2.55,21,.35,.3);
  for(let i=0;i<20;i++){const x=px+(rng()-.5)*19,z=pz+(rng()-.5)*27,g=new T.IcosahedronGeometry(1,0);g.scale(2.1,.55,2.6);add(g,vineLeaf,x,35.5,z);if(i%3===0){const flower=new T.IcosahedronGeometry(1,0);flower.scale(1.4,.55,1.1);add(flower,bougainvillea,x,35.9,z);}}
  for(const z of[pz-7,pz+7]){box(wood,px,28.6,z,10,.4,2.2);for(const x of[px-4,px+4])box(iron,x,27.85,z,.25,1.5,1.5);}
  for(let i=0;i<9;i++){const z=pz-12+i*3;add(new T.SphereGeometry(.26,7,5),this.lanterns,px,34.15-Math.sin(i/8*Math.PI)*.8,z);}
  // A modest tricolour at the working jetty, with a softly curved cloth silhouette.
  cyl(iron,-128,14.95,198,.18,18,.28,8);add(new T.SphereGeometry(.32,8,6),trim,-128,24.1,198);
  const flagHem=23-12*hotelWidthScale/1.5/(hotelElevation(20)-hotelElevation(19));
  const flagPositions:number[]=[],flagColors:number[]=[],flagPalette=[new T.Color(0x347953),new T.Color(0xece6d5),new T.Color(0xba4e40)];
  for(let stripe=0;stripe<3;stripe++)for(let j=0;j<6;j++){
   const x0=-128+stripe*4+j*4/6,x1=x0+4/6,cloth=(x:number,y:number)=>[x,y,198+Math.sin((x+128)*.45)*.7];
   for(const [x,y] of[[x0,23],[x0,flagHem],[x1,23],[x1,23],[x0,flagHem],[x1,flagHem]]){flagPositions.push(...cloth(x,y));flagColors.push(...flagPalette[stripe].toArray());}
  }
  const flag=new T.BufferGeometry();flag.setAttribute('position',new T.Float32BufferAttribute(flagPositions,3));flag.setAttribute('color',new T.Float32BufferAttribute(flagColors,3));flag.computeVertexNormals();flag.name='Hotel / Italian tricolour at jetty';add(flag,new T.MeshStandardMaterial({vertexColors:true,roughness:.9,side:T.DoubleSide}));
  const paving=new T.BoxGeometry(22,.35,30);paving.name='Hotel / vine pergola garden paving';add(paving,trim,px,27.35,pz);
  // Brass wall lantern brackets and a discreet ceramic sign frame the entrance.
  for(const x of[-11,11]){box(iron,x,35,148.8,.35,.35,3.5);cyl(this.lanterns,x,34.4,150.1,.7,1.9,.65,8);add(new T.ConeGeometry(1.0,.8,8),copper,x,35.75,150.1);}
  box(wood,-46,29.3,184,4.3,4.2,.3);box(trim,-46,29.3,184.2,3.8,3.7,.12);
  // A small plaque above the quay door leaves the limestone face visible.
  const oval=new T.CircleGeometry(1,40);oval.scale(8,2.3,1);add(oval,trim,45,13.9,191.1);
  // Keep the skyline at long range without drawing thousands of flowers
  // and cypress sprays smaller than a pixel. Reuse the actual crown bounds.
  const proxyPositions:number[]=[],proxyTints:number[]=[];
  const shell=new T.IcosahedronGeometry(1,0),vertex=shell.attributes.position;
  const centre=new T.Vector3(),extent=new T.Vector3();
  const bake=courtyardBake(batches,[stone,trim,plaster,roof,wood,iron,lawn,shutters,wallStone]);
  for(const [material,parts]of batches){
   const m=material as T.MeshStandardMaterial,petals=flowers.includes(m);
   const greenery=foliage.includes(m);
   if(greenery)for(const part of parts){
    part.computeBoundingBox();part.boundingBox!.getCenter(centre);part.boundingBox!.getSize(extent);
    if(part.boundingBox!.max.y>hotelElevation(27)&&part.boundingBox!.min.y<hotelElevation(54)){
     terrace.plant(centre.x,centre.z,Math.max(extent.x,extent.z)*.85+1.7,centre.y>hotelElevation(42));
    }
    if(Math.max(extent.x,extent.y,extent.z)<4.4)continue;
    extent.multiplyScalar(.57);
    for(let i=0;i<vertex.count;i++){
     const y=vertex.getY(i);
     proxyPositions.push(centre.x+vertex.getX(i)*extent.x,centre.y+y*extent.y,centre.z+vertex.getZ(i)*extent.z);
     const shade=.93+.17*y;
     proxyTints.push(m.color.r*shade,m.color.g*shade,m.color.b*shade);
    }
   }
   const geometry=mergeGeometries(parts,false)!;parts.forEach(g=>g.dispose());
   bake(geometry,m);
   indexStaticSurface(geometry);
   const mesh=new T.Mesh(geometry,material);mesh.castShadow=!petals;mesh.receiveShadow=true;
   this.root.add(mesh);
   if(greenery||petals)this.fineGarden.push(mesh);
  }
  shell.dispose();
  const silhouette=new T.BufferGeometry();
  silhouette.setAttribute('position',new T.Float32BufferAttribute(proxyPositions,3));
  silhouette.setAttribute('color',new T.Float32BufferAttribute(proxyTints,3));silhouette.computeVertexNormals();
  const crown=new T.Mesh(silhouette,new T.MeshStandardMaterial({vertexColors:true,roughness:1}));
  crown.material.userData.leafy=true;
  this.distantGarden.name='Hotel / distant canopy';this.distantGarden.add(crown);
  this.root.add(this.distantGarden);this.setDetail(true);
  if(typeof document!=='undefined'){
   const cafe=document.createElement('canvas');cafe.width=384;cafe.height=320;const cc=cafe.getContext('2d')!;cc.fillStyle='#eee3c8';cc.fillRect(0,0,384,320);cc.fillStyle='#46564c';cc.textAlign='center';cc.font='italic 46px Georgia';cc.fillText('Caffè',192,110);cc.fillText('Adriano',192,173);cc.font='23px Georgia';cc.fillText('espresso · limonata',192,246);const cafeTexture=new T.CanvasTexture(cafe);cafeTexture.colorSpace=T.SRGBColorSpace;const cafeSign=new T.Mesh(new T.PlaneGeometry(3.65*hotelWidthScale,3.55*.90),new T.MeshStandardMaterial({map:cafeTexture,roughness:.85}));cafeSign.name='Hotel / Caffè Adriano terrace menu';cafeSign.position.set(-46*hotelWidthScale,hotelElevation(29.3),184.31);this.root.add(cafeSign);
   const canvas=document.createElement('canvas');canvas.width=512;canvas.height=192;const ctx=canvas.getContext('2d')!;ctx.clearRect(0,0,512,192);ctx.fillStyle='#594732';ctx.font='italic 58px Georgia';ctx.textAlign='center';ctx.fillText('Hotel',256,79);ctx.fillText('Adriano',256,141);const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;const sign=new T.Mesh(new T.PlaneGeometry(15*hotelWidthScale,hotelElevation(16)-hotelElevation(12)),new T.MeshStandardMaterial({map:texture,transparent:true,depthWrite:false,roughness:.85}));sign.position.set(45*hotelWidthScale,hotelElevation(13.9),191.16);this.root.add(sign);
  }
  this.root.updateMatrixWorld(true);
  this.windowSpill=new HotelLightVolume(lamps,this.root.matrixWorld);
  for(const material of [stone,trim,plaster,roof,wood,iron,lawn,shutters,wallStone])this.windowSpill.illuminate(material);
  stone.addEventListener('dispose',()=>this.windowSpill.dispose());
  const bounds=(x:number,y:number,z:number,w:number,h:number,l:number)=>blockers.push(new T.Box3(
   new T.Vector3(x-w/2,hotelElevation(y-h/2),z-l/2),
   new T.Vector3(x+w/2,hotelElevation(y+h/2),z+l/2),
  ).applyMatrix4(this.root.matrixWorld));
  for(let z=-187;z<190;z+=6){let min=125,max=-125;for(let x=-125;x<=125;x++)if(insideHotel(x*hotelWidthScale,z)){min=Math.min(min,x);max=Math.max(max,x);}if(max>min)bounds((min+max)/2*hotelWidthScale,10,z,(max-min)*hotelWidthScale,34,6);}bounds(0,67,104,122*hotelArchitectureWidth,80,92);bounds(12*hotelArchitectureWidth,59,42,98*hotelArchitectureWidth,64,56);bounds(0,87.25,119,16*hotelArchitectureWidth,120.5,16);bounds(111*hotelWidthScale,39.5,103,27*hotelWidthScale,25,32);bounds(129*hotelWidthScale,16,156,6*hotelWidthScale,23,78);bounds(46*hotelWidthScale,31,-49,22*hotelWidthScale,8,30);bounds(-128*hotelWidthScale,14.95,198,.6*hotelWidthScale,18,.6);
 }
 setNightness(n:number,dt=0,hour=12,humidity=.25){const busy=hour>=18&&hour<23;this.nightBoats.visible=busy||n>.15;this.nightBoats.children.forEach((boat,index)=>{boat.visible=busy||index<3;});this.beacon.update(dt,n,humidity);const dusk=T.MathUtils.smoothstep(n,.15,.8);this.windowSpill.dusk.value=dusk;this.windows.emissiveIntensity=dusk*1.03;this.lanterns.emissiveIntensity=dusk*2.65;this.lightPools.opacity=dusk*.51;}
}
/** Warm uneven limestone blocks, filtered with mipmaps to avoid subpixel masonry shimmer. */
function stoneTexture(){const size=512,pixels=new Uint8Array(size*size*4),rng=random(1903),blocks=Array.from({length:128},()=>rng());for(let y=0;y<size;y++)for(let x=0;x<size;x++){const wy=y+1.1*Math.sin(x*Math.PI/64)+.55*Math.cos(x*Math.PI/16),row=Math.floor(wy/32),xx=(x+(row%2)*32+7*Math.sin(row*1.9)+1.3*Math.sin(y*Math.PI/32)+size)%size,col=Math.floor(xx/64),mortar=xx%64<1.8||(wy+size)%32<1.5;const grain=(rng()-.5)*.045,shade=(blocks[(row*8+col+128)%128]-.5)*.16+grain+.035*Math.sin(x*.025+y*.014),i=(y*size+x)*4;const base=mortar?[.58,.55,.47]:[.83+shade,.78+shade,.66+shade];for(let k=0;k<3;k++)pixels[i+k]=Math.round(T.MathUtils.clamp(base[k],0,1)*255);pixels[i+3]=255;}const t=new T.DataTexture(pixels,size,size,T.RGBAFormat);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;return t;}

function roofTexture(){
 const size=512,pixels=new Uint8Array(size*size*4),rng=random(81);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const row=Math.floor(y/32),col=Math.floor((x+(row%2)*8)/16),seam=y%32<2;
  const wave=Math.sin(((x+(row%2)*8)%16)/16*Math.PI),variation=Math.sin(col*9.7+row*3.1)*.06;
  const shade=(seam?-.15:wave*.1)+variation+(rng()-.5)*.035,i=(y*size+x)*4;
  pixels[i]=Math.max(0,Math.min(255,(.65+shade)*255));pixels[i+1]=Math.max(0,(.30+shade*.7)*255);pixels[i+2]=Math.max(0,(.16+shade*.45)*255);pixels[i+3]=255;
 }
 const texture=new T.DataTexture(pixels,size,size);texture.colorSpace=T.SRGBColorSpace;
 texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;return texture;
}
