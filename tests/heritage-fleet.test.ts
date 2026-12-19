import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FlightController,neutralInput} from '../src/aircraft/FlightController.ts';
import {getAircraft} from '../src/aircraft/AircraftCatalog.ts';
import {Vector3} from 'three';

test('Both MC.72 floats have lacquer over the cooling banks and the wing brass is restricted',()=>{
 const file=readFileSync(new URL('../public/models/mc72.glb',import.meta.url));
 const end=20+file.readUInt32LE(12),doc=JSON.parse(file.toString('utf8',20,end));
 const meshes=doc.meshes,brass=doc.materials.findIndex(m=>m.name==='MC72 brass surface radiators');
 let floats=0,area=0;
 const offset=a=>end+8+(doc.bufferViews[a.bufferView].byteOffset??0)+(a.byteOffset??0);
 for(const n of doc.nodes){
  if(n.name.includes('stepped racing float')){
   floats++;
   assert.ok(meshes[n.mesh].primitives.every(p=>p.material!==brass));
  }
  if(n.name!=='AircraftBody')continue;
  for(const p of meshes[n.mesh].primitives.filter(p=>p.material===brass)){
   const index=doc.accessors[p.indices],position=doc.accessors[p.attributes.POSITION];
   const point=i=>{
    const j=offset(position)+file.readUIntLE(offset(index)+i*2,2)*12;
    return new Vector3(file.readFloatLE(j),file.readFloatLE(j+4),file.readFloatLE(j+8));
   };
   assert.equal(index.componentType,5123);
   for(let i=0;i<index.count;i+=3){
    const a=point(i);
    area+=point(i+1).sub(a).cross(point(i+2).sub(a)).length()/2;
   }
  }
 }
 assert.equal(floats,2);
 assert.ok(area>4&&area<5,area.toString());
});
for(const [id,target] of [['m5',189],['mc72',709.209]] as const){
 test(id+' retains cruise range and reaches its straight-run reference speed',()=>{
  for(const throttle of [.65,1]){
   const cfg=getAircraft(id).tuning,f=new FlightController(true,cfg,true);
   f.position.y=500;f.throttle=throttle;
   let peak=0;
   for(let i=0;i<60*140;i++){
    f.update(1/60,neutralInput());
    peak=Math.max(peak,f.airspeed*3.6);
   }
   assert.equal(f.state,'AIRBORNE');
   if(throttle===1){
    assert.ok(Math.abs(peak-target)<1);
    assert.ok(f.engineHeat>1&&f.airspeed*3.6<peak*.95);
   }
   else assert.ok(Math.abs(f.airspeed-cfg.cruiseSpeed)<3,String(f.airspeed));
  }
 });
}
