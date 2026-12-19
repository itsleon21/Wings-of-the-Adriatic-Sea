import * as T from 'three';
import {shipHulls} from './HullContact.ts';
import {marineWindDirection} from './MarineWind.ts';
export const offshoreVesselScale=1.25;
export const docksideVesselScale=1.18;
export type VesselKind='ferry'|'fishing'|'sailing';
const sailRigs=new WeakMap<T.Group,{sheet:T.Group;canvas:T.Object3D[];nightLight:T.IUniform<number>}>();

export function setVesselPose(root:T.Group,point:{x:number;z:number},water:{height:number;dx:number;dz:number},bearing:number,dt?:number,turnRate=.26){
 let heading=bearing;
 if(dt!==undefined){
  const current=root.rotation.y,delta=bearing-current;
  const turn=Math.atan2(Math.sin(delta),Math.cos(delta))*(-Math.expm1(-dt*1.55));
  heading=current+T.MathUtils.clamp(turn,-turnRate*dt,turnRate*dt);
 }
 // A displacement hull averages short waves. Keep heave faster than
 // attitude, with more inertia for deeper, larger vessels.
 const draft=root.userData.hullContact.draft*root.scale.x;
 const response=1/(1+.75*draft);
 const c=Math.cos(heading),s=Math.sin(heading);
 const pitch=-.055*Math.tanh((water.dx*s+water.dz*c)*response/.055);
 const roll=.075*Math.tanh((water.dx*c-water.dz*s)*response/.075);
 const follow=(a:number,b:number,tau:number)=>dt===undefined||dt>2?b:T.MathUtils.lerp(a,b,-Math.expm1(-dt/tau));
 const heave=follow(root.position.y,water.height,.095+.035*draft);
 root.position.set(point.x,T.MathUtils.clamp(heave,water.height-.14,water.height+.14),point.z);
 root.rotation.set(follow(root.rotation.x,pitch,.47+.20*draft),heading,follow(root.rotation.z,roll,.38+.17*draft),'YXZ');
}

export function setVesselSailNightness(root:T.Group,nightness:number){
 const rig=sailRigs.get(root);
 if(rig)rig.nightLight.value=T.MathUtils.lerp(1,.20,T.MathUtils.smoothstep(nightness,.18,.96));
}

