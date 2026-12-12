import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {bakeCoastLight} from '../src/rendering/CoastLight.ts';
import {seaSurfaceNoise} from '../src/world/CapillaryWaves.ts';
import {islands} from '../src/world/WorldConfig.ts';
import {Ocean} from '../src/world/Ocean.ts';

test('the lighthouse cape shelters opposite water at first and last light',()=>{
 const island=islands.find(d=>d.id==='lighthouse')!;
 const atlas=bakeCoastLight(),image=atlas.image,half=image.width/2;
 const at=(dx:number,dz:number,evening:boolean)=>{
  const x=Math.floor((island.x+dx+7680)/24),z=Math.floor((island.z+dz+7680)/24);
  const offset=(z*image.width+x+(evening?half:0))*4;
  return Array.from(image.data.slice(offset,offset+4));
 };
 // The lower cape still shelters both directions, with a shorter and softer shadow.
 const morning=at(-380,-203,false),evening=at(380,-203,true);
 assert.ok(morning[0]>60&&evening[0]>60);
 assert.ok(morning[0]>at(-380,-203,true)[0]+25);
 assert.ok(evening[0]>at(380,-203,false)[0]+25);
 assert.ok(morning[0]>morning[1]&&morning[1]>morning[2]);
 assert.equal(morning[3],at(-380,-203,true)[3]);
 assert.equal(at(0,0,false)[3],255);
 assert.equal(at(5500-island.x,5500-island.z,false)[3],0);
 atlas.dispose();
});

test('short-wave slope mips average to a level surface in both directions',()=>{
 const texture=seaSurfaceNoise(),pixels=texture.image.data;
 assert.ok(texture.generateMipmaps);
 for(const channel of [1,2]){
  let sum=0,sq=0;
  for(let i=channel;i<pixels.length;i+=4){const v=pixels[i]/127.5-1;sum+=v;sq+=v*v;}
  assert.ok(Math.abs(sum/(pixels.length/4))<.004);
  assert.ok(sq/(pixels.length/4)>.012);
 }
 texture.dispose();
});

test('a reused mirror keeps a fixed quay in place as the water grid slides',t=>{
 const water=new Ocean(),camera=new T.PerspectiveCamera(55,1,.25,15000),scene=new T.Scene();
 let time=100,captures=0;
 t.mock.method(performance,'now',()=>time);
 const renderer={xr:{enabled:false},shadowMap:{autoUpdate:false},autoClear:true,
  getRenderTarget:()=>null,setRenderTarget:()=>{},state:{buffers:{depth:{setMask:()=>{}}}},render:()=>{captures++;}};
 const material=water.mesh.material as T.ShaderMaterial;
 const quay=new T.Vector3(18,0,-46),project=()=>{
  camera.updateMatrixWorld();
  water.mesh.onBeforeRender(renderer as unknown as T.WebGLRenderer,scene,camera,water.mesh.geometry,material,undefined as unknown as T.Group);
  return quay.clone().applyMatrix4(water.mesh.matrixWorld.clone().invert()).applyMatrix4(material.uniforms.textureMatrix.value);
 };
 camera.position.set(0,6,2);const initial=project();assert.equal(captures,1);
 time+=16;camera.position.x+=.11;assert.ok(project().distanceTo(initial)<1e-9);assert.equal(captures,1);
 time+=16;camera.rotation.y=.07;project();assert.equal(captures,2);
 time+=70;project();assert.equal(captures,3);
 water.dispose();water.mesh.geometry.dispose();material.dispose();
});

test('the physical aircraft brackets use the existing near-detail switch and baked visibility',()=>{
 for(const relative of ['aircraft','m5','mc72','race/s6','race/gloster6','race/m67','traffic/s56','traffic/fba17','traffic/parasol']){
  const file=readFileSync(new URL('../public/models/'+relative+'.glb',import.meta.url));
  const g=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)));
  const near=g.nodes.find((n:{name:string})=>n.name===(relative.startsWith('traffic/')?'CloseFittings':'Fitted airframe surfaces'));
  const fittings=g.nodes.findIndex((n:{name:string})=>n.name==='Deck eyes and hinge straps');
  assert.ok(fittings>=0&&near.children.includes(fittings),relative);
  const primitives=g.meshes[g.nodes[fittings].mesh].primitives;
  assert.equal(primitives.length,1,relative);
  assert.ok(g.accessors[primitives[0].attributes.POSITION].count>=180,relative);
  const ao=g.accessors[primitives[0].attributes.COLOR_0];
  assert.equal(ao.componentType,5121);assert.ok(ao.normalized);
 }
});
