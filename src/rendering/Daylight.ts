import {MarineBank,marineBankGLSL,stratusGLSL} from './MarineBank.ts';
import {seaBounce} from './MarineLight.ts';
import {cirrusVeil} from './CirrusVeil.ts';
import * as T from 'three';
import {ReflectionBlend,reflectionHours} from './ReflectionBlend.ts';
import {weatherPresets} from './WeatherConfig.ts';
import {dayCycleSeconds,daylightAt} from './TimeOfDay.ts';
import type {DaylightValues} from './TimeOfDay.ts';
import type {WeatherValues} from './WeatherConfig.ts';
import {createNightStars} from './NightSky.ts';
import { Sky } from 'three/addons/objects/Sky.js';


import type {createCloudLayout} from './CloudLayout.ts';
import {PackedSunShadows} from './PackedSunShadows.ts';

/** Linear radiance shared by the distant sea, island haze and sky horizon. */
export function horizonRadiance(target:T.Color,w:WeatherValues,clock:DaylightValues,afterSunset:number){
 target.setRGB(w.tint[0],w.tint[1],w.tint[2],T.SRGBColorSpace);
 if(w.fogFar>9000)target.lerp(new T.Color(0xa4c9d8),.60*clock.day);
 target.lerp(
  new T.Color(.98,.65-.25*clock.sunset,.23-.09*clock.sunset),
  Math.min(.76,clock.warm*.87)*(1-afterSunset*.71)*(1-w.rain*.65),
 ).multiplyScalar(.045+clock.day*.955);
 // Once the solar disk is below the horizon, cool the residual aerosol colour
 // continuously into the night palette. Humid air softens the blue without warming it.
 const night=1-T.MathUtils.smoothstep(clock.solarElevation,-.14,-.035);
 const veil=T.MathUtils.clamp(w.rain*.65+(1-T.MathUtils.smoothstep(w.fogFar,2400,14000))*.55,0,1);
 return target.lerp(new T.Color(.004+.0015*veil,.008+.001*veil,.016-.003*veil),night);
}

/** Directional light that actually reaches land or water from the moon. */
export function moonlightAt(clock:DaylightValues,weather:WeatherValues,phase:number){
 const smooth=T.MathUtils.smoothstep;
 const elevation=smooth(clock.moonDirection[1],-.004,.17);
 const transmission=(1-.92*smooth(weather.coverage,.18,.94))*(1-.9*weather.rain);
 const mist=smooth(weather.fogFar,1500,7500);
 return elevation*clock.nightness*Math.pow(phase,.8)*transmission*(.20+.80*mist);
}

