import {fleetFinish} from './FleetFinish.ts';
import * as T from 'three';
import {skinField} from './SkinGrain.ts';
import {repairAircraftTangents} from './AircraftGeometry.ts';

/** Upgrade GLTF standard surfaces so metal anisotropy and fabric specular controls really apply. */
export function physicalAircraftMaterial(source:T.Material){
 if(source instanceof T.MeshPhysicalMaterial||!(source instanceof T.MeshStandardMaterial))return source;
 const material=new T.MeshPhysicalMaterial();T.MeshStandardMaterial.prototype.copy.call(material,source);
 material.defines={STANDARD:'',PHYSICAL:''};return material;
}

/** All fleet exports store indirect visibility in COLOR_0, independently of paint.
 * Older fittings without a bake receive open-sky visibility, including when
 * they share a material with a baked mesh. */
export function prepareAircraftMeshes(root:T.Object3D,racer:boolean,maxAnisotropy:number,skySpecular?:T.IUniform<number>,service=''){
 const upgraded=new Map<T.Material,T.Material>();
 function finish(source:T.Material){
  const existing=upgraded.get(source);
  if(existing)return existing;
  const material=physicalAircraftMaterial(source);
  if(material instanceof T.MeshPhysicalMaterial){
   prepareAircraftSurface(material,true,racer,skySpecular,service);
   if(material.transparent)material.depthWrite=false;
   for(const texture of [material.map,material.normalMap,material.roughnessMap,material.metalnessMap]){
    if(texture&&texture.anisotropy!==maxAnisotropy){
     texture.anisotropy=maxAnisotropy;
     texture.needsUpdate=true;
    }
   }
  }
  upgraded.set(source,material);
  return material;
 }
 root.traverse(mesh=>{
  if(!(mesh instanceof T.Mesh))return;
  const geometry=mesh.geometry;
  repairAircraftTangents(geometry);
  if(!geometry.hasAttribute('aircraftAO')){
   const baked=geometry.getAttribute('color');
   geometry.setAttribute('aircraftAO',baked??new T.Uint8BufferAttribute(new Uint8Array(geometry.getAttribute('position').count).fill(255),1,true));
   geometry.deleteAttribute('color');
  }
  mesh.material=Array.isArray(mesh.material)?mesh.material.map(finish):finish(mesh.material);
  mesh.castShadow=Array.isArray(mesh.material)?mesh.material.some(m=>!m.transparent):!mesh.material.transparent;
  mesh.receiveShadow=true;
 });
 for(const [source,material] of upgraded)if(source!==material)source.dispose();
 return new Set(upgraded.values());
}

