import * as T from 'three';

interface Sea { heightAt(x:number,z:number,time?:number):number }

/** Main keel, port stabiliser, starboard stabiliser, rain. These are three
 * separate contact patches on a boat hull, not a pair of load-bearing floats. */
export class RedwingFilm {
 readonly value=new T.Vector4(0,0,0,0);
 // Average the short wetted patch separately from the slow drying of paint.
 readonly contact=new T.Vector4(0,0,0,0);
 readonly night={value:0};
 private point=new T.Vector3();
 reset(){this.value.set(0,0,0,0);this.contact.set(0,0,0,0);}
 update(dt:number,pose:T.Object3D,sea:Sea,speed:number,rain:number,sceneTime?:number){
  if(dt<=0)return;
  const time=Math.min(.1,dt);
  this.contact.w=T.MathUtils.smoothstep(speed,1,24);
  for(let i=0;i<3;i++){
   let target=0;
   if(pose.position.y<3){
    const tip=i!==0;
    const p=this.point.set(tip?(i===1?-4.12:4.12):0,tip?-.59:-.87,tip?-.76:-1.1)
      .applyQuaternion(pose.quaternion).add(pose.position);
    const depth=sea.heightAt(p.x,p.z,sceneTime)-p.y;
    target=T.MathUtils.smoothstep(depth,-.045,.075);
    if(tip){
     // A single crest at the float centre should not light the entire float.
     const dx=.42*(2*(pose.quaternion.x*pose.quaternion.z+pose.quaternion.w*pose.quaternion.y));
     const dz=.42*(1-2*(pose.quaternion.x**2+pose.quaternion.y**2));
     const dy=.42*(2*(pose.quaternion.y*pose.quaternion.z-pose.quaternion.w*pose.quaternion.x));
     const fore=sea.heightAt(p.x-dx,p.z-dz,sceneTime)-p.y+dy;
     const aft=sea.heightAt(p.x+dx,p.z+dz,sceneTime)-p.y-dy;
     target=.5*target+.25*(T.MathUtils.smoothstep(fore,-.045,.075)+T.MathUtils.smoothstep(aft,-.045,.075));
    }
    const contact=T.MathUtils.damp(this.contact.getComponent(i),target,tip?13:24,time);
    this.contact.setComponent(i,contact<.002?0:contact);
    const spray=T.MathUtils.smoothstep(speed,3,19)*(1-T.MathUtils.smoothstep(-depth,.02,.32));
    target=Math.max(target,.64*spray);
   }
   else this.contact.setComponent(i,0);
   const previous=this.value.getComponent(i);
   this.value.setComponent(i,T.MathUtils.damp(previous,target,target>previous?9:.088+.002*speed,time));
  }
  this.value.w=T.MathUtils.damp(this.value.w,rain,rain>this.value.w?.8:.063,time);
 }
}

/** Fit one steady stern light to the actual trailing edge. NPC meshes
 * combine all surfaces, so sample their centreline and attach outside LOD. */
export function fitTailLight(root:T.Object3D,night:T.IUniform<number>){
 const rudder=root.getObjectByName('Rudder');
 const skin=rudder??root.getObjectByName('AirframeNear')??root;
 const parent=rudder??root;
 root.updateWorldMatrix(true,true);
 const inverse=parent.matrixWorld.clone().invert();
 const anchor=new T.Vector3(),point=new T.Vector3();
 let best=-Infinity;
 skin.traverse(node=>{
  if(!(node instanceof T.Mesh))return;
  const vertices=node.geometry.getAttribute('position');
  const toParent=inverse.clone().multiply(node.matrixWorld);
  for(let i=0;i<vertices.count;i++){
   point.fromBufferAttribute(vertices,i).applyMatrix4(toParent);
   if(Math.abs(point.x)>.13)continue;
   const score=point.z+.08*point.y-Math.abs(point.x)*.5;
   if(score>best){best=score;anchor.copy(point);}
  }
 });
 if(!Number.isFinite(best))return;
 const lights=new T.Group();
 lights.name='Single tail lamp';
 const glass=new T.SphereGeometry(1,16,10);
 const quad=new T.PlaneGeometry(1,1);
 const colour=new T.Color(0xffe2b4),aft=new T.Vector3(0,0,1);
  const lens=new T.Mesh(glass,new T.MeshPhysicalMaterial({
   color:colour.clone().multiplyScalar(.38),roughness:.22,clearcoat:.72,clearcoatRoughness:.15
  }));
  lens.position.copy(anchor).addScaledVector(aft,.014);
  lens.scale.set(.047,.043,.085);
  const lamp=new T.Mesh(quad,new T.ShaderMaterial({
   uniforms:{rwNight:night,tint:{value:colour}},
   blending:T.AdditiveBlending,transparent:true,depthWrite:false,
   vertexShader:`#include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec2 area;
    void main(){
     area=uv*2.-1.;
     vec4 p=modelViewMatrix[3];
     p.xy+=position.xy*.54;
     p.z+=.075;
     gl_Position=projectionMatrix*p;
     #include <logdepthbuf_vertex>
    }`,
   fragmentShader:`#include <logdepthbuf_pars_fragment>
    varying vec2 area;uniform vec3 tint;uniform float rwNight;
    void main(){
     float r=dot(area,area);
     float core=exp(-106.*r);
     float halo=exp(-6.3*r);
     gl_FragColor=vec4((mix(tint,vec3(1.),core*.57)*core*2.3+tint*halo*.13)*rwNight,1.);
     #include <logdepthbuf_fragment>
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`
  }));
  lamp.position.copy(lens.position);
  lights.add(lens,lamp);
 parent.add(lights);
}