/** A common HDR sky and sun drive reflections, aerial perspective and stable near/far shadows. */
export class Daylight {
 readonly sunDirection=new T.Vector3(-.52,.64,.56).normalize();
 private bank=new MarineBank();
 private cirrus=cirrusVeil();
 private readonly twilightFill=new T.Color();
 readonly sunColor=new T.Color(0xffdfae);
 readonly fogColor=new T.Color(0x86aebc);
 private stars=createNightStars();private lunarAge=Math.random();
 private sky=new Sky();private environment:T.WebGLRenderTarget;private shadows=new PackedSunShadows();private sunlight=new T.DirectionalLight(0xffdfae,3.1);
 private probeScene=new T.Scene();
 private probeSky:Sky;
 private probeSea:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
 private pmrem:T.PMREMGenerator;
 private reflectionBlend?:ReflectionBlend;private disposed=false;
 private currentWeather:WeatherValues=weatherPresets.sunny;private currentClock=daylightAt(12);
 private lightingHour=12;private lightingCoverage=0;
 private renderer:T.WebGLRenderer;private hemi=new T.HemisphereLight(0xffedcf,0x8a744b,.16);private scene:T.Scene;private time=0;
 constructor(renderer:T.WebGLRenderer,scene:T.Scene,_camera:T.PerspectiveCamera){
  this.scene=scene;this.renderer=renderer;
  this.sky.scale.setScalar(24000);this.sky.renderOrder=-100;this.sky.frustumCulled=false;this.sky.material.depthTest=false;this.sky.material.depthWrite=false;
  const u=this.sky.material.uniforms;
  u.turbidity.value=2.5;u.rayleigh.value=1.75;u.mieCoefficient.value=.003;u.mieDirectionalG.value=.82;
  u.sunPosition.value.copy(this.sunDirection);u.cloudCoverage.value=0;u.cloudDensity.value=.65;u.cloudScale.value=.00075;u.cloudElevation.value=.35;u.cloudSpeed.value=.000012;
  u.bankMap={value:null};u.bankCover={value:0};
  u.cirrusMap={value:this.cirrus};u.cirrusCover={value:.32};
  u.solarDirection={value:new T.Vector3()};u.lunarPhase={value:0};u.lunarDirection={value:new T.Vector3()};u.horizonColor={value:this.fogColor.clone()};u.weatherVeil={value:0};u.nightness={value:0};u.dayWarmth={value:0};u.twilightPhase={value:0};u.afterSunset={value:0};u.environmentProbe={value:0};
  this.sky.material.fragmentShader=this.sky.material.fragmentShader.replace('* showSunDisc;','* 0.0;');
  this.sky.material.fragmentShader='uniform sampler2D bankMap;uniform float bankCover;uniform sampler2D cirrusMap;uniform float cirrusCover;uniform vec3 solarDirection;uniform vec3 lunarDirection;uniform float lunarPhase;uniform vec3 horizonColor;uniform float weatherVeil;uniform float nightness;uniform float dayWarmth;uniform float twilightPhase;uniform float afterSunset;uniform float environmentProbe;\n'+this.sky.material.fragmentShader.replace('#include <tonemapping_fragment>',
   'vec3 skyRay=normalize(vWorldPosition-cameraPosition);float horizonBlend=smoothstep(-.018,mix(.070,.024,afterSunset),skyRay.y);float remainingWarmth=1.-afterSunset*(.30+.65*smoothstep(.009,.064,skyRay.y));float solarSide=smoothstep(-.2,.7,dot(skyRay,solarDirection));float skyEnergy=mix(.126,.40,pow(dayWarmth,2.));gl_FragColor.rgb=mix(horizonColor,gl_FragColor.rgb*mix(vec3(skyEnergy),vec3(skyEnergy*.60),weatherVeil),horizonBlend);vec3 twilightScatter=mix(mix(vec3(.32,.22,.045),mix(vec3(.25,.15,.085),vec3(.34,.17,.075),solarSide),twilightPhase),mix(vec3(.10,.22,.42),vec3(.16,.19,.23),twilightPhase),smoothstep(.015,mix(.36,.56,twilightPhase),skyRay.y));gl_FragColor.rgb+=vec3(.082,.098,.11)*exp(-max(0.,skyRay.y)*5.)*horizonBlend*(1.-nightness)*(1.-weatherVeil);gl_FragColor.rgb=max(gl_FragColor.rgb,twilightScatter*dayWarmth*remainingWarmth*solarSide*(1.-weatherVeil*.55));gl_FragColor.rgb=mix(gl_FragColor.rgb,gl_FragColor.rgb/(1.+gl_FragColor.rgb*.5),smoothstep(.1,.5,weatherVeil));gl_FragColor.rgb=mix(gl_FragColor.rgb,horizonColor,weatherVeil);gl_FragColor.rgb*=mix(vec3(1.),mix(vec3(1.24,1.02,.48),vec3(1.20,.86,.60),twilightPhase),dayWarmth*.36*remainingWarmth*(1.-smoothstep(.04,.55,skyRay.y))*mix(.35,1.,solarSide));gl_FragColor.rgb*=mix(vec3(1.),vec3(.86,.98,1.14),(1.-dayWarmth)*(1.-weatherVeil));\n   '+`
   // Keep chroma around a low sun. Roll off atmospheric radiance before
   // adding the disc so its halo cannot clip the whole bay to white.
   float grazing=dayWarmth*solarSide*(1.-weatherVeil);
   float skyL=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));
   gl_FragColor.rgb/=1.+grazing*max(0.,skyL-.31)*.93;
   gl_FragColor.rgb*=mix(vec3(1.),mix(vec3(1.09,.90,.64),vec3(1.17,.78,.58),twilightPhase),
     grazing*(1.-smoothstep(.08,.45,skyRay.y)));
   // Use the same low-altitude chromaticity around the compass; retain a
   // directional luminance gradient, then transition into the upper sky.
   // Multiple scattering keeps the anti-solar hemisphere luminous just after first light.
   float lowDay=smoothstep(-.095,.025,solarDirection.y)*(1.-smoothstep(.10,.53,solarDirection.y));
   vec3 skyFill=mix(mix(vec3(.31,.245,.175),vec3(.39,.235,.15),twilightPhase),
    vec3(.095,.18,.31),smoothstep(.028,.57,skyRay.y));
   gl_FragColor.rgb+=max(vec3(0.),skyFill-gl_FragColor.rgb)*lowDay
    *smoothstep(-.004,.11,skyRay.y)*(1.-weatherVeil*.8);
   float belt=(1.-smoothstep(.018,.19,skyRay.y))*dayWarmth;
   vec3 tint=mix(vec3(1.,.74,.49),vec3(1.,.56,.32),twilightPhase);
   tint=mix(tint,vec3(1.),weatherVeil*.75);
   const vec3 luminance=vec3(.2126,.7152,.0722);
   vec3 beltColor=tint*dot(gl_FragColor.rgb,luminance)/dot(tint,luminance);
   gl_FragColor.rgb=mix(gl_FragColor.rgb,beltColor,belt);
   // Chromatic extinction in the last few degrees of the solar arc.
   // Retain blue overhead and keep the warm shoulder above the horizon.
   float sunUp=smoothstep(-.028,.062,solarDirection.y);
   float golden=sunUp*(1.-smoothstep(.16,.52,solarDirection.y))*(1.-weatherVeil);
   float sunCos=clamp(dot(skyRay,solarDirection),0.,1.);
   float lowArc=exp(-max(0.,skyRay.y)*4.6);
   float aureole=pow(sunCos,11.)*.38+pow(sunCos,75.)*.49;
   vec3 amber=mix(vec3(1.08,.71,.38),vec3(1.15,.51,.21),twilightPhase);
   gl_FragColor.rgb*=mix(vec3(1.),amber*vec3(1.21,1.26,1.37),golden*lowArc*(.30+.62*solarSide));
   gl_FragColor.rgb+=amber*golden*horizonBlend*(.073*lowArc+aureole*.46);
   ${marineBankGLSL}
   float highAir=cirrusCover*smoothstep(.026,.19,skyRay.y);
   if(highAir>.002){
    vec2 sheet=cameraPosition.xz+skyRay.xz*(max(300.,4900.-cameraPosition.y)/max(.04,skyRay.y));
    vec2 uv=mat2(.91,.415,-.415,.91)*sheet/23600.+vec2(time*.000013,.19);
    vec2 windShear=texture2D(cirrusMap,uv*.56+.29).rg-vec2(.14,.5);
    uv+=windShear*vec2(.072,.105);
    float veil=texture2D(cirrusMap,uv).r;
    float wisps=texture2D(cirrusMap,mat2(2.13,1.48,-1.48,2.13)*uv+vec2(.31,.57)).r;
    float ice=veil*(.26+.74*wisps)*highAir*mix(.58,1.,solarSide);
    vec3 iceLight=mix(vec3(.87,1.01,1.16),mix(vec3(1.12,.82,.55),vec3(1.05,.62,.41),twilightPhase),lowDay*(.41+.59*solarSide));
    gl_FragColor.rgb=mix(gl_FragColor.rgb,iceLight,ice);
   }
   ${stratusGLSL}
   vec3 nightSky=mix(horizonColor,vec3(.0025,.0045,.011),smoothstep(-.002,.20,skyRay.y));
   gl_FragColor.rgb=mix(gl_FragColor.rgb,nightSky,nightness);

   // A flat sky disc. The phase moves an elliptical terminator across its face.
   vec3 axis=normalize(lunarDirection),east=normalize(cross(vec3(0.,1.,0.),axis)),up=cross(axis,east);
   float altitude=smoothstep(0.,.13,axis.y);
   vec2 p=vec2(dot(skyRay,east),dot(skyRay,up)/mix(.89,1.,altitude))/.0068;
   float radius=length(p),aa=max(.001,fwidth(radius));
   float rim=1.-smoothstep(1.-aa,1.+aa,radius);
   float horizonAA=max(.00008,fwidth(skyRay.y));
   float aboveSea=smoothstep(-horizonAA,horizonAA,skyRay.y);
   if(cameraPosition.y>=0. && rim>0. && dot(skyRay,axis)>0.){
    float width=sqrt(max(0.,1.-p.y*p.y));
    float side=sin(lunarPhase)>=0.?1.:-1.;
    float phase=smoothstep(-aa,aa,p.x*side-cos(lunarPhase)*width);
    float maria=smoothstep(-.35,.65,sin(p.x*8.+p.y*3.)*.48+cos(p.y*11.-p.x*4.)*.28+sin(p.y*19.+p.x*13.)*.13);
    vec3 moon=mix(vec3(.62,.57,.50),vec3(.86,.86,.84),altitude)*(1.-.17*maria);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,moon,rim*phase*aboveSea*(1.-weatherVeil)*(1.-cloudScreen)*mix(.44,.94,altitude));
   }
   `+'   vec3 solarRay=normalize(vWorldPosition-cameraPosition);float solarDot=dot(solarRay,solarDirection);float horizonVisibility=smoothstep(-.004,.003,solarRay.y);float sunDisc=smoothstep(.999953,.999980,solarDot);float solarHalo=pow(max(solarDot,0.),2400.);float solarVisibility=horizonVisibility*(1.-cloudScreen)*(1.-.94*bankVisibility)*showSunDisc*step(0.,cameraPosition.y)*(1.-weatherVeil);float outerHalo=(pow(max(solarDot,0.),210.)*.15+pow(max(solarDot,0.),42.)*.045)*dayWarmth;gl_FragColor.rgb+=mix(vec3(1.,.93,.78),mix(vec3(1.,.72,.12),vec3(1.,.24,.035),twilightPhase),dayWarmth)*(solarHalo*.13+outerHalo*.55)*solarVisibility*(1.-sunDisc);vec3 solarSurface=mix(vec3(18.,17.,14.),mix(vec3(4.5,2.6,.26),vec3(4.8,.62,.055),twilightPhase),dayWarmth)*(.78+.22*sqrt(clamp((solarDot-.999953)/.000047,0.,1.)));gl_FragColor.rgb=mix(gl_FragColor.rgb,solarSurface,sunDisc*solarVisibility);\n   gl_FragColor.rgb=mix(gl_FragColor.rgb,horizonColor,smoothstep(.10,.55,weatherVeil)*(1.-smoothstep(-.065,.035,skyRay.y)));\n   if(environmentProbe>.5){float radianceLuma=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));gl_FragColor.rgb=mix(vec3(radianceLuma),gl_FragColor.rgb,.71); }\n#include <tonemapping_fragment>');
  scene.add(this.sky,this.stars);
  // Linear HDR radiance includes broad cloud highlights, without a blazing sun-disc reflection.
  this.probeSky=this.sky.clone();this.probeSky.material=this.sky.material.clone();
  u.bankMap.value=this.probeSky.material.uniforms.bankMap.value=this.bank.texture;
  this.probeSky.scale.setScalar(1000);this.probeScene.add(this.probeSky);
  this.probeSea=new T.Mesh(new T.PlaneGeometry(4000,4000),new T.MeshBasicMaterial({color:0x6c7979,side:T.DoubleSide}));
  this.probeSea.rotation.x=-Math.PI/2;this.probeSea.position.y=-12;this.probeScene.add(this.probeSea);
  this.pmrem=new T.PMREMGenerator(renderer);
  this.environment=this.pmrem.fromScene(this.probeScene,.04,.1,16000,{size:64});
  scene.environment=this.environment.texture;
  scene.fog=new T.Fog(this.fogColor,3800,16000);
  scene.add(this.hemi);
  this.sunlight.position.copy(this.sunDirection).multiplyScalar(1800);this.sunlight.castShadow=false;scene.add(this.sunlight,this.sunlight.target);

 }
 get starStrength(){return this.stars.material.uniforms.strength.value as number;}
 get moonIllumination(){return .5-.5*Math.cos(this.lunarAge*Math.PI*2);}
 get moonlight(){return moonlightAt(this.currentClock,this.currentWeather,this.moonIllumination);}
 get sunReflection(){
  const clock=this.currentClock,w=this.currentWeather;
  const transmission=(1-T.MathUtils.smoothstep(w.coverage,.35,.94))*(1-w.rain*.94)*(w.fogFar<3000?.32:1);
  const sun=T.MathUtils.smoothstep(clock.solarElevation,-.005,.085);
  return sun*transmission;
 }
 /** Strength of a visible celestial source, independent of the ambient sky fill. */
 get celestialReflection(){return Math.max(this.sunReflection,this.moonlight*.85);}
 get starField(){return this.stars;}
 bindBerthLamps(lamps:T.Vector4[]){this.shadows.uniforms.berthLamps.value=lamps;}
 bindCoastLight(uniforms:Record<string,T.IUniform>){this.shadows.bindCoastLight(uniforms);}
 get updatedTerrainShadows(){return this.shadows.terrainUpdated;}
 get seaCloudUniforms(){return this.shadows.seaCloudUniforms;}
 prepare(root:T.Object3D){this.shadows.prepare(root);}
 setAircraft(root:T.Object3D){this.shadows.setAircraft(root);}
 setCloudLayout(cells:ReturnType<typeof createCloudLayout>){this.shadows.setCloudLayout(cells);}
 setShadowResolution(size:number){this.shadows.setResolution(Math.min(size,this.renderer.capabilities.maxTextureSize));}
 setShadows(enabled:boolean){this.shadows.enabled=enabled;}

