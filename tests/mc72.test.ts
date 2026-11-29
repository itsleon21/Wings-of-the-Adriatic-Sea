import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';import * as T from 'three';
import {aircraftCatalog,resolveAircraftId} from '../src/aircraft/AircraftCatalog.ts';
import {AircraftModel} from '../src/aircraft/AircraftModel.ts';
import {MC72FlightConfig} from '../src/aircraft/FlightConfig.ts';
import {FlightController} from '../src/aircraft/FlightController.ts';
import {sampleOceanWaves} from '../src/world/OceanWaves.ts';

test('MC72 model has true racing proportions, two long floats and coaxial contra-rotating propellers',()=>{
 const data=readFileSync(new URL('../public/models/mc72.glb',import.meta.url)),g=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
 const root=g.nodes.findIndex((n:{name:string})=>n.name==='AircraftRoot'),bounds=new T.Box3(),nodeBounds=new Map<string,T.Box3>();
 const walk=(i:number,parent:T.Matrix4)=>{const n=g.nodes[i],local=n.matrix?new T.Matrix4().fromArray(n.matrix):new T.Matrix4().compose(new T.Vector3().fromArray(n.translation??[0,0,0]),new T.Quaternion().fromArray(n.rotation??[0,0,0,1]),new T.Vector3().fromArray(n.scale??[1,1,1])),matrix=parent.clone().multiply(local),box=new T.Box3();
  if(n.mesh!==undefined)for(const p of g.meshes[n.mesh].primitives){const a=g.accessors[p.attributes.POSITION];box.union(new T.Box3(new T.Vector3().fromArray(a.min),new T.Vector3().fromArray(a.max)).applyMatrix4(matrix));}if(!box.isEmpty()){bounds.union(box);nodeBounds.set(n.name,box);}for(const child of n.children??[])walk(child,matrix);};walk(root,new T.Matrix4());
 const size=bounds.getSize(new T.Vector3());assert.ok(Math.abs(size.x-9.48)<.04);assert.ok(Math.abs(size.z-8.32)<.04);assert.ok(size.y>3.1&&size.y<3.5);
 const floats=[...nodeBounds.entries()].filter(([name])=>name.includes('stepped racing float'));assert.equal(floats.length,2);for(const [,box] of floats){assert.ok(box.getSize(new T.Vector3()).z>6.5);assert.ok(box.max.y<-.85);}
 const props=g.nodes.filter((n:{name:string})=>n.name.startsWith('PropellerPivot'));assert.equal(props.length,2);assert.deepEqual(props.map((n:{extras:{rotation_direction:number}})=>n.extras.rotation_direction).sort(),[-1,1]);assert.ok(Math.abs(props[0].translation[2]-props[1].translation[2])>.12);assert.equal(props[0].translation[0],props[1].translation[0]);
});
test('removed aircraft cannot be selected or ship in the current static assets; old T12 links migrate',()=>{
 assert.deepEqual(aircraftCatalog.map(a=>a.id),['redwing','m5','mc72']);assert.equal(resolveAircraftId('','albatross'),'mc72');assert.equal(resolveAircraftId('','tern'),'redwing');
 for(const name of['tern.glb','albatross.glb'])assert.equal(existsSync(new URL('../public/models/'+name,import.meta.url)),false);
 const model=new AircraftModel('mc72'),props:T.Object3D[]=[];model.root.traverse(o=>{if(typeof o.userData.rotation_direction==='number')props.push(o);});assert.equal(props.length,2);model.update(.1,.6,0,0,0);assert.ok(props[0].rotation.z*props[1].rotation.z<0);model.dispose();
});
test('MC72 takes off on the moving twin-float surface and keeps fixed-step results identical',()=>{
 const run=(fps:number)=>{const f=new FlightController(false,MC72FlightConfig);f.setWaterSurface((x,z,t)=>sampleOceanWaves(x,z,t,.25));let accumulator=0;for(let i=0;i<fps*25;i++){accumulator+=1/fps;while(accumulator+1e-10>=1/60){f.update(1/60,{pitch:f.state==='AIRBORNE'?0:1,roll:0,yaw:0,throttle:1});accumulator-=1/60;}}assert.equal(f.state,'AIRBORNE');return f;};const reference=run(60);for(const fps of[30,120]){const f=run(fps);assert.ok(f.position.distanceTo(reference.position)<1e-7);assert.ok(f.orientation.angleTo(reference.orientation)<1e-6);}
});

