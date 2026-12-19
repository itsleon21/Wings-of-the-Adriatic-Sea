import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {editions,checkFrame,PhotoFlight,flightStart} from '../src/journey/PhotoFlights.ts';
import {FlightJournal} from '../src/journey/FlightJournal.ts';
import {terrainSurfaceHeight} from '../src/world/TerrainSurface.ts';
import {ChartCourse,chartFix} from '../src/ui/ChartCourse.ts';
import {allLandforms,terrainHeight,WorldBounds,islands} from '../src/world/WorldConfig.ts';
import {FlightController} from '../src/aircraft/FlightController.ts';
import {ChaseCamera} from '../src/camera/ChaseCamera.ts';
import {getAircraft} from '../src/aircraft/AircraftCatalog.ts';

function profile(){
 const values=new Map<string,string>();
 const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v);}};
 return ()=>new FlightJournal(storage);
}
function elevation(x:number,z:number){
 return Math.max(0,...allLandforms.map(d=>Math.max(terrainHeight(d,x,z),terrainSurfaceHeight(d,x,z))));
}
test('four assignments and both entries stay in navigable water/air, start framed, and clear the route',()=>{
 assert.equal(editions.length,4);
 for(const edition of editions)for(const leg of [0,1]){
  const task=new PhotoFlight(edition,leg),{position,heading}=flightStart(edition,leg);
  const what=edition.en+' '+leg;
  assert.ok(Math.max(Math.abs(position.x),Math.abs(position.z))<WorldBounds.maxX,what);
  for(let d=0;d<1700;d+=15){
   const x=position.x-Math.sin(heading)*d,z=position.z-Math.cos(heading)*d;
   assert.ok(position.y-elevation(x,z)>=32,what+' clearance at '+d);
  }
  for(const id of ['mc72','m5','redwing'] as const){
   const plane=new FlightController(true,getAircraft(id).tuning);
   plane.recoverAt(position,heading);
   const camera=new PerspectiveCamera(55,16/10,.4,26000);
   new ChaseCamera(camera).reset(plane);camera.updateMatrixWorld();
   assert.equal(checkFrame(task.subject,position,camera,elevation),'ready',what+' '+id);
  }
 }
});
test('framing rejects a mountain, distant camera, wrong side, and duplicate shutter',()=>{
 const task=new PhotoFlight(editions[0]),{position}=flightStart(task.edition);
 const camera=new PerspectiveCamera(50,1,.1,24000);
 camera.position.copy(position);camera.lookAt(task.subject.position);camera.updateMatrixWorld();
 assert.equal(checkFrame(task.subject,position,camera,()=>350),'blocked');
 assert.equal(checkFrame(task.subject,new Vector3(4500,100,4200),camera,elevation),'nearer');
 camera.rotateY(Math.PI);camera.updateMatrixWorld();
 assert.equal(checkFrame(task.subject,position,camera,elevation),'turn');
 assert.equal(task.expose(0,'blocked'),false);
 assert.equal(task.expose(0,'ready'),true);
 assert.equal(task.expose(0,'ready'),false);
 assert.equal(task.leg,1);
 assert.equal(task.expose(1,'ready'),true);assert.equal(task.done,true);
 assert.equal(task.target(position),undefined);
 assert.equal(task.expose(2,'ready'),false);
});
test('first frame resumes from storage, credits and reputation settle once per issue',()=>{
 const resume=profile();let j=resume();
 for(const e of editions){
  assert.equal(j.recordPhotoFlight(e,2),false);
  j.recordPhotoFlight(e,1);j=resume();assert.equal(j.data.photoFlights?.[e.id],1);
  assert.equal(j.recordPhotoFlight(e,2),true);
  j=resume();assert.equal(j.data.photoFlights?.[e.id],2);
  assert.equal(j.recordPhotoFlight(e,1),false);
  assert.equal(j.recordPhotoFlight(e,2),false);
 }
 assert.equal(resume().workshop.credits,1000);
 assert.deepEqual(resume().workshop.reputation,{rescue:0,tourism:40,racing:0});
});
test('chart is north up, snaps by landmark, advances horizontally and defers to a task',()=>{
 const course=new ChartCourse();
 assert.equal(chartFix(0,0)?.z,-6000);assert.equal(chartFix(NaN,1),undefined);
 assert.equal(chartFix(1.1,.8),undefined);
 const island=islands[0];
 course.add((island.x+6001)/12000,(island.z+5998)/12000);
 assert.equal(course.pins[0].name,island.name);
 assert.equal(course.target(920)?.position.y,920);
 course.add(.2,.7);course.add(.2,.7);assert.equal(course.pins.length,2);
 course.locked=true;course.update(island);course.undo();course.add(.4,.5);
 assert.equal(course.target(100),undefined);assert.equal(course.pins.length,2);
 course.locked=false;assert.ok(course.update(island));assert.equal(course.pins.length,1);
 assert.ok(course.update(course.pins[0]));assert.equal(course.pins.length,0);
});
test('flight path is bounded and teleports never create a false leg',()=>{
 const c=new ChartCourse();
 for(let i=0;i<6;i++)c.add(.1+i*.1,.1);
 assert.equal(c.pins.length,5);c.undo();assert.equal(c.pins.length,4);
 for(let i=0;i<300;i++)c.update({x:i*60,z:0});
 assert.equal(c.trail.length,180);
 c.update({x:10,z:0});assert.equal(c.trail.length,1);
 c.reset();assert.equal(c.trail.length+c.pins.length,0);
});