 update(_focus:T.Vector3,camera:T.PerspectiveCamera,flying:boolean,dt=0){
  this.time+=dt;this.lunarAge+=dt/(dayCycleSeconds*29.53059);this.sky.material.uniforms.lunarPhase.value=this.lunarAge*Math.PI*2;this.stars.material.uniforms.pixelRatio.value=this.renderer.getPixelRatio();this.stars.material.uniforms.time.value=this.time;this.sky.material.uniforms.time.value=this.time;this.sky.position.copy(camera.position);
  this.reflectionBlend?.update(this.renderer,this.lightingHour,this.lightingCoverage);
  camera.updateMatrixWorld();this.sunlight.position.copy(_focus).addScaledVector(this.sunDirection,1800);this.sunlight.target.position.copy(_focus);this.shadows.update(this.renderer,this.scene,_focus,this.sunDirection,dt,flying);
 }
 private copyProbe(){
  const source=this.sky.material.uniforms,target=this.probeSky.material.uniforms;
  for(const name of Object.keys(source)){
   // The same cloud banks must appear in the airframe's prefiltered sky.
   const value=source[name].value;
   target[name].value=value instanceof T.Texture?value:value?.clone?value.clone():value;
  }
  target.environmentProbe.value=1;target.showSunDisc.value=false;
  target.cloudCoverage.value=0;target.cloudDensity.value=.55;
  seaBounce(this.probeSea.material.color,this.currentClock,this.currentWeather);
 }
 async warmEnvironment(){
  await this.bank.ready;
  const maps:T.WebGLRenderTarget[]=[];
  for(const weather of[weatherPresets.sunny,weatherPresets.rain])for(const hour of reflectionHours){
   if(this.disposed){for(const map of maps)map.dispose();return;}
   const previousWeather=this.currentWeather,previousClock=this.currentClock;
   this.setWeather(weather,daylightAt(hour));this.copyProbe();this.setWeather(previousWeather,previousClock);
   maps.push(this.pmrem.fromScene(this.probeScene,.04,.1,16000,{size:64}));
   // Give the loading UI and asset decoding a frame between inexpensive probe bakes.
   if(maps.length%3===0)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  }
  if(this.disposed){for(const map of maps)map.dispose();return;}
  this.reflectionBlend=new ReflectionBlend(maps);
  this.reflectionBlend.update(this.renderer,this.lightingHour,this.lightingCoverage);
  this.scene.environment=this.reflectionBlend.target.texture;this.environment.dispose();
 }