export function trimVesselSails(root:T.Group,wind:number,speed:number,dt:number,underway:boolean){
 const rig=sailRigs.get(root);if(!rig)return;
 for(const panel of rig.canvas)panel.visible=underway;
 const yaw=root.rotation.y;
 const side=(Math.cos(yaw)*marineWindDirection.x-Math.sin(yaw)*marineWindDirection.z)*wind;
 const aft=(Math.sin(yaw)*marineWindDirection.x+Math.cos(yaw)*marineWindDirection.z)*wind+speed;
 const target=underway?Math.atan2(side,Math.abs(aft)+.8)*.46:0;
 rig.sheet.rotation.y=T.MathUtils.lerp(rig.sheet.rotation.y,target,dt>0?1-Math.exp(-dt*2):1);
}
/** Closed, flared displacement hull with a pointed bow and transom, rather than a scaled sphere. */
export function buildVessel(kind:VesselKind,variant:number,lamps:T.Material,offshoreFishingDetail=false){
 const root=new T.Group(),sailing=kind==='sailing',ferry=kind==='ferry',length=ferry?10:7,beam=ferry?3.3:2.5;
 const detailed=kind==='fishing'&&offshoreFishingDetail;
 const paint=new T.MeshPhysicalMaterial({color:[0x294b50,0x355969,0x7d382d,0xddd5bd,0x536858][variant%5],roughness:.38,metalness:.12,clearcoat:.4,clearcoatRoughness:.25});
 paint.userData.hullPaint=true;
 const cream=new T.MeshStandardMaterial({color:0xe5dec9,roughness:.7}),wood=new T.MeshStandardMaterial({color:0x936a43,roughness:.68}),dark=new T.MeshStandardMaterial({color:0x283432,roughness:.48,metalness:.55}),glass=new T.MeshPhysicalMaterial({color:0x31565b,roughness:.16,metalness:.22,clearcoat:.8});
 const add=(geo:T.BufferGeometry,m:T.Material,x=0,y=0,z=0)=>{const mesh=new T.Mesh(geo,m);mesh.position.set(x,y,z);mesh.castShadow=!(m instanceof T.MeshBasicMaterial);mesh.receiveShadow=true;if(m instanceof T.MeshStandardMaterial)m.userData.vesselSurface=true;root.add(mesh);return mesh;};
 const beamAt=(t:number)=>beam*Math.pow(Math.max(0,1-Math.pow((t-.53)/.53,2)),.48)*(t>.88?1-(t-.88)*.85:1);
 const yAt=(t:number)=>1.35+Math.pow(Math.abs(t-.52)*2,3)*.5;
 const verts:number[]=[],indices:number[]=[],count=24;
 for(let i=0;i<=count;i++){const t=i/count,w=Math.max(.015,beamAt(t)),z=(t*2-1)*length,top=yAt(t);for(const [x,y] of [[-w,top],[-w*.92,.25],[-w*.56,-.85],[0,-1.15],[w*.56,-.85],[w*.92,.25],[w,top]])verts.push(x,y,z);}
 for(let i=0;i<count;i++)for(let j=0;j<6;j++){const a=i*7+j;indices.push(a,a+1,a+7,a+1,a+8,a+7);}
 for(const end of[0,count]){const start=end*7;for(let j=1;j<6;j++)indices.push(...(end===0?[start,start+j+1,start+j]:[start,start+j,start+j+1]));}
 const hull=new T.BufferGeometry();hull.setAttribute('position',new T.Float32BufferAttribute(verts,3));hull.setIndex(indices);hull.computeVertexNormals();add(hull,paint).name='Flared planked hull / pointed bow and keel';
 const outline:T.Vector3[]=[];for(let i=0;i<=count;i++){const t=i/count;outline.push(new T.Vector3(-Math.max(.015,beamAt(t)),yAt(t)+.04,(t*2-1)*length));}for(let i=count;i>=0;i--){const t=i/count;outline.push(new T.Vector3(Math.max(.015,beamAt(t)),yAt(t)+.04,(t*2-1)*length));}
 // Deck is inset below the gunwale, with individual teak seams.
 const shape=new T.Shape(outline.map(p=>new T.Vector2(p.x,-p.z)));const deck=new T.ShapeGeometry(shape);deck.rotateX(-Math.PI/2);
 if(detailed)deck.scale(.95,1,.99);
 add(deck,wood,0,1.35,0).name='Inset teak deck';
 const line=(points:T.Vector3[],r:number,material:T.Material)=>add(new T.TubeGeometry(new T.CatmullRomCurve3(points),Math.max(2,points.length*2),r,5,false),material);
 const beamBetween=(a:T.Vector3,b:T.Vector3,r:number,m:T.Material)=>{const delta=b.clone().sub(a),o=add(new T.CylinderGeometry(r,r,delta.length(),6),m);o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());return o;};
 for(const side of[-1,1]){const edge=Array.from({length:25},(_,i)=>{const t=.03+i/24*.94;return new T.Vector3(side*beamAt(t),yAt(t)+.08,(t*2-1)*length);});line(edge,.095,cream).name='Cream gunwale rubbing strake';for(let i=0;i<edge.length;i+=4){const p=edge[i];beamBetween(p,p.clone().add(new T.Vector3(0,.72,0)),.035,dark);}line(edge.map(p=>p.clone().add(new T.Vector3(0,.72,0))),.035,dark).name='Stanchions and continuous safety rail';}
 for(let z=-length*.65;z<length*.8;z+=.65){const t=(z/length+1)/2,w=beamAt(t)*.85;add(new T.BoxGeometry(w*2,.018,.025),dark,0,1.38,z);}
 for(const z of[-length*.65,length*.72])for(const side of[-1,1]){add(new T.BoxGeometry(.55,.18,.16),dark,side*beam*.55,1.75,z);}
 if(detailed){
  const box=(width:number,height:number,depth:number,mat:T.Material,x:number,y:number,z:number)=>
   add(new T.BoxGeometry(width,height,depth),mat,x,y,z);
  const hullStrake=(height:number,radius:number,material:T.Material)=>{
   for(const side of [-1,1]){
    const points=Array.from({length:25},(_,i)=>{
     const t=.04+i/24*.92;
     const flare=T.MathUtils.inverseLerp(.25,yAt(t),height);
     return new T.Vector3(side*beamAt(t)*T.MathUtils.lerp(.92,1,flare),height,(t*2-1)*length);
    });
    line(points,radius,material);
   }
  };
  hullStrake(.38,.045,cream);
  hullStrake(.74,.065,dark);
  // One continuous wheelhouse skin leaves no overlapping side faces at the raked windshield.
  const cabinOutline=[
   new T.Vector2(-2.48,1.35),new T.Vector2(-2.48,2.30),new T.Vector2(-2.05,3.36),
   new T.Vector2(.74,3.36),new T.Vector2(.74,1.35),
  ];
  const cabin=new T.ExtrudeGeometry(new T.Shape(cabinOutline),{depth:2.52,bevelEnabled:false});
  cabin.rotateY(-Math.PI/2);cabin.translate(1.26,0,0);
  add(cabin,cream);
  const roof=new T.Shape();
  roof.moveTo(-1.52,3.33);roof.lineTo(1.52,3.33);
  roof.lineTo(1.52,3.48);roof.quadraticCurveTo(0,3.92,-1.52,3.48);roof.closePath();
  add(new T.ExtrudeGeometry(roof,{depth:3.43,bevelEnabled:false,curveSegments:8}),paint,0,0,-2.40);
  for(const x of [-.80,0,.80]){
   const frame=box(.73,.76,.075,wood,x,2.87,-2.268);frame.rotation.x=.385;
   const pane=box(.61,.61,.045,glass,x,2.87,-2.315);pane.rotation.x=.385;
  }
  for(const side of [-1,1]){
   for(const z of [-1.56,-.53,.34]){
    box(.075,.74,.72,wood,side*1.26,2.87,z);
    box(.050,.61,.60,glass,side*1.305,2.87,z);
   }
   const fenderX=beamAt((2.92/length+1)/2)+.045;
   const fender=add(new T.TorusGeometry(.37,.105,7,16),dark,side*fenderX,1.18,2.92);
   fender.rotation.y=Math.PI/2;
   beamBetween(new T.Vector3(side*(fenderX-.08),1.62,2.92),new T.Vector3(side*fenderX,1.44,2.92),.023,wood);
  }
  box(.70,1.66,.10,wood,-.56,2.19,.78);
  box(.49,.49,.045,glass,-.56,2.75,.844);
  for(const z of [2.48,3.68]){
   box(1.55,.44,.91,wood,-.55,1.57,z);
   for(const x of [-1.22,.12])box(.11,.55,.98,dark,x,1.59,z);
  }
  const rope=new T.TorusGeometry(.32,.06,6,20);rope.rotateX(-Math.PI/2);
  add(rope,cream,1.02,1.45,3.52);
  beamBetween(new T.Vector3(1.05,1.42,1.55),new T.Vector3(1.05,4.75,1.65),.080,dark);
  beamBetween(new T.Vector3(1.05,4.75,1.65),new T.Vector3(.04,4.22,3.59),.063,wood);
  beamBetween(new T.Vector3(.04,4.22,3.59),new T.Vector3(.04,2.12,3.59),.018,dark);
  beamBetween(new T.Vector3(0,3.57,-.88),new T.Vector3(0,6.65,-.88),.054,dark);
  beamBetween(new T.Vector3(-.66,5.57,-.88),new T.Vector3(.66,5.57,-.88),.041,dark);
  add(new T.SphereGeometry(.13,8,6),lamps,0,5.83,-.88);
  const ring=add(new T.TorusGeometry(.35,.087,7,18),cream,1.34,2.09,.28);
  ring.rotation.y=Math.PI/2;
 }else if(!sailing){
  const cw=ferry?4.2:3.0,cl=ferry?7.5:4.5;add(new T.BoxGeometry(cw,2.25,cl),cream,0,2.55,.6);add(new T.BoxGeometry(cw+.45,.18,cl+.5),wood,0,3.78,.6);
  for(const side of[-1,1])for(let z=-cl/2+1;z<cl/2+.5;z+=1.4)add(new T.BoxGeometry(.06,.8,.95),glass,side*(cw/2+.035),2.96,z+.6);
  add(new T.BoxGeometry(cw*.72,.85,.06),glass,0,3,-cl/2+.55);
  add(new T.CylinderGeometry(.38,.45,1.5,8),dark,0,4.6,1.8);add(new T.CylinderGeometry(.42,.42,.2,8),paint,0,5.4,1.8);
  beamBetween(new T.Vector3(-1,3.9,.7),new T.Vector3(-1,6.1,.7),.045,dark);beamBetween(new T.Vector3(-1.8,5.5,.7),new T.Vector3(.2,5.5,.7),.03,dark);
  for(const side of[-1,1])for(const z of[ferry?-4:-2.4,3.7]){const tire=add(new T.TorusGeometry(.45,.13,6,12),dark,side*(beam+.12),.85,z);tire.rotation.y=Math.PI/2;}
  const ring=add(new T.TorusGeometry(.51,.13,6,16),new T.MeshStandardMaterial({color:0xe38c3c,roughness:.8}),cw/2+.08,2.5,1);ring.rotation.y=Math.PI/2;
  if(!ferry){for(const z of[4,5.3])add(new T.BoxGeometry(1.5,.8,1),wood,-.5,1.9,z);line([new T.Vector3(1,1.8,3),new T.Vector3(1,4.9,3),new T.Vector3(1,4.9,5.7)],.07,dark);}
 }else{
  add(new T.BoxGeometry(2.9,.9,4.6),cream,0,1.85,1);add(new T.BoxGeometry(2.5,.10,4.1),wood,0,2.36,1);for(const side of[-1,1])for(const z of[.1,1.8])add(new T.BoxGeometry(.04,.33,.6),glass,side*1.47,1.95,z);
  beamBetween(new T.Vector3(0,1.5,0),new T.Vector3(0,16,0),.095,cream);
  const sheet=new T.Group();sheet.name='Mainsail boom pivot';
  const boom=beamBetween(new T.Vector3(0,2.5,0),new T.Vector3(0,2.5,5.8),.075,wood);
  root.add(sheet);sheet.add(boom);
  const canvas:T.Object3D[]=[];
  for(const side of[-1,1]){line([new T.Vector3(side*beam*.8,1.65,1.8),new T.Vector3(0,15.6,0),new T.Vector3(0,1.8,side<0?-length*.85:length*.85)],.018,dark);}
  const cloth=new T.MeshStandardMaterial({color:[0xf0a52e,0xe7dfc5,0xa55743,0x6f99aa,0x78947a,0xd3aa94,0xd1b86b][((variant*5+3)%7+7)%7],roughness:.98,side:T.DoubleSide});
  const nightLight={value:1};
  // Preserve the sail pigment and fog response while softening reflected sky and moonlight.
  cloth.onBeforeCompile=shader=>{
   shader.uniforms.sailNightLight=nightLight;
   shader.fragmentShader='uniform float sailNightLight;\n'+shader.fragmentShader.replace(
    '#include <opaque_fragment>','outgoingLight *= sailNightLight;\n#include <opaque_fragment>');
  };
  for(const side of[-1,1]){const v:number[]=[],f:number[]=[];for(let row=0;row<=12;row++){const t=row/12,y=2.55+t*12.8,width=(1-t)*(side>0?6:4.9);for(let col=0;col<=10;col++){const u=col/10;v.push(Math.sin(u*Math.PI)*Math.sin((1-t)*Math.PI)*.85,y,side*width*u);}}for(let row=0;row<12;row++)for(let col=0;col<10;col++){const a=row*11+col;f.push(a,a+1,a+11,a+1,a+12,a+11);}const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setIndex(f);geo.computeVertexNormals();const sail=add(geo,cloth);sail.name='Coloured canvas sail';
  // The canvas edge is part of the sail. A coincident line overlay flickers at a distance.
  (side>0?sheet:root).add(sail);canvas.push(sail);}
  sailRigs.set(root,{sheet,canvas,nightLight});
 }
 for(const side of[-1,1])add(new T.SphereGeometry(.13,6,4),new T.MeshBasicMaterial({color:side<0?0xc73b24:0x54a66b}),side*beam*.8,3.4,0);
 if(!detailed)add(new T.BoxGeometry(.8,.4,.05),lamps,0,sailing?2.1:3,-1.72);
 // Batch static fittings by material; sails keep two independently inspectable double-sided skins.
 const batches=new Map<T.Material,T.BufferGeometry[]>();for(const o of [...root.children]){if(!(o instanceof T.Mesh)||(o.material as T.MeshStandardMaterial).side===T.DoubleSide)continue;o.updateMatrix();const geo=o.geometry.clone().applyMatrix4(o.matrix);for(const key of Object.keys(geo.attributes))if(!['position','normal'].includes(key))geo.deleteAttribute(key);const list=batches.get(o.material as T.Material)??[];list.push(geo);batches.set(o.material as T.Material,list);root.remove(o);o.geometry.dispose();}
 for(const [material,parts] of batches){const expanded=parts.map(g=>g.index?g.toNonIndexed():g),merged=mergeGeometries(expanded,false)!;parts.forEach(g=>g.dispose());expanded.forEach((g,i)=>{if(g!==parts[i])g.dispose();});add(merged,material).name='Batched hull, deck and marine fittings';}
 const contact=shipHulls[kind];
 // Keep the navigation origin on the surface and seat the entire rig on its loaded waterline.
 for(const part of root.children)part.position.y+=contact.waterline;
 root.userData.hullContact=contact;
 root.userData.vesselKind=kind;
 return root;
}
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

