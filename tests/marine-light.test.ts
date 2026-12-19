import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {PackedSunShadows} from '../src/rendering/PackedSunShadows.ts';
import {seaBounce} from '../src/rendering/MarineLight.ts';
import {weatherPresets} from '../src/rendering/WeatherConfig.ts';
import {daylightAt} from '../src/rendering/TimeOfDay.ts';
import {Ocean} from '../src/world/Ocean.ts';

test('water bounce cools by day, loses saturation under rain, and has no night warm tint',()=>{
 const at=(hour:number,rain=false)=>seaBounce(new T.Color(),daylightAt(hour),rain?weatherPresets.rain:weatherPresets.sunny);
 const noon=at(12),rain=at(12,true),night=at(23);
 assert.ok(noon.b>noon.g&&noon.g>noon.r);
 assert.ok(noon.b-noon.r>rain.b-rain.r);
 assert.ok(night.r<night.b&&night.b<.02);
 assert.ok(at(6.5).r>noon.r&&at(17.5).r>noon.r);
 for(let i=0;i<24*60;i++){
  const c=at(i/60);
  assert.ok(c.toArray().every(n=>n>=0&&Number.isFinite(n)));
  assert.ok(c.toArray().every((v,k)=>Math.abs(v-at((i+1)/60).toArray()[k])<.01));
 }
});

test('continuous solar movement refreshes near and far grids on separate frames; a cut updates both',()=>{
 const pass=new PackedSunShadows(),scene=new T.Scene(),focus=new T.Vector3();
 const draws:number[]=[];
 const renderer={autoClear:true,getRenderTarget:()=>null,setRenderTarget(){},getClearColor(){},getClearAlpha:()=>1,setClearColor(){},
  render:(_s:T.Scene,c:T.OrthographicCamera)=>{assert.equal(scene.matrixWorldAutoUpdate,false);draws.push(c.right);}} as unknown as T.WebGLRenderer;
 const render=(x:number)=>{
  draws.length=0;
  pass.update(renderer,scene,focus,new T.Vector3(x,1,0).normalize(),1/60,true);
  assert.equal(scene.matrixWorldAutoUpdate,true);
  return draws.slice();
 };
 assert.deepEqual(render(0),[70,1400]);
 assert.deepEqual(render(.01),[70]);
 assert.deepEqual(render(.01),[1400]);
 assert.deepEqual(render(.01),[]);
 assert.deepEqual(render(1),[70,1400]);
 pass.dispose();
});

test('the mirror borrows the sky atlas and restores small objects and matrix propagation',()=>{
 const ocean=new Ocean(),scene=new T.Scene(),cam=new T.PerspectiveCamera(55,1,.1,8000);
 cam.position.y=6;cam.updateMatrixWorld();
 const small=new T.Mesh(new T.BoxGeometry(.2,.2,.2),new T.MeshBasicMaterial());
 small.position.set(0,1,-1000);small.geometry.computeBoundingSphere();scene.add(small);scene.updateMatrixWorld();
 const atlas=new T.WebGLRenderTarget(336,256);
 atlas.texture.mapping=T.CubeUVReflectionMapping;scene.environment=atlas.texture;
 const mat=ocean.mesh.material as T.ShaderMaterial;
 let renders=0;
 const renderer={xr:{enabled:false},shadowMap:{autoUpdate:false},autoClear:true,
  getRenderTarget:()=>null,setRenderTarget(){},state:{buffers:{depth:{setMask(){}}}},
  render(){renders++;assert.equal(small.visible,false);assert.equal(scene.matrixWorldAutoUpdate,false);}} as unknown as T.WebGLRenderer;
 ocean.mesh.onBeforeRender(renderer,scene,cam,ocean.mesh.geometry,mat,undefined as unknown as T.Group);
 assert.equal(renders,1);
 assert.equal(mat.uniforms.skyRadiance.value,atlas.texture);
 assert.deepEqual(mat.uniforms.probeLayout.value.toArray(),[1/336,1/256,6]);
 assert.ok(small.visible&&scene.matrixWorldAutoUpdate);
 ocean.dispose();mat.dispose();small.geometry.dispose();small.material.dispose();atlas.dispose();
});