 setWeather(w:WeatherValues,clock:DaylightValues=daylightAt(12)){
  this.currentWeather=w;this.currentClock=clock;this.lightingHour=clock.hour;this.lightingCoverage=w.coverage;
  this.sunDirection.fromArray(clock.direction).normalize();this.sunColor.setRGB(clock.color[0],clock.color[1],clock.color[2]);this.sunColor.lerp(this.twilightFill.setHex(0xadc9ed),1-Math.min(1,clock.day/.22));
  this.shadows.setWeather(w.coverage,w.wind);
  this.shadows.setAtmosphere(this.sunDirection,this.sunColor,clock.warm*clock.day*(1-w.rain*.75));
  this.stars.material.uniforms.sidereal.value=(clock.hour+9)*Math.PI/12;this.stars.material.uniforms.strength.value=clock.nightness*(1-w.coverage*.94);this.stars.visible=clock.nightness>.02;
  const afterSunset=clock.hour>=16?1-T.MathUtils.smoothstep(clock.solarElevation,-.076,.018):0;
  const u=this.sky.material.uniforms;u.cirrusCover.value=(.32+.10*clock.warm)*T.MathUtils.smoothstep(clock.solarElevation,-.075,.045)*(1-T.MathUtils.smoothstep(w.coverage,.38,.92));
  u.afterSunset.value=afterSunset;u.solarDirection.value.fromArray(clock.solarDirection).normalize();u.lunarDirection.value.fromArray(clock.moonDirection).normalize();u.sunPosition.value.copy(u.solarDirection.value);u.showSunDisc.value=clock.day>.08&&clock.solarElevation>-.01;u.nightness.value=clock.nightness;u.dayWarmth.value=clock.warm*.70;u.twilightPhase.value=clock.sunset;u.cloudCoverage.value=0;u.cloudDensity.value=w.density;u.cloudSpeed.value=.000008+w.wind*.000018;u.turbidity.value=w.haze;
  horizonRadiance(this.fogColor,w,clock,afterSunset);this.fogColor.lerp(this.twilightFill.setRGB(.24,.51,.84),
   .80*T.MathUtils.smoothstep(clock.solarElevation,.06,.35)*(1-T.MathUtils.smoothstep(w.coverage,.38,.85)));
  u.bankCover.value=T.MathUtils.smoothstep(w.coverage,.055,.85);
  u.horizonColor.value.copy(this.fogColor);u.weatherVeil.value=Math.max(Math.max(0,(w.coverage-.58)/.42)*.58,.38*(1-T.MathUtils.smoothstep(w.fogFar,2400,4400)));
  const fog=this.scene.fog as T.Fog;fog.color.copy(this.fogColor);fog.near=w.fogNear*(w.fogFar>9000?.65:1)*(1.-clock.warm*.32)*(1.-clock.nightness*.55);fog.far=w.fogFar*(w.fogFar>9000?.90:1)*(1.-clock.nightness*.45)*(1.-clock.warm*.10);
  // Cool skylight keeps shaded plaster distinct from the warm, sunlit facade.
  this.hemi.color.setHex(0xe6ecfa).lerp(this.twilightFill.setRGB(.80+.10*clock.sunset,.85,.98-.12*clock.sunset),clock.warm).lerp(this.twilightFill.setHex(0x95b4da),clock.nightness);
  seaBounce(this.hemi.groundColor,clock,w).multiplyScalar(1.24)
   .lerp(this.twilightFill.setRGB(.23,.21,.18),.29*clock.day)
   .lerp(this.twilightFill.setRGB(.085,.115,.15),clock.nightness);
  // Retain sky fill in backlight, including before the sun clears the headland.
  this.hemi.intensity=.08+.31*clock.nightness+(.19+w.ambient*.55)*clock.day+.18*clock.warm;
  const diffuseSky=clock.day*(.56*w.rain+.49*clock.warm*(1-w.rain));
  this.hemi.intensity+=diffuseSky;
  this.scene.environmentIntensity=T.MathUtils.lerp(.66+w.ambient*.34,.65,clock.nightness);this.scene.environmentRotation.set(0,0,0);
  this.sunlight.intensity=w.sun*clock.day*1.09+.79*this.moonlight;this.sunlight.color.copy(this.sunColor).lerp(new T.Color(0xf0eeE7),w.coverage*.28);
 }
 dispose(){this.disposed=true;this.bank.dispose();this.cirrus.dispose();this.reflectionBlend?.dispose();this.pmrem.dispose();this.probeSky.material.dispose();this.probeSea.geometry.dispose();this.probeSea.material.dispose();this.stars.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Points||o instanceof T.LineSegments){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});this.shadows.dispose();this.sunlight.dispose();this.environment.dispose();this.sky.material.dispose();this.sky.geometry.dispose();}
}
