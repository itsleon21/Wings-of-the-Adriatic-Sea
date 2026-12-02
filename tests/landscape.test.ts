import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3} from 'three';
import {islands,WorldBounds,harborRunway,terrainHeight} from '../src/world/WorldConfig.ts';
import {World} from '../src/world/World.ts';
import {waterfrontPoint} from '../src/world/IslandDetails.ts';

test('expanded chart contains every island with over variable clear-water gaps of at least 1.35 km between land masses',()=>{
 assert.equal(WorldBounds.size,12000);
 for(const d of islands){assert.ok(d.x-d.rx*1.12>WorldBounds.minX&&d.x+d.rx*1.12<WorldBounds.maxX);assert.ok(d.z-d.rz*1.12>WorldBounds.minZ&&d.z+d.rz*1.12<WorldBounds.maxZ);}
 for(let i=0;i<islands.length;i++)for(let j=i+1;j<islands.length;j++){
  const a=islands[i],b=islands[j],gap=Math.hypot(a.x-b.x,a.z-b.z)-Math.max(a.rx,a.rz)*1.12-Math.max(b.rx,b.rz)*1.12;assert.ok(gap>1350,`${a.name} / ${b.name}: ${gap}`);
 }
});

test('detailed waterfront follows dry low ground and new structures leave the entire water runway clear',()=>{
 const world=new World();
 for(const d of islands.slice(0,2))for(let i=1;i<18;i++){
  const p=waterfrontPoint(d,-Math.PI+i/18*Math.PI,3);assert.ok(p.y>3&&p.y<10);assert.equal(p.y,terrainHeight(d,p.x,p.z));
 }
 for(const dx of[-55,0,55])assert.equal(world.collides(new Vector3(harborRunway.x+dx,1.05,harborRunway.z-30),new Vector3(harborRunway.x+dx,1.05,harborRunway.z+800)),false);
 // All edges of every depth-atlas tile must be deep water: no rectangular shallow-water patches.
 const material=world.ocean.mesh.material as {uniforms:{shoreMap:{value:{image:{data:Uint8Array;width:number;height:number}}}}};
 const {data,width,height}=material.uniforms.shoreMap.value.image;
 for(let k=0;k<islands.length;k++)for(let i=0;i<height;i++)for(const index of[i*width+k*height,i*width+(k+1)*height-1,k*height+i,(height-1)*width+k*height+i])assert.equal(data[index],0);
});

test('fleet meshes have neutral, normalized cavity visibility with both sheltered and exposed vertices',()=>{
 const models=['aircraft','m5','mc72','race/s6','race/gloster6','race/m67','traffic/s56','traffic/fba17','traffic/parasol'];
 for(const model of models){
  const data=readFileSync(new URL(`../public/models/${model}.glb`,import.meta.url));
  const length=data.readUInt32LE(12),gltf=JSON.parse(data.toString('utf8',20,20+length));
  let sheltered=0,exposed=0,total=0;
  for(const mesh of gltf.meshes)for(const primitive of mesh.primitives){
   const ao=gltf.accessors[primitive.attributes.COLOR_0];
   assert.ok(ao,model);
   assert.equal(ao.count,gltf.accessors[primitive.attributes.POSITION].count);
   assert.equal(ao.type,'VEC4');
   assert.equal(ao.normalized,true);
   assert.ok([5121,5123].includes(ao.componentType),model);
   const bytes=ao.componentType===5121?1:2,maximum=bytes===1?255:65535;
   const view=gltf.bufferViews[ao.bufferView],start=28+length+(view.byteOffset??0)+(ao.byteOffset??0);
   const stride=view.byteStride??4*bytes;
   for(let i=0;i<ao.count;i++){
    const p=start+i*stride,r=data.readUIntLE(p,bytes),visibility=r/maximum;
    assert.equal(data.readUIntLE(p+bytes,bytes),r);
    assert.equal(data.readUIntLE(p+2*bytes,bytes),r);
    assert.equal(data.readUIntLE(p+3*bytes,bytes),maximum);
    assert.ok(visibility>=.25,'contact regions must retain indirect light');
    if(visibility<.70)sheltered++;
    if(visibility>.97)exposed++;
    total++;
   }
  }
  assert.ok(sheltered/total>.03 && exposed/total>.03,`${model} needs measured contact and open-sky visibility`);
 }
});
