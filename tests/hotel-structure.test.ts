import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {GardenHotel} from '../src/world/GardenHotel.ts';
import {hotelIsland,hotelPoint,hotelScale,hotelOutline,insideHotel,terrainHeight} from '../src/world/WorldConfig.ts';

test('hotel tower physically passes through the roof and reaches the terrace',()=>{
 const hotel=new GardenHotel([]);hotel.root.updateMatrixWorld(true);
 const shaft=hotel.root.getObjectByName('Hotel continuous tower shaft')!;
 const roof=hotel.root.getObjectByName('Hotel pitched roof 0/75/104')!;
 assert.ok(shaft&&roof);
 const bounds=new T.Box3().setFromObject(shaft);
 assert.ok(Math.abs(bounds.min.y-hotelIsland.height)<.001);
 const tower=hotelPoint(0,119);
 const ray=new T.Raycaster(new T.Vector3(tower.x,200,tower.z),new T.Vector3(0,-1,0));
 const hit=ray.intersectObject(roof)[0];assert.ok(hit,'pitched roof must be directly below the tower');
 assert.ok(hit.point.y>bounds.min.y&&hit.point.y<bounds.max.y,'tower must penetrate roof, with no air gap');
 const light=hotel.root.getObjectByName('Lighthouse / rotating beacon')!;
 const pos=light.getWorldPosition(new T.Vector3());assert.ok(pos.y>bounds.max.y);
 hotel.setNightness(1,1);assert.ok(light.rotation.y>0);
 const spots:T.SpotLight[]=[];
 light.traverse(object=>{if(object instanceof T.SpotLight)spots.push(object);});
 assert.equal(spots.length,2);
 assert.ok(spots.every(spot=>spot.distance===170&&spot.intensity<30000));
});

test('hotel terrain follows the rebuilt stepped shoreline',()=>{
 for(const [x,z] of [[0,0],[0,-170],[115,-55],[124,-130]]){
  const p=hotelPoint(x,z);
  assert.equal(terrainHeight(hotelIsland,p.x,p.z)>0,insideHotel(x,z));
 }
 assert.ok(hotelOutline.length>8);
});

test('hotel stairs provide continuous rising treads and parked flying boat stays clear of the aircraft berth',async()=>{
 const {hotelWidthScale,hotelElevation}=await import('../src/world/WorldConfig.ts');
 const {mooringSites}=await import('../src/world/Moorings.ts');
 const hotel=new GardenHotel([]);hotel.root.updateMatrixWorld(true);
 const solid:T.Object3D[]=[];hotel.root.traverse(o=>{if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial&&!o.material.transparent)solid.push(o);});
 for(let i=0;i<48;i++){
  const z=194.5-(i+.5)*1.6,expected=hotelElevation(5.95+i*(21.05/47))*hotelScale;
  const p=hotelPoint(129*hotelWidthScale,z),origin=new T.Vector3(p.x,100,p.z);
  const hits=new T.Raycaster(origin,new T.Vector3(0,-1,0)).intersectObjects(solid,false);
  assert.ok(hits.some(h=>Math.abs(h.point.y-expected)<.01),`missing connected tread ${i}`);
 }
 // The main pier belongs to Moorings. Keep the previously duplicated finger clear.
 const old=hotelPoint(-110*hotelWidthScale,250);
 const down=new T.Vector3(0,-1,0);
 assert.equal(new T.Raycaster(new T.Vector3(old.x,10,old.z),down).intersectObjects(solid,false).length,0);
 for(const side of [-1,1]){
  let h=hotelElevation(6.06)*hotelScale;
  for(let i=0;i<5;i++){
   const p=hotelPoint((-85+side*(14.2-i*1.2))*hotelWidthScale,198);
   const tread=new T.Raycaster(new T.Vector3(p.x,6,p.z),down).intersectObjects(solid,false)[0];
   assert.ok(tread && tread.point.y>h && tread.point.y-h<.23);
   h=tread.point.y;
  }
  assert.ok(Math.abs(h-3.3)<.03);
 }
 assert.equal(hotel.root.getObjectByName('Hotel jetty / moored tender'),undefined);
 const boat=hotel.root.getObjectByName('Hotel side pier / moored M5');assert.ok(boat);
 const bounds=new T.Box3().setFromObject(boat),berth=mooringSites.find(s=>s.id==='hotel')!.berth;
 assert.ok(bounds.distanceToPoint(berth)>15);
});