/** Keep cavity shading in indirect light; sunlight and lacquer highlights stay intact. */
export function prepareAircraftSurface(material:T.MeshPhysicalMaterial,hasAO:boolean,racer=false,skySpecular:T.IUniform<number>={value:1},service='') {
 material.userData.aircraftSurface=true;
 const name=material.name.toLowerCase();
 const propellerMetal=/mc72.*propeller.*alloy/.test(name);
 if(propellerMetal){
  // Satin metal retains directional glints without a mirror-like blade face.
  material.color.setRGB(.46,.48,.47);material.metalness=.8;
  material.roughness=.48;material.clearcoat=0;material.anisotropy=.10;
  material.emissive.setHex(0);material.emissiveIntensity=0;
 }else if(name==='gloster golden metallic skin'){
  material.metalness=.93;material.roughness=1;material.clearcoat=0;material.anisotropy=.29;
 }else if(/lacquer|enamel/.test(name)){
  // Pigmented paint stays dielectric. A restrained varnish sits over the worked skin.
  material.metalness=0;material.roughness=material.roughnessMap?.94:.34;
  material.clearcoat=/structural|ivory|white|bottom/.test(name)?.32:.56;
  const skinRoughness=/wing|tailplane/.test(name)?.29:/cowling/.test(name)?.21:.24;
  material.clearcoatRoughness=/structural|bottom/.test(name)?.32:skinRoughness;material.ior=1.48;material.specularIntensity=.92;
  if(material.normalMap)material.normalScale.multiplyScalar(.45);
 }else if(/radiator|散热/.test(name)){
  material.metalness=.79;material.roughness=material.roughnessMap?.90:.40;
  material.anisotropy=.42;material.clearcoat=0;
 }else if(/brass|bronze|polished hub/.test(name)){
  material.roughness=material.roughnessMap?.88:.36;material.metalness=.78;material.clearcoat=0;material.anisotropy=.24;
 }else if(/mahogany|varnished|walnut|spruce/.test(name)){
  material.metalness=0;material.roughness=material.roughnessMap?.96:.42;material.clearcoat=.28;material.clearcoatRoughness=.29;material.anisotropy=.16;
 }else if(/fabric|doped linen/.test(name)){
  material.metalness=0;material.roughness=material.roughnessMap?1:.88;material.clearcoat=0;material.specularIntensity=.35;material.sheen=.23;material.sheenColor.setHex(0xe3ddca);material.sheenRoughness=.85;
 }else if(name==='painted planing bottom'||name==='trim dope'){
  material.metalness=0;material.roughness=name==='trim dope'?.57:.43;material.clearcoat=.17;material.clearcoatRoughness=.33;
 }else if(/leather|interior|intake shadow|upholstery/.test(name)){
  material.metalness=0;material.clearcoat=0;material.roughness=Math.max(.78,material.roughness);material.specularIntensity=.5;
 }else if(/steel|alloy|rigging|tension wire|satin metal/.test(name)){
  material.metalness=.82;material.roughness=material.roughnessMap?.95:/dark|steel|rigging|wire/.test(name)?.47:.28;material.clearcoat=0;material.anisotropy=.28;
 }
 if(name.includes('glass')||name==='triplex windscreen'){
  material.color.setRGB(.90,.94,.93);material.opacity=.22;material.depthWrite=false;
  material.metalness=0;material.roughness=.13;material.clearcoat=.25;material.clearcoatRoughness=.18;
 }
 if(name==='m5 light grey fabric'||name==='m5 doped linen rib tapes'){
  material.color.multiply(new T.Color(.99,.945,.836));
  material.sheenColor.setHex(0xf4e4bf);
 }
 if(name==='gloster golden metallic skin'){
  material.color.multiply(new T.Color(.96,.88,.75));
  material.anisotropy=.36;
 }
 if(name==='mc72 float deck fittings'){material.metalness=.74;material.roughness=.38;}
 const mixedSkin=racer&&name==='s6 mixed manufactured skin';
 const racingRed=name==='mc72 italian racing lacquer'||name==='mc72 root fairing lacquer';
 const racePaint=racer&&!racingRed&&/enamel|lacquer|ivory markings|rudder green|rudder dope|race serial|race numerals/.test(name);
 if(racingRed){
  material.metalness=0;material.roughness=material.roughnessMap?.98:.36;
  material.clearcoat=.50;material.clearcoatRoughness=.27;material.specularIntensity=.94;
 }else if(racePaint){
  material.metalness=0;material.roughness=.58;material.clearcoat=.035;
  material.clearcoatRoughness=.54;material.specularIntensity=.52;
 }else if(mixedSkin){
  material.metalness=1;material.clearcoat=0;
 }else if(racer&&/brushed duralumin|brass cooling skin|aluminium cooling skin|surface radiators|copper brass radiator|bronze belly/.test(name)){
  material.metalness=.91;material.roughness=material.roughnessMap?.88:.32;
  material.clearcoat=0;material.anisotropy=.32;
 }
 material.clearcoatNormalMap=null;
 material.envMapIntensity=propellerMetal?.62:/lacquer|enamel/.test(name)?.96:/alloy|brass|bronze|gloster golden/.test(name)?1:.8;
 const brassCooler=/^mc72 (brass surface radiators|bronze belly oil radiator)$/.test(name);
 if(brassCooler){
  material.metalness=.96;material.roughness=material.roughnessMap?.74:.255;
  material.anisotropy=.49;material.envMapIntensity=1.16;
 }
 if(hasAO)material.vertexColors=false;
 const m5Hull=name.includes('m5 mahogany');
 if(m5Hull){material.clearcoat=.52;material.clearcoatRoughness=.22;}
 const finish=/mahogany|wooden|walnut|varnished|spruce/.test(name)?'wood':/radiator|cooling skin/.test(name)?'radiator':/fabric|doped linen/.test(name)?'fabric':/lacquer|enamel/.test(name)?'paint':'';
 const rolledMetal=!propellerMetal&&/brushed duralumin|satin metal fittings|gloster golden metallic skin/.test(name);
 const formedSkin=mixedSkin||racingRed||name==='gloster golden metallic skin'||name==='wing lacquer'||name==='cowling lacquer'||name==='brushed duralumin alloy';
 const detail=fleetFinish(name,service);
 const linenWing=name==='m5 light grey fabric'||name==='m5 doped linen rib tapes'||name==='doped linen';
 const variedFinish=finish==='paint'||finish==='wood'||finish==='radiator'||mixedSkin||rolledMetal;
 // Scene.environment supplies its own intensity, so scale the reflected lobe
 // in the shader as well as roughening the material in the flight model.
 material.onBeforeCompile=shader=>{
  shader.uniforms.aircraftSkySpecular=skySpecular;
  shader.uniforms.motionTag=(skySpecular as T.IUniform<number>&{motion?:T.IUniform<number>}).motion??{value:0};
  shader.fragmentShader='uniform float motionTag;\n'+shader.fragmentShader;
  shader.fragmentShader='uniform float aircraftSkySpecular;\n'+shader.fragmentShader.replace(
   '#include <aomap_fragment>',`#include <aomap_fragment>
   // Open water contributes cooler, weaker bounce than the unobstructed sky.
   // Use world-space orientation so the gradient moves across a banking airframe.
   float skyFacing=smoothstep(-.65,.85,inverseTransformDirection(normal,viewMatrix).y);
   reflectedLight.indirectDiffuse*=mix(vec3(.65,.72,.76),vec3(1.04,1.035,1.02),skyFacing);
   reflectedLight.indirectSpecular*=aircraftSkySpecular;
   #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect*=aircraftSkySpecular;
   #endif`);
  if(brassCooler){
   // Keep the polished lobe tied to incident radiance, even in the hangar.
   shader.fragmentShader=shader.fragmentShader.replace('reflectedLight.indirectSpecular*=aircraftSkySpecular;',
    'reflectedLight.indirectSpecular*=aircraftSkySpecular*(1.+.19*smoothstep(.52,.98,aircraftSkySpecular));');
  }
  if(racingRed){
   // Lift the lacquer in linear space, preserving dark seams and neutral decals.
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float vermilion=smoothstep(.025,.20,diffuseColor.r-max(diffuseColor.g,diffuseColor.b));
    vec3 blush=diffuseColor.rgb*vec3(1.035,1.09,1.07)+diffuseColor.r*vec3(.0,.044,.033);
    diffuseColor.rgb=mix(diffuseColor.rgb,blush,vermilion);`);
  }
  if(mixedSkin||racePaint){
   // N247 carries bare alloy and blue paint in the same primitive. The baked
   // metalness channel separates the finishes even across a single triangle.
   shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',
    '#include <metalnessmap_fragment>\n'+(mixedSkin?
     'roughnessFactor=mix(max(roughnessFactor,.55),clamp(roughnessFactor,.24,.36),smoothstep(.15,.76,metalnessFactor));':
     'roughnessFactor=clamp(.48+.28*roughnessFactor,.48,.72);'));
  }
  // Preserve broad changes of finish across the airframe at chase-camera distance.
  // Object-space variation is stable as the aircraft and camera travel together.
  if(finish||variedFinish||formedSkin){
   shader.vertexShader='varying vec3 finishPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfinishPoint=position;');
   shader.fragmentShader='varying vec3 finishPoint;\n'+shader.fragmentShader;
  }
  if(variedFinish){
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    float finishVariation=sin(finishPoint.z*2.1+.45*sin(finishPoint.x*2.3))*cos(finishPoint.x*1.7+finishPoint.y);
    roughnessFactor=clamp(roughnessFactor+.045*finishVariation,.09,1.);`);
  }
  if(rolledMetal){
   // Finish runs lengthwise on worked sheet. At flight distance the fine
   // brushing integrates into a broad reflection instead of bright streaks.
   shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    float brushAxis=(finishPoint.x+.7*finishPoint.y)*104.+.09*sin(finishPoint.z*3.);
    float brushDetail=cos(brushAxis*6.28318)*(1.-smoothstep(.12,.52,fwidth(brushAxis)));
    roughnessFactor=clamp(roughnessFactor+.024*brushDetail,.18,.89);`);
  }
  if(formedSkin){
   shader.uniforms.skinField=skinField;
   shader.fragmentShader='uniform sampler2D skinField;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    vec2 wearUV=vec2(finishPoint.z+.16*finishPoint.x,finishPoint.x+.83*finishPoint.y)*.43;
    float wear=(texture2D(skinField,wearUV).r-.5)*(1.-smoothstep(6.,24.,length(vViewPosition)));
    roughnessFactor=clamp(roughnessFactor+.34*wear,.08,1.);`);
   // Slight pillowing between sheet attachments turns the reflected horizon as
   // the aircraft banks. Height is in model metres and vanishes below pixel size.
   shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec2 panelStation=vec2(finishPoint.x*1.46+.08*finishPoint.z,finishPoint.z*1.13+.34*finishPoint.y);
    vec2 panelEdge=sin(3.14159*panelStation);
    float skinHeight=.00019*wear+.0048*panelEdge.x*panelEdge.x*panelEdge.y*panelEdge.y
        *(1.-smoothstep(.12,.43,max(fwidth(panelStation.x),fwidth(panelStation.y))));
    vec3 skinDx=dFdx(-vViewPosition),skinDy=dFdy(-vViewPosition);
    vec3 skinU=cross(skinDy,normal),skinV=cross(normal,skinDx);
    float skinDet=dot(skinDx,skinU);
    if(abs(skinDet)>1.e-9)normal=normalize(normal-(dFdx(skinHeight)*skinU+dFdy(skinHeight)*skinV)/skinDet);`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>',
    '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nclearcoatNormal=normalize(mix(clearcoatNormal,normal,.72));\n#endif');
  }
  if(finish){
   const pattern=name.includes('varnished ash')?'finishPoint.y*59.+sin(finishPoint.x*6.+finishPoint.z*4.)*.58+sin(finishPoint.y*53.+finishPoint.x*11.)*.16':finish==='wood'?'finishPoint.y*72.+sin(finishPoint.x*5.+finishPoint.z*13.)*.53':
    finish==='radiator'?'(finishPoint.x+finishPoint.y)*55.':
    finish==='fabric'?'(finishPoint.x+finishPoint.y)*240.':'finishPoint.z*2.7+sin(finishPoint.x*2.+finishPoint.y*3.)*.32';
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float grainAxis=${pattern};
    float finishDetail=cos(grainAxis*6.28318)*(1.-smoothstep(.15,.55,fwidth(grainAxis)));
    ${finish==='fabric'?'finishDetail*=cos(finishPoint.z*1400.)*(1.-smoothstep(.9,3.1,fwidth(finishPoint.z*1400.)));':''}
    diffuseColor.rgb*=1.+finishDetail*${finish==='wood'?'.14':finish==='radiator'?'.12':finish==='fabric'?'.07':'.009'};`);
   if(linenWing){
    // Fabric sags between ribs. Change the lighting normal so the relief
    // follows the sun through a bank, including underneath the upper wing.
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
     float ribPhase=finishPoint.x*6.283185/${name==='doped linen'?'.39':'.33'};
     float ribVisibility=1.-smoothstep(.6,2.6,fwidth(ribPhase));
     float ribSlope=.064*sin(ribPhase)*ribVisibility;
     vec3 surfaceX=dFdx(-vViewPosition),surfaceY=dFdy(-vViewPosition);
     vec3 acrossX=cross(surfaceY,normal),acrossY=cross(normal,surfaceX);
     float area=dot(surfaceX,acrossX);
     if(abs(area)>1e-9){
      vec3 spanGradient=(acrossX*dFdx(finishPoint.x)+acrossY*dFdy(finishPoint.x))/area;
      normal=normalize(normal-ribSlope*spanGradient*clamp(length(spanGradient),0.,1.));
     }`);
    if(name!=='doped linen')shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
     if(finishPoint.y>2.05){
      float r=length(vec2(abs(finishPoint.x)-3.64,finishPoint.z+.47));
      float aa=max(.001,fwidth(r));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.028,.19,.11),1.-smoothstep(.54-aa,.54+aa,r));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.82,.75),1.-smoothstep(.35-aa,.35+aa,r));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.47,.028,.019),1.-smoothstep(.17-aa,.17+aa,r));
     }`);
   }
   if(m5Hull){
    // Paint follows the hull stations on either side, including the upsweep at the bow.
    shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
     if(abs(finishPoint.x)<.85){
      float station=finishPoint.z;
      float chine=-.45+.38*pow(abs(station)/4.2,2.);
      float trim=.22+.12*pow(abs(station)/4.2,2.);
      float aa=max(.004,fwidth(finishPoint.y));
      float grainPhase=finishPoint.y*98.+.8*sin(station*2.3)+finishPoint.x*6.;
      float grain=.5+.5*sin(grainPhase)*(1.-smoothstep(.9,3.1,fwidth(grainPhase)));
      vec3 wood=mix(vec3(.205,.049,.019),vec3(.285,.080,.030),grain*.55+.25);
      diffuseColor.rgb=mix(vec3(.84,.84,.77),wood,smoothstep(chine-aa,chine+aa,finishPoint.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.83,.59,.21),1.-smoothstep(.006,.009+aa,abs(finishPoint.y-trim)));

     }`);
   }
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+finishDetail*.035,.08,1.);');
  }
  if(detail)shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',detail+'\n#include <lights_physical_fragment>');
  if(finish==='fabric'){
   // A small fraction of daylight passes through doped linen where the
   // light is behind the wing. Baked enclosure still masks bays and roots.
   shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
     float backlight=max(0.,-dot(normal,directionalLights[0].direction));
     reflectedLight.indirectDiffuse+=diffuseColor.rgb*directionalLights[0].color*(.040*backlight*backlight*aircraftSkySpecular);
    #endif`);
  }
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
   'roughnessFactor=mix(roughnessFactor,max(.86,roughnessFactor),(1.-aircraftSkySpecular)*.52);\n#include <normal_fragment_begin>');
  if(finish==='radiator'){
   // A bank of narrow cooling channels has a broader specular footprint
   // once several grooves project into the same pixel.
   shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec3 grooveDx=dFdx(normal),grooveDy=dFdy(normal);
    float grooveVariance=min(.08,.18*(dot(grooveDx,grooveDx)+dot(grooveDy,grooveDy)));
    roughnessFactor=sqrt(min(1.,roughnessFactor*roughnessFactor+grooveVariance));`);
  }
  if(finish==='paint'&&!racePaint){
   // Let the authored panel roughness modulate the varnish lobe as well as the substrate.
   shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
    #ifdef USE_CLEARCOAT
     float exposedCoat=smoothstep(.54,.94,aircraftSkySpecular);
     material.clearcoatRoughness=clamp(material.clearcoatRoughness+(roughnessFactor-.40)*.19-.025*exposedCoat,.17,.88);
     material.clearcoat=min(1.,material.clearcoat*(1.+.22*exposedCoat));
    #endif`);
   shader.fragmentShader=shader.fragmentShader.replace('vec3 totalDiffuse =',`
    #ifdef USE_CLEARCOAT
     clearcoatSpecularDirect*=1.+.20*exposedCoat;
    #endif
    vec3 totalDiffuse =`);
  }
  // Preserve a finite base image even at singular thin-metal highlight directions.
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`#include <opaque_fragment>
   #if NUM_DIR_LIGHTS > 0
    float facing=dot(normal,directionalLights[0].direction);
    float wingLight=1.22*smoothstep(.02,.89,facing);
    vec3 pigment=diffuseColor.rgb*(vec3(.42,.45,.68)+wingLight*vec3(.97,.83,.76));
    float outline=1.-smoothstep(.03,.19,abs(dot(normal,normalize(vViewPosition))));
    float daylightPaint=aircraftSkySpecular*smoothstep(.35,1.55,directionalLights[0].color.r);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,pigment,.14*daylightPaint*(1.-metalnessFactor));
    gl_FragColor.rgb*=1.-.19*outline*daylightPaint;
   #endif
   if(any(isnan(gl_FragColor.rgb))||any(isinf(gl_FragColor.rgb)))gl_FragColor.rgb=diffuseColor.rgb*.2;
   if(motionTag>.5&&gl_FragColor.a>.999)gl_FragColor.a=4.;
   gl_FragColor.rgb=clamp(gl_FragColor.rgb,vec3(0.),vec3(64.));`);
  if(!hasAO)return;
  shader.vertexShader='attribute vec4 aircraftAO; varying float vAircraftAO;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvAircraftAO=aircraftAO.r;');
  shader.fragmentShader='varying float vAircraftAO;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
   float aircraftOcclusion=clamp(vAircraftAO,.27,1.);
   reflectedLight.indirectDiffuse*=aircraftOcclusion;
   #if defined(USE_ENVMAP) && defined(STANDARD)
    float aircraftNV=saturate(dot(geometryNormal,geometryViewDir));
    reflectedLight.indirectSpecular*=computeSpecularOcclusion(aircraftNV,aircraftOcclusion,material.roughness);
   #endif
   #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect*=aircraftOcclusion;
   #endif
   #ifdef USE_SHEEN
    sheenSpecularIndirect*=aircraftOcclusion;
   #endif`);
 };
 material.customProgramCacheKey=()=> 'aircraft-finish-v16-'+racingRed+'-'+brassCooler+'-'+(detail?name+service:'')+'-'+rolledMetal+'-'+linenWing+'-'+(name==='doped linen')+'-'+formedSkin+'-'+m5Hull+'-'+finish+'-'+hasAO+'-'+racePaint+'-'+mixedSkin+'-'+name.includes('varnished ash');material.needsUpdate=true;
}

export function aircraftReflectionStrength(night:number,visibleLight:number,rain:number){
 return T.MathUtils.lerp(.28,1,visibleLight)*(1-.64*night*rain);
}
