import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {dressRedwing,RedwingFilm} from '../src/rendering/RedwingFinish.ts';
import {prepareAircraftSurface} from '../src/rendering/AircraftSurface.ts';
import {ChaseCamera} from '../src/camera/ChaseCamera.ts';
import {FlightController} from '../src/aircraft/FlightController.ts';
import {WaterInteraction} from '../src/world/WaterInteraction.ts';
import type {Ocean} from '../src/world/Ocean.ts';

test('central keel and stabilisers pick up different water films, pause and dry gradually',()=>{
 const film=new RedwingFilm(),boat=new T.Group(),sea={heightAt:(x:number)=>x<0?.14:0};
 boat.position.y=.67;
 for(let i=0;i<60;i++)film.update(1/60,boat,sea,0,0);
 assert.ok(film.value.x>.98&&film.value.y>.85);
 assert.equal(film.value.z,0);
 assert.ok(film.contact.y>.85&&film.contact.z===0);
 const wet=film.value.clone();
 boat.position.y=40;
 film.update(0,boat,sea,65,0);
 assert.ok(film.value.equals(wet));
 for(let i=0;i<60;i++)film.update(1/60,boat,sea,65,0);
 assert.equal(film.contact.y,0);
 assert.ok(film.value.y<wet.y&&film.value.y>.6);
 for(let i=0;i<600;i++)film.update(.05,boat,sea,65,1);
 assert.ok(film.value.y<.01&&film.value.w>.99);
 film.reset();assert.equal(film.value.length()+film.contact.length(),0);
});

test('Redwing wakes originate at the immersed stabiliser and do not mirror onto the dry side',()=>{
 const contact=new T.Vector4(1,1,0,.5);
 const sea={boatContact:contact,heightAt:()=>0,surfaceAt:()=>({height:0,dx:0,dz:0})};
 const fx=new WaterInteraction(sea as Ocean),p=new T.Vector3(0,.5,0);
 for(let i=0;i<16;i++){p.z-=.5;fx.update(.05,p,0,10,true,0,'redwing');}
 const wake=fx.root.getObjectByName('World-space wake / spreading foam ribbons') as T.Mesh;
 const a=wake.geometry.getAttribute('opacity'),v=wake.geometry.getAttribute('position');
 const strip=a.count/5,port=2*strip+4,starboard=3*strip+4;
 assert.ok(a.getX(port)>0&&a.getX(starboard)===0);
 assert.ok((v.getX(port)+v.getX(port+1))/2< -4.1);
 const originZ=v.getZ(4)+(1.55-.8); // reverse the centre strip launch offset
 assert.ok(Math.abs(v.getZ(port)-(originZ-.76))<.001);
 contact.set(1,0,1,.5);
 for(let i=0;i<16;i++){p.z-=.5;fx.update(.05,p,0,10,true,0,'redwing');}
 assert.ok(a.getX(port)===0&&a.getX(starboard)>0);
 assert.ok(a.getX(port+12)>0&&a.getX(starboard+12)===0);
});

test('independent varnish, substrate and wet layer use the same live model',()=>{
 const m=new T.MeshPhysicalMaterial({name:'Hull lacquer',normalMap:new T.Texture()});
 prepareAircraftSurface(m,true);
 const film=new RedwingFilm();dressRedwing([m],film);
 assert.ok(m.clearcoatNormalMap&&m.clearcoatNormalMap!==m.normalMap);
 const program={uniforms:{} as Record<string,unknown>,vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};
 m.onBeforeCompile(program as never,{} as T.WebGLRenderer);
 assert.equal(program.uniforms.redwingFilm,film);
 assert.match(program.fragmentShader,/rwWaterline/);
 assert.match(program.fragmentShader,/aircraftOcclusion/);
 m.clearcoatNormalMap.dispose();m.normalMap?.dispose();m.dispose();
});

test('Redwing chase keeps both tips in frame at the berth and opens up in cruise',()=>{
 const f=new FlightController(),camera=new T.PerspectiveCamera(55,1350/795,.4,26000),rig=new ChaseCamera(camera);
 f.position.set(0,0,0);f.heading=0;f.state='ON_WATER';
 function width(){
  rig.reset(f);camera.updateMatrixWorld();
  return new T.Vector3(6,1.3,-.2).project(camera).x;
 }
 const dock=width();assert.ok(dock>.38&&dock<.48,String(dock));
 f.state='AIRBORNE';f.velocity.set(0,0,-68);
 assert.ok(width()<dock);
});

test('float legs terminate inside the actual swept wing on both sides',()=>{
 const file=readFileSync(new URL('../public/models/aircraft.glb',import.meta.url));
 const n=file.readUInt32LE(12),doc=JSON.parse(file.toString('utf8',20,20+n));
 const body=doc.nodes.find((b:{name:string})=>b.name==='AircraftBody');
 function data(id:number){
  const a=doc.accessors[id],v=doc.bufferViews[a.bufferView],at=file.byteOffset+28+n+v.byteOffset+(a.byteOffset??0);
  return a.type==='VEC3'?new Float32Array(file.buffer,at,a.count*3):
   a.componentType===5123?new Uint16Array(file.buffer,at,a.count):new Uint32Array(file.buffer,at,a.count);
 }
 function geometry(name:string){
  const p=doc.meshes[body.mesh].primitives.find((p:{material:number})=>doc.materials[p.material].name===name);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(data(p.attributes.POSITION),3));g.setIndex(new T.BufferAttribute(data(p.indices),1));return g;
 }
 const wing=new T.Mesh(geometry('Wing lacquer'),new T.MeshBasicMaterial({side:T.DoubleSide}));
 const legs=geometry('Vermilion structural enamel'),v=legs.getAttribute('position');
 let hits=0;
 for(let i=0;i<v.count;i++){
  if(Math.abs(v.getX(i))<4||v.getY(i)<1.24)continue;
  const ray=new T.Raycaster(new T.Vector3(v.getX(i),2,v.getZ(i)),new T.Vector3(0,-1,0));
  const ys=ray.intersectObject(wing).map(h=>h.point.y);
  assert.ok(v.getY(i)<Math.max(...ys)&&v.getY(i)>Math.min(...ys));hits++;
 }
 assert.ok(hits>=32);legs.dispose();wing.geometry.dispose();wing.material.dispose();
});

test('a one-frame port crest cannot flash the full float lip or wet starboard',()=>{
 const film=new RedwingFilm(),pose=new T.Group();
 pose.position.y=.68;
 const sea={heightAt:(x:number,z:number)=>x<0&&Math.abs(z+.76)<.15?.23:0};
 film.update(1/60,pose,sea,34,0);
 assert.ok(film.contact.y>0&&film.contact.y<.13);
 assert.equal(film.contact.z,0);
 for(let frame=0;frame<35;frame++)film.update(1/60,pose,{heightAt:()=>0},34,0);
 assert.equal(film.contact.y,0);
});
