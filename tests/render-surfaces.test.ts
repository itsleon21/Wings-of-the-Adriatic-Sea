import {test} from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {sampleOceanWaves,oceanGridCoordinate,waveComponents,waveAmplitude} from '../src/world/OceanWaves.ts';
import {Ocean} from '../src/world/Ocean.ts';import {World} from '../src/world/World.ts';import {islands,harborRunway} from '../src/world/WorldConfig.ts';
import {prepareAircraftMeshes,prepareAircraftSurface,physicalAircraftMaterial} from '../src/rendering/AircraftSurface.ts';
test('swell is finite, bounded and its analytical normals agree with displaced geometry',()=>{
 for(const wind of[0,.25,.85,1])for(let i=0;i<60;i++){
  const x=i*13.7,z=-i*9.3,t=i*.17,w=sampleOceanWaves(x,z,t,wind),eps=.001;
  const dx=(sampleOceanWaves(x+eps,z,t,wind).height-sampleOceanWaves(x-eps,z,t,wind).height)/(2*eps),dz=(sampleOceanWaves(x,z+eps,t,wind).height-sampleOceanWaves(x,z-eps,t,wind).height)/(2*eps);
  assert.ok(Math.abs(w.dx-dx)<1e-7&&Math.abs(w.dz-dz)<1e-7);assert.ok(Math.abs(w.height)<=waveAmplitude(wind)*waveComponents.reduce((n,c)=>n+c.weight,0)+1e-9);
 }
});
test('adaptive ocean grid is dense near the camera and spans the complete visible sea',()=>{
 assert.equal(oceanGridCoordinate(1),24000);assert.equal(oceanGridCoordinate(-1),-24000);
 let previous=-Infinity;for(let i=-128;i<=128;i++){const x=oceanGridCoordinate(i/128);assert.ok(x>previous);previous=x;}
 assert.ok(oceanGridCoordinate(1/128)<8);
 const sea=new Ocean();assert.ok(sea.mesh.geometry.attributes.position.count>60000);assert.equal(sea.mesh.getRenderTarget().texture.generateMipmaps,true);sea.dispose();sea.mesh.geometry.dispose();(sea.mesh.material as T.Material).dispose();
});
test('visual water moves with time and fades at dry land without changing mean sea collision',()=>{
 const sea=new Ocean();sea.setWeather(.85,1,.24,450,3800);const x=harborRunway.x,z=harborRunway.z;sea.update(0);const a=sea.heightAt(x,z);sea.update(1.1);const b=sea.heightAt(x,z);assert.ok(Math.abs(a-b)>.01);
 const d=islands[2];assert.equal(sea.heightAt(d.x,d.z),0);sea.dispose();sea.mesh.geometry.dispose();(sea.mesh.material as T.Material).dispose();
});
test('changing wind preserves ripple position and changes only future drift',()=>{
 const sea=new Ocean();
 const travel=(sea.mesh.material as T.ShaderMaterial).uniforms.windTravel;
 sea.setWeather(.25,0,1,450,3800);
 sea.update(120);
 const previous=travel.value;
 sea.setWeather(.85,1,.24,450,3800);
 sea.update(120);
 assert.equal(travel.value,previous);
 sea.update(121);
 assert.ok(Math.abs(travel.value-previous-(.12+.85*.68))<1e-9);
 sea.update(0);
 assert.equal(travel.value,0);
 sea.dispose();
 sea.mesh.geometry.dispose();
 (sea.mesh.material as T.Material).dispose();
});
test('wake history remains in world space, follows the shared waves and fades after takeoff',()=>{
 const world=new World(),wake=world.root.getObjectByName('World-space wake / spreading foam ribbons') as T.Mesh;
 const start=new T.Vector3(harborRunway.x,1,harborRunway.z);
 for(let i=0;i<30;i++){start.x+=.4;world.update(1/60,start,-Math.PI/2,24,true);}
 const p=wake.geometry.attributes.position,o=wake.geometry.attributes.opacity;assert.ok(Array.from(o.array).some(n=>n>0));
 const oldX=p.getX(10);start.x+=70;world.update(1/60,start,-Math.PI/2,30,false);assert.ok(Math.abs(p.getX(10)-oldX)<.001);
 for(let i=0;i<700;i++)world.update(1/60,start,0,30,false);assert.ok(Array.from(o.array).every(n=>n===0));
 world.update(1/60,new T.Vector3(start.x+600,1,start.z),0,0,false);assert.ok(Array.from(o.array).every(n=>n===0));
});
test('lacquer has a smooth independent clearcoat while fabric and cavity shading stay distinct',()=>{
 const normal=new T.Texture(),rough=new T.Texture(),paint=new T.MeshPhysicalMaterial({name:'Hull lacquer',normalMap:normal,roughnessMap:rough,roughness:.6});paint.normalScale.set(.38,.38);
 prepareAircraftSurface(paint,true);assert.ok(paint.clearcoat>=.3&&paint.clearcoat<=.6);assert.ok(paint.clearcoatRoughness>=.16&&paint.clearcoatRoughness<=.24);assert.ok(paint.roughness>=.8);assert.equal(paint.clearcoatNormalMap,null);assert.ok(paint.normalScale.x<.25);assert.equal(paint.metalness,0);assert.equal(paint.vertexColors,false);
 const fabric=new T.MeshPhysicalMaterial({name:'M5 wing fabric',clearcoat:.8});prepareAircraftSurface(fabric,false);assert.equal(fabric.clearcoat,0);assert.ok(fabric.roughness>=.85&&fabric.roughness<=1);
 const alloy=new T.MeshPhysicalMaterial({name:'Brushed duralumin alloy',roughnessMap:rough});prepareAircraftSurface(alloy,false);assert.ok(alloy.roughness>=.9,'authored roughness must not be multiplied into a chrome-like surface twice');assert.equal(alloy.clearcoat,0);
 paint.dispose();fabric.dispose();alloy.dispose();normal.dispose();rough.dispose();
});

