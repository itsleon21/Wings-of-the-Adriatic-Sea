import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {flightLane,flightStops} from '../src/world/FlightLanes.ts';
import {SeaTraffic} from '../src/world/SeaTraffic.ts';
import {GardenHotel} from '../src/world/GardenHotel.ts';
import {shipHulls} from '../src/world/HullContact.ts';
import {setVesselPose} from '../src/world/VesselModel.ts';

test('aircraft taxi and water runs remain reserved when ships sail and return',()=>{
 for(const {tracks,port} of flightStops.flat()){
  for(const curve of [tracks.inbound,tracks.outbound])
   for(const p of curve.getSpacedPoints(30))assert.ok(flightLane(p.x,p.z));
  for(const side of [-20,20])for(let d=0;d<=465;d+=5){
   const p=port.point(d,side);assert.ok(flightLane(p.x,p.z));
  }
 }
 const fleet=new SeaTraffic(),berths=new GardenHotel([]).visitorBerths;
 fleet.reserveBerths(berths);
 for(const p of berths)assert.ok(!flightLane(p.x,p.z),'hotel guest berth');
 for(let t=0;t<=3600;t+=6){
  fleet.setNightness(t>=1800?1:0,t>=1800?21:10);
  fleet.update(t,()=>({height:0,dx:0,dz:0}));
  for(const boat of fleet.root.children){
   const {x,z}=boat.position;
   assert.ok(!flightLane(x,z),boat.name+' '+t+' '+x+' '+z);
  }
 }
});
test('short chop is attenuated, long swells remain visible and frame-rate independent',()=>{
 for(const hull of Object.values(shipHulls)){
  const angles=[];
  for(const fps of [30,60,120]){
   const boat=new T.Group();boat.userData.hullContact=hull;
   for(let i=0;i<fps*3;i++){
    const sign=i%2?1:-1;
    setVesselPose(boat,{x:0,z:0},{height:.06*sign,dx:.5*sign,dz:-.55*sign},0,1/fps);
    assert.ok(Math.abs(boat.rotation.z)<.006);
    assert.ok(Math.abs(boat.rotation.x)<.006);
   }
   for(let i=0;i<fps*2;i++)setVesselPose(boat,{x:0,z:0},{height:.24,dx:.10,dz:.09},0,1/fps);
   assert.ok(boat.rotation.z>.02&&boat.rotation.z<.076);
   assert.ok(Math.abs(boat.position.y-.24)<.001);
   angles.push(boat.rotation.z);
  }
  assert.ok(Math.max(...angles)-Math.min(...angles)<.001);
 }
});
