import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {AirframeLOD,lodReady,refineSkin,useSecondarySkins} from '../src/rendering/AirframeLOD.ts';
import {courtyardBake} from '../src/rendering/CourtyardBake.ts';

test('skin refinement preserves authored edges, UVs, baked visibility and unit normals',()=>{
 const g=new T.PlaneGeometry(1,1);
 g.setAttribute('aircraftAO',new T.Uint8BufferAttribute([255,0,0,255],1,true));
 const h=refineSkin(g);
 assert.equal(h.index!.count,24);
 assert.equal(h.attributes.position.count,9);
 for(let i=0;i<9;i++){
  const p=new T.Vector3().fromBufferAttribute(h.attributes.position,i);
  assert.equal(p.z,0);
  assert.equal(p.x+.5,h.attributes.uv.getX(i));
  assert.equal(p.y+.5,h.attributes.uv.getY(i));
  assert.ok(h.attributes.aircraftAO.getX(i)<=1);
  assert.equal(h.attributes.normal.getZ(i),1);
 }
});
test('airframe changes silhouette density with hysteresis and restores source at disposal',async()=>{
 await lodReady;
 const g=new T.SphereGeometry(1,32,22);
 const m=new T.MeshStandardMaterial();m.name='Hull lacquer';
 const mesh=new T.Mesh(g,m),lod=new AirframeLOD();lod.build(mesh);
 const close=mesh.geometry;
 assert.equal(close.index!.count,4*g.index!.count);
 const pass=new Map<T.Mesh,T.BufferGeometry>();
 useSecondarySkins(mesh,pass);
 assert.equal(mesh.geometry,g);
 assert.equal(pass.get(mesh),close);
 for(const [object,geometry] of pass)object.geometry=geometry;
 pass.clear();
 const p=close.attributes.position;
 let changed=false;
 for(let i=g.attributes.position.count;i<p.count;i++)if(new T.Vector3().fromBufferAttribute(p,i).length()>.9999)changed=true;
 assert.ok(changed);
 lod.update(26**2);assert.equal(mesh.geometry,close);
 lod.update(48**2);assert.equal(mesh.geometry,g);
 lod.update(26**2);assert.equal(mesh.geometry,g);
 lod.update(210**2);assert.ok(mesh.geometry.index!.count<g.index!.count);
 useSecondarySkins(mesh,pass);assert.equal(pass.size,0);
 lod.update(24**2,false);assert.equal(mesh.geometry,g);
 lod.clear();assert.equal(mesh.geometry,g);
});
test('baked transfer responds to the colour of nearby walls and leaves exposed surfaces clear',()=>{
 const wall=new T.BoxGeometry(14,14,1).translate(0,0,4),m=new T.MeshStandardMaterial({color:0xff0000});
 const bake=courtyardBake(new Map([[m,[wall]]]),[m]);
 const receiver=new T.PlaneGeometry(1,1);
 bake(receiver,m);
 const t=receiver.attributes.courtTransfer;
 assert.ok(t.getW(0)>0);assert.ok(t.getX(0)>t.getY(0));
 const open=new T.PlaneGeometry(1,1).translate(100,0,0);
 bake(open,m);assert.equal(open.attributes.courtTransfer.getW(0),0);
});