function continuousCables(m:T.MeshPhysicalMaterial){
 // Maintain a readable diameter in the current render target. Orthographic
 // inspections, close shots, and the geometry used to cast shadows keep scale.
 const viewport=new T.Vector4(),pixelPitch={value:0};
 m.onBeforeRender=renderer=>{
  renderer.getCurrentViewport(viewport);
  pixelPitch.value=1.46/Math.max(1,viewport.w);
 };
 const base=m.onBeforeCompile,key=m.customProgramCacheKey();
 m.customProgramCacheKey=()=>key+'-redwing-wire';
 m.onBeforeCompile=(shader,renderer)=>{
  base.call(m,shader,renderer);
  shader.uniforms.rwPitch=pixelPitch;
  shader.vertexShader='uniform float rwPitch;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   if(isPerspectiveMatrix(projectionMatrix)){
    float depth=-(modelViewMatrix*vec4(position,1.)).z;
    float radius=depth*rwPitch/projectionMatrix[1][1];
    transformed+=normal*clamp(radius-.007,0.,.024);
   }`);
 };
}

// Tileable gradient of a band-limited, seeded height field. Separate from
// the structural normal: orange peel catches light above the enamel.
function varnish(){
 const dim=256, bytes=new Uint8Array(dim*dim*4);
 let seed=311;
 const heights=new Float32Array(dim*dim);
 for(let i=0;i<heights.length;i++){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  heights[i]=seed/4294967296;
 }
 const h=(x:number,y:number)=>heights[(y&255)*dim+(x&255)];
 for(let y=0;y<dim;y++)for(let x=0;x<dim;x++){
  const k=4*(y*dim+x);
  bytes[k]=Math.round(127.5+54*(h(x-1,y)-h(x+1,y))+14*(h(x-4,y)-h(x+4,y)));
  bytes[k+1]=Math.round(127.5+54*(h(x,y-1)-h(x,y+1))+14*(h(x,y-4)-h(x,y+4)));
  bytes[k+2]=255;bytes[k+3]=255;
 }
 const map=new T.DataTexture(bytes,dim,dim);
 map.name='Redwing • varnish microrelief';
 map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(12,4);
 map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
 map.needsUpdate=true;return map;
}

export function dressRedwing(materials:Iterable<T.Material>,film:RedwingFilm){
 const coat=varnish();
 for(const m of materials){
  if(!(m instanceof T.MeshPhysicalMaterial))continue;
  if(m.name==='Steel rigging'){continuousCables(m);continue;}
  if(m.name==='Bronze exhaust shields'){m.color.setRGB(.29,.107,.048);m.metalness=.76;m.roughness=.355;continue;}
  if(m.name==='Machined engine alloy'){m.roughness=.285;m.metalness=.84;continue;}
  if(m.name==='Golden varnished propeller'){
   m.color.setRGB(.44,.207,.083);m.clearcoat=.41;
   const paint=m.onBeforeCompile,woodKey=m.customProgramCacheKey();
   m.customProgramCacheKey=()=>woodKey+'-redwing-ash';
   m.onBeforeCompile=(shader,renderer)=>{
    paint.call(m,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
     float rwBlade=abs(finishPoint.x);
     float rwAa=max(fwidth(rwBlade),.001);
     float rwBrass=smoothstep(.89-rwAa,.89+rwAa,rwBlade);
     float rwGrowth=finishPoint.y*238.+finishPoint.z*117.+sin(8.*rwBlade+finishPoint.y*31.)*1.9;
     float rwGrain=sin(rwGrowth)*(1.-smoothstep(.48,2.7,fwidth(rwGrowth)))*(1.-rwBrass);
     diffuseColor.rgb*=1.+.15*rwGrain;
     roughnessFactor+=.045*rwGrain;
     float rwPaint=1.-smoothstep(.011-rwAa,.011+rwAa,abs(rwBlade-.853));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.71,.45,.16),rwBrass);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.64,.43),rwPaint);
     metalnessFactor=mix(metalnessFactor,.66,rwBrass);
     #include <normal_fragment_begin>`);
   };
   continue;
  }
  if(!m.name.endsWith(' lacquer')||!m.normalMap)continue;
  const wing=m.name==='Wing lacquer',body=m.name==='Hull lacquer',pontoon=m.name==='Float lacquer',motor=m.name==='Cowling lacquer';
  m.normalScale.setScalar(wing?.86:.55);
  m.clearcoatNormalMap=coat;m.clearcoatNormalScale.setScalar(.146);
  m.clearcoat=wing?.51:motor?.64:body?.71:.58;m.clearcoatRoughness=wing?.312:motor?.244:body?.217:.26;
  m.specularIntensity=.99;m.envMapIntensity=1.08;
  const base=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'-redwing-film-4-'+m.name;
  m.onBeforeCompile=(shader,renderer)=>{
   base.call(m,shader,renderer);
   shader.uniforms.redwingFilm=film;
   shader.uniforms.rwNight=film.night;
   shader.fragmentShader='uniform vec4 redwingFilm;uniform float rwNight;\n'+shader.fragmentShader;
   if(wing){
    // Resolve the face in local space so rolling the aircraft can't flip the markings.
    shader.vertexShader='varying float rwUp;\n'+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\nrwUp=normal.y;');
    shader.fragmentShader='varying float rwUp;\n'+shader.fragmentShader;
   }
   const print=wing?`
    float rwInk=0.;
    #ifdef USE_ROUGHNESSMAP
     float rwMask=smoothstep(.025,.975,texelRoughness.b);
     float rwCover=smoothstep(-.08,.08,rwUp);
     vec3 rwRed=vec3(.485,.0103,.0091)*pow(max(.01,texelRoughness.r/.65),2.2);
     diffuseColor.rgb=mix(diffuseColor.rgb,rwRed,rwMask*(1.-rwCover));
     // The lower wing carries two inboard tricolour panels. Keep the
     // outboard red lacquer and navigation lenses exposed.
     float rwSpan=abs(finishPoint.x);
     float rwAA=max(.003,fwidth(rwSpan)*.7);
     float rwFlag=(1.-rwCover)*(smoothstep(4.24-rwAA,4.24+rwAA,rwSpan)-smoothstep(5.42-rwAA,5.42+rwAA,rwSpan));
     vec3 rwBand=mix(vec3(.019,.22,.077),vec3(.92,.844,.69),smoothstep(4.82-rwAA,4.82+rwAA,rwSpan));
     diffuseColor.rgb=mix(diffuseColor.rgb,rwBand*pow(max(.01,texelRoughness.r/.65),1.6),rwFlag);
     rwInk=rwMask*rwCover;
     // Only the ivory strokes are matte on the registration side.
     if(vRoughnessMapUv.x>.5)rwInk*=smoothstep(.045,.60,diffuseColor.g);
     roughnessFactor=mix(roughnessFactor,max(.56,roughnessFactor),rwInk);
    #endif`:'';
   const shell=body||pontoon;
   // Keep the boot stripe fixed to the boat while the wet boundary recedes.
   const line=shell?`
    float rwZ=finishPoint.z;
    float rwY=finishPoint.y;
    ${body?'':`
    float rwSheer=-.155+.042*(rwZ+.62)*(rwZ+.62);
    float rwPixel=max(.001,fwidth(rwY-rwSheer)*.68);
    float rwBelt=abs(rwY-rwSheer);
    float rwWidth=.012;
    float rwEdge=1.-smoothstep(rwWidth-rwPixel,rwWidth+rwPixel,rwBelt);
    float rwGold=1.-smoothstep(.006-rwPixel,.006+rwPixel,abs(rwY-rwSheer+rwWidth+.025));
    float rwEnd=1.-smoothstep(3.,4.,rwZ);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.75,.47),rwEdge*rwEnd);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.34,.064),rwGold*rwEnd);
    `}
    ${body?`
    // A swept ivory chine follows the rounded stem, then turns up aft of the step.
    float rwStem=1.-smoothstep(-4.22,-2.32,rwZ);
    float rwKeel=-.62+.348*rwStem+.063*smoothstep(-1.38,.62,rwZ)
       +.228*smoothstep(.606,.638,rwZ)+.425*smoothstep(.64,4.18,rwZ);
    float rwSeam=rwY-rwKeel;
    float rwBlur=max(.002,.65*fwidth(rwSeam));
    float rwIvory=1.-smoothstep(-rwBlur,rwBlur,rwSeam);
    float rwTexture=clamp(diffuseColor.r/mix(.49,.74,smoothstep(.05,.25,diffuseColor.g)),.32,1.07);
    diffuseColor.rgb=mix(vec3(.565,.009,.007),vec3(.95,.657,.366),rwIvory)*rwTexture;
    diffuseColor.rgb*=1.-.36*(1.-smoothstep(.002,.009+rwBlur,abs(rwSeam)));
    `:''}
    float rwLoad=${body?'redwingFilm.x':'(finishPoint.x<0.?redwingFilm.y:redwingFilm.z)'};
    float rwWaterline=${body?'-.47+.028*rwZ*rwZ':'-.38+.065*pow(abs(rwZ+.71),2.)'};
    rwWaterline+=.026*sin(rwZ*13.+finishPoint.x*8.)+.013*sin(rwZ*37.);
    float saltEdge=1.-smoothstep(.004,.033+fwidth(rwY),abs(rwY-rwWaterline));
    float salt=saltEdge*(.57+.38*sin(rwZ*21.+7.*finishPoint.x))*(1.-max(redwingFilm.w,rwLoad));
    salt*=1.-smoothstep(.009,.061,fwidth(rwY));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.74,.58),salt*.27);
    roughnessFactor+=.13*salt;
    float rwWet=max(redwingFilm.w*.68,rwLoad*(1.-smoothstep(rwWaterline-.12,rwWaterline+.24,rwY)));
   `:'float rwWet=redwingFilm.w*.68;';
   const tail=m.name==='Tailplane lacquer'?`
    float rwTail=abs(finishPoint.x);
    float rwBlur=max(.001,.6*fwidth(rwTail));
    float rwTrim=1.-smoothstep(.041-rwBlur,.041+rwBlur,abs(rwTail-1.192));
    float rwRib=1.-smoothstep(.009-rwBlur,.009+rwBlur,abs(fract(rwTail/.274+.5)-.5)*.274);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.61,.33),rwTrim);
    roughnessFactor=clamp(roughnessFactor+.08*rwRib,.1,1.);
    diffuseColor.rgb*=1.-.085*rwRib;`:'';
   shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',line+tail+print+`
    ${motor?`
     vec2 cowl=finishPoint.yz;
     float varnishAge=.5+.5*sin(31.*cowl.x+2.*sin(cowl.y*11.));
     float stain=smoothstep(.09,.32,abs(finishPoint.x))*(1.-smoothstep(.09,.26,abs(cowl.x)))*varnishAge;
     diffuseColor.rgb*=1.-stain*vec3(.22,.27,.32);
     roughnessFactor=mix(roughnessFactor,.19,stain*.57);`:''}
    diffuseColor.rgb*=1.-.145*rwWet;
    roughnessFactor=mix(roughnessFactor,max(.17,roughnessFactor*.51),rwWet*aircraftSkySpecular);
    #include <normal_fragment_begin>`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>',`
    #include <clearcoat_normal_fragment_maps>
    #ifdef USE_CLEARCOAT
     clearcoatNormal=normalize(clearcoatNormal+${wing?'.58':'.38'}*(normal-nonPerturbedNormal));
    #endif`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`
    #include <lights_fragment_end>
    float rwTop=smoothstep(-.35,.92,dot(normal,viewMatrix[1].xyz));
    float rwRim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.064,.085,.119)*(.17+.83*rwTop)*rwNight;
    reflectedLight.indirectSpecular+=vec3(.009,.018,.033)*rwNight*rwTop*rwRim;
   `);
   shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`
    #include <lights_physical_fragment>
    #ifdef USE_CLEARCOAT
     material.clearcoat=mix(material.clearcoat,.92,rwWet);
     material.clearcoatRoughness=mix(material.clearcoatRoughness,.156,rwWet*aircraftSkySpecular);
     ${wing?`material.clearcoat*=1.-.65*rwInk;
     material.clearcoatRoughness=max(material.clearcoatRoughness,.49*rwInk);`:''}
    #endif`);
  };
  m.needsUpdate=true;
 }
}