test('imported steel and fabric become physical surfaces while keeping texture ownership and material flags',()=>{
 const texture=new T.Texture(),source=new T.MeshStandardMaterial({name:'M5 brushed alloy',map:texture,roughness:.4,metalness:.8,side:T.DoubleSide}),material=physicalAircraftMaterial(source) as T.MeshPhysicalMaterial;
 assert.ok(material instanceof T.MeshPhysicalMaterial);assert.equal(material.map,texture);assert.equal(material.side,T.DoubleSide);assert.ok('PHYSICAL' in material.defines);prepareAircraftSurface(material,false);assert.ok(material.anisotropy>0);assert.equal(material.clearcoat,0);assert.equal(physicalAircraftMaterial(material),material);source.dispose();material.dispose();texture.dispose();
});

test('shared aircraft material keeps baked contact on one fitting and neutral visibility on an unbaked sibling',()=>{
 const source=new T.MeshStandardMaterial({name:'Satin metal fittings'}),root=new T.Group();
 const shaded=new T.BoxGeometry(),open=new T.BoxGeometry();
 const encoded=new Uint8Array(shaded.getAttribute('position').count*4).fill(128);
 shaded.setAttribute('color',new T.Uint8BufferAttribute(encoded,4,true));
 const first=new T.Mesh(shaded,source),second=new T.Mesh(open,source);
 root.add(first,second);
 const prepared=prepareAircraftMeshes(root,false,4);
 assert.equal(prepared.size,1);
 assert.equal(first.material,second.material);
 assert.equal(first.material.userData.aircraftSurface,true);
 assert.equal(shaded.hasAttribute('color'),false);
 assert.equal(shaded.getAttribute('aircraftAO').getX(0),128/255);
 assert.equal(open.getAttribute('aircraftAO').getX(0),1);
 shaded.dispose();open.dispose();first.material.dispose();
});

test('spray and wake share daylight brightness instead of glowing at night',()=>{
 const world=new World();const spray=world.root.getObjectByName('Hull and float spray / gravity particles') as T.Points<T.BufferGeometry,T.ShaderMaterial>;
 const wake=world.root.getObjectByName('World-space wake / spreading foam ribbons') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
 world.setTimeOfDay(0,0);assert.equal(spray.material.uniforms.foamBrightness.value,1);
 world.setTimeOfDay(0,1);assert.ok(spray.material.uniforms.foamBrightness.value>.1&&spray.material.uniforms.foamBrightness.value<.3);
 assert.equal(wake.material.uniforms.foamBrightness.value,spray.material.uniforms.foamBrightness.value);
});

test('MC.72 polished cooler reflects more sky than lacquer without emitting light',()=>{
 const paint=new T.MeshPhysicalMaterial({name:'MC72 Italian racing lacquer'});
 const brass=new T.MeshPhysicalMaterial({name:'MC72 brass surface radiators'});
 for(const m of [paint,brass])prepareAircraftSurface(m,true,true);
 assert.equal(paint.metalness,0);
 assert.ok(brass.metalness>.9&&brass.roughness<paint.roughness&&brass.roughness>.2);
 assert.ok(brass.envMapIntensity>paint.envMapIntensity);
 assert.equal(brass.emissive.getHex(),0);
 paint.dispose();brass.dispose();
});