/** Dockside boats reuse the same silhouette, flattened to one draw for distant harbour traffic. */
export function buildHarborBoat(variant:number){
 const boat=buildVessel('fishing',variant,new T.MeshBasicMaterial({color:0xe8d4a0})),parts:T.BufferGeometry[]=[];
 boat.updateMatrixWorld(true);boat.traverse(o=>{if(!(o instanceof T.Mesh))return;let g=o.geometry.clone().applyMatrix4(o.matrixWorld);if(g.index){const expanded=g.toNonIndexed();g.dispose();g=expanded;}const c=(o.material as T.MeshStandardMaterial).color,n=g.attributes.position.count,data=new Float32Array(n*3);for(let i=0;i<n;i++)data.set([c.r,c.g,c.b],i*3);g.setAttribute('color',new T.BufferAttribute(data,3));parts.push(g);});
 const merged=mergeGeometries(parts,false)!;parts.forEach(g=>g.dispose());boat.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();(o.material as T.Material).dispose();}});
 const mesh=new T.Mesh(merged,new T.MeshStandardMaterial({vertexColors:true,roughness:.68}));mesh.material.userData.vesselSurface=true;mesh.castShadow=mesh.receiveShadow=true;mesh.userData.hullContact=shipHulls.fishing;mesh.userData.waterline=0;return mesh;
}