test('MC72 skin follows the side and plan stations, with a genuinely open cockpit and flush wing radiators',()=>{
 const data=readFileSync(new URL('../public/models/mc72.glb',import.meta.url));
 const length=data.readUInt32LE(12),g=JSON.parse(data.toString('utf8',20,20+length));
 function read(index:number):number[] {
  const a=g.accessors[index],view=g.bufferViews[a.bufferView];
  const dim=a.type==='VEC3'?3:1,bytes=a.componentType===5123?2:4;
  const base=28+length+(view.byteOffset??0)+(a.byteOffset??0);
  return Array.from({length:a.count*dim},(_,i)=>{
   const at=base+Math.floor(i/dim)*(view.byteStride??dim*bytes)+(i%dim)*bytes;
   return a.componentType===5126?data.readFloatLE(at):bytes===4?data.readUInt32LE(at):data.readUInt16LE(at);
  });
 }
 function triangles(name:string) {
  const node=g.nodes.find((n:{name:string})=>n.name===name);
  const out:{points:T.Vector3[],material:string}[]=[];
  for(const prim of g.meshes[node.mesh].primitives){
   const vertices=read(prim.attributes.POSITION),indices=read(prim.indices);
   for(let i=0;i<indices.length;i+=3)out.push({
    material:g.materials[prim.material].name,
    points:indices.slice(i,i+3).map(id=>new T.Vector3().fromArray(vertices,id*3))
   });
  }
  return out;
 }
 const shell=triangles('MC72 Fuselage Shell');
 const stationZ=(s:number)=>-3.76+(s-182)*7.34/1127;
 const lineY=(line:number)=>.22+(226-line)*.00598;
 // Independently read off the supplied orthographic drawing. The three values
 // after each station are the crown (or cockpit sill), keel and plan half-width.
 for(const [s,topLine,bottomLine,halfWidth] of [
  [275,177,312,57],[493,166,327,58],[642,164,328,58],[791,188,310,50],
  [846,155,302,45],[1009,169,283,32],[1175,191,263,16]
 ]){
  const at=stationZ(s),box=new T.Box3();
  for(const {points} of shell)for(let i=0;i<3;i++){
   const a=points[i],b=points[(i+1)%3];
   if((a.z<at)===(b.z<at))continue;
   box.expandByPoint(a.clone().lerp(b,(at-a.z)/(b.z-a.z)));
  }
  assert.ok(Math.abs(box.max.y-lineY(topLine))<.017,'upper contour at '+s);
  assert.ok(Math.abs(box.min.y-lineY(bottomLine))<.012,'belly contour at '+s);
  assert.ok(Math.abs(box.max.x-halfWidth*9.48/1508)<.011,'plan contour at '+s);
  assert.ok(Math.abs(box.max.x+box.min.x)<.001,'port/starboard symmetry at '+s);
 }
 function crossings(mesh:ReturnType<typeof triangles>,x:number,zz:number) {
  const hits:{y:number,mat:string}[]=[],ray=new T.Ray(new T.Vector3(x,2,zz),new T.Vector3(0,-1,0));
  for(const {points:[a,b,c],material} of mesh){
   const hit=ray.intersectTriangle(a,b,c,false,new T.Vector3());
   if(hit&&!hits.some(p=>Math.abs(p.y-hit.y)<1e-5))hits.push({y:hit.y,mat:material});
  }
  return hits.sort((a,b)=>b.y-a.y);
 }
 assert.equal(crossings(shell,0,stationZ(593)).length,2,'closed engine roof and belly');
 const [,eyeHeight,eyeZ]=aircraftCatalog.find(a=>a.id==='mc72')!.cockpitEye;
 assert.ok(eyeZ>stationZ(774)&&eyeZ<stationZ(818)&&eyeHeight>lineY(185));
 const seat=crossings(shell,0,eyeZ);
 assert.equal(seat.length,1,'no upper skin crossing the pilot opening');assert.ok(seat[0].y<0);
 const wing=crossings(triangles('AircraftBody'),.89,stationZ(500)).filter(p=>p.y>-.5&&p.y<.5);
 assert.equal(wing.length,2,'one upper wing skin and one lower skin');
 assert.match(wing[0].mat,/radiator/);assert.match(wing[1].mat,/lacquer/);
});

 test('both MC72 rotor planes and all four blade tips clear the engine cowl',()=>{
 const data=readFileSync(new URL('../public/models/mc72.glb',import.meta.url));const g=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
 const props=g.nodes.filter((n:any)=>n.name.startsWith('PropellerPivot'));let blades=0;
 for(const p of props){assert.ok(p.translation[2]<-3.8);for(const child of p.children??[]){const n=g.nodes[child];if(!n.name.startsWith('Metal racing propeller blade'))continue;blades++;for(const primitive of g.meshes[n.mesh].primitives){const bounds=g.accessors[primitive.attributes.POSITION];assert.ok(p.translation[2]+(n.translation?.[2]??0)+bounds.max[2]<-3.78,'blade must remain ahead of cowl');}}}
 assert.equal(blades,4);
 });
