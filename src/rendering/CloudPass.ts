import {screenLightGLSL} from './ScreenLight.ts';
import {cloudAttenuationGLSL} from './MarineLight.ts';
import {coastLightGLSL} from './CoastLight.ts';
import * as T from 'three';
import {Pass,FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import type {CloudVolumes} from './CloudVolumes.ts';
/** Reduced-resolution volumetric integration; terrain depth still terminates each view ray. */
export class CloudPass extends Pass{
 private target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
 // Integrate air light before compositing the cloud silhouettes. Both the shafts
 // and the receiving surfaces sample the same moving world-space shadow field.
 private shafts=new T.ShaderMaterial({
  depthTest:false,depthWrite:false,blending:T.NoBlending,
  uniforms:{sceneDepth:{value:null},logFar:{value:1},eye:{value:new T.Vector3()},
   cameraWorld:{value:new T.Matrix4()},inverseProjection:{value:new T.Matrix4()},
   cloudShadowMap:{value:null},cloudDrift:{value:new T.Vector2()},sun:{value:new T.Vector3()},
   beams:{value:0},cover:{value:0},strength:{value:0},marineDensity:{value:0},airTime:{value:0},lightColor:{value:new T.Color()}},
  vertexShader:'varying vec2 uvRay;void main(){uvRay=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 uvRay;
   uniform sampler2D sceneDepth,cloudShadowMap;
   uniform mat4 cameraWorld,inverseProjection;
   uniform vec3 eye,sun,lightColor;
   uniform vec2 cloudDrift;
   ${cloudAttenuationGLSL}
   uniform float beams,cover,strength,logFar,marineDensity,airTime;
   ${coastLightGLSL}
   void main(){
    vec4 view=inverseProjection*vec4(uvRay*2.-1.,1.,1.);
    vec3 ray=normalize(mat3(cameraWorld)*view.xyz);
    float depth=exp2(texture2D(sceneDepth,uvRay).r*logFar)-1.;
    float reach=min(3900.,depth/max(.1,-normalize(view.xyz).z));
    vec3 scatter=vec3(0.);
    float transmission=1.;
    // A forward scattering lobe with a soft shoulder under broken cloud.
    float mu=max(0.,dot(ray,sun));
    float forward=.065+.49*pow(mu,5.)+.66*pow(mu,24.);
    float hazeDepth=0.;
    // Quadratic intervals resolve thin banks near the aircraft. Stop at the
    // opaque scene depth, including the visible water surface.
    int intervals=beams>.01?24:12;
    for(int i=0;i<intervals;i++){
     float a=float(i)/float(intervals),b=float(i+1)/float(intervals);
     float stepLength=reach*(b*b-a*a);
     vec3 p=eye+ray*(reach*.5*(a*a+b*b));
     if(p.y<-.5||p.y>1150.)continue;
     vec2 ground=p.xz-p.y*sun.xz/max(.08,sun.y);
     float shade=cloudExtinction(texture2D(cloudShadowMap,(ground-cloudDrift)/22000.+.5).rgb,cover);
     float gap=smoothstep(.012,.19,shade)*(1.-smoothstep(.21,.58,shade));
     float air=exp(-max(0.,p.y)/370.)*smoothstep(-6.,14.,p.y);
     // Accumulate optical depth, not a flat screen tint. Light through
     // open air is interrupted by cloud banks along the ray.
     float mass=air*stepLength*strength*.00034;
     float litPath=(1.-smoothstep(.04,.58,shade))*(.45+.55*mu);
     // Only brighten gaps bordered by moving cloud shadows.
     if(beams>.01){
      vec2 uv=(ground-cloudDrift)/22000.+.5;
      vec2 delta=normalize(vec2(-sun.z,sun.x))*(185./22000.);
      float flank=max(cloudExtinction(texture2D(cloudShadowMap,uv+delta).rgb,cover),
                      cloudExtinction(texture2D(cloudShadowMap,uv-delta).rgb,cover));
      float opening=smoothstep(.025,.31,flank-shade)*(1.-smoothstep(.03,.42,shade));
      litPath+=beams*opening*(1.5+2.3*mu);
     }
     hazeDepth+=mass;
     float bounce=smoothstep(.09,.54,shade)*cover*(1.-.64*shade);
     vec3 indirect=vec3(.59,.76,1.)*.086*bounce;
     vec3 rim=vec3(1.08,1.,.89)*gap*(1.14+.27*mu);
     scatter+=transmission*lightColor*mass*(forward*(.15+litPath+rim)+indirect);
     transmission*=exp(-mass*.49);
     if(marineDensity>.001&&p.y<89.){
      vec4 field=coastAirAt(p.xz);
      vec2 wind=p.xz-vec2(.42,.21)*airTime;
      float eddy=.5+.25*sin(dot(wind,vec2(.006,.011))+.9*sin(wind.x*.002))
                    +.25*sin(dot(wind,vec2(-.012,.004))+.7*cos(wind.y*.003));
      float height=5.+23.*eddy;
      float density=field.a*marineDensity*(.16+.84*eddy)*(1.-smoothstep(3.,height+19.,p.y));
      float segment=1.-exp(-density*stepLength*.00074);
      float lit=(1.-headlandShadow(field,p.y))*(1.-shade*.8);
      vec3 litAir=mix(vec3(.25,.31,.36),lightColor*(.69+forward*.39),.25+forward*.75);
      vec3 airColor=mix(vec3(.15,.21,.27),litAir,lit);
      scatter+=transmission*segment*airColor;
      transmission*=1.-segment;
     }
    }
    scatter+=vec3(.28,.39,.52)*(1.-exp(-.49*hazeDepth))*(.70-.34*mu);
    gl_FragColor=vec4(scatter,1.-transmission);
   }`
 });
 private shaftQuad=new FullScreenQuad(this.shafts);
 bindCoastLight(uniforms:Record<string,T.IUniform>){Object.assign(this.shafts.uniforms,uniforms);}
 bindCloudShadows(uniforms:Record<string,T.IUniform>){
  this.shafts.uniforms.cloudShadowMap=uniforms.cloudShadowMap;
  this.shafts.uniforms.cloudDrift=uniforms.cloudDrift;
 }
 setAirLight(sun:T.Vector3,color:T.Color,elevation:number,coverage:number,rain:number,hour:number,clearing=0){
  const smooth=T.MathUtils.smoothstep;
  this.shafts.uniforms.cover.value=coverage;
  this.shafts.uniforms.strength.value=.64*smooth(elevation,-.006,.085)*(1-smooth(elevation,.28,.65))*
   (.30+.70*smooth(coverage,.10,.49))*(1-smooth(coverage,.72,.97))*(1-rain);
  const lowAngle=smooth(elevation,.045,.16)*(1-smooth(elevation,.39,.61));
  const brokenCloud=smooth(coverage,.26,.52)*(1-smooth(coverage,.65,.86));
  const opening=clearing*smooth(elevation,.015,.14)*(1-smooth(elevation,.56,.92));
  this.shafts.uniforms.strength.value+=.36*opening;
  this.shafts.uniforms.beams.value=(lowAngle*brokenCloud+.86*opening)*(1-rain);
  const morning=hour<12?1:.58;
  this.shafts.uniforms.marineDensity.value=morning*smooth(elevation,-.012,.032)
   *(1-smooth(elevation,.14,.48))*(1-smooth(coverage,.63,.94))*(1-rain);
  this.shafts.uniforms.sun.value.copy(sun);
  this.shafts.uniforms.lightColor.value.copy(color);
  this.shafts.uniforms.lightColor.value.g*=1-.12*opening;
  this.shafts.uniforms.lightColor.value.b*=1-.34*opening;
 }
 private prior=this.target.clone();
 private hasHistory=false;
 private lastEye=new T.Vector3();
 readonly focus={value:0};
 readonly screenQuality={value:0};
 private composite=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{lensFocus:this.focus,pixel:{value:new T.Vector2()},priorCloud:{value:this.prior.texture},cloudRotation:{value:new T.Matrix4()},historyWeight:{value:0},screenQuality:this.screenQuality,screenInv:{value:new T.Matrix4()},screenProj:{value:new T.Matrix4()},screenView:{value:new T.Matrix4()},tDiffuse:{value:null},clouds:{value:this.target.texture},sceneDepth:{value:null},texel:{value:new T.Vector2(1,1)},logFar:{value:1}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`uniform sampler2D tDiffuse;uniform sampler2D clouds;uniform sampler2D sceneDepth;uniform vec2 texel;uniform float logFar;varying vec2 vUv;
float viewDepth(vec2 uv){return exp2(texture2D(sceneDepth,uv).r*logFar)-1.;}
uniform sampler2D priorCloud;
uniform mat4 cloudRotation;
uniform float historyWeight,lensFocus;
uniform vec2 pixel;
${screenLightGLSL}
void main(){
 vec4 base=texture2D(tDiffuse,vUv);float center=viewDepth(vUv);vec2 grid=vUv/texel-.5,pivot=floor(grid+.5),origin=(pivot+.5)*texel,f=grid-pivot;vec4 cloud=vec4(0.);float weightSum=0.;
 float nearestDepth=1.e8,depthWidth=max(4.,center*.02);
 // A depth-aware nine-tap reconstruction has a nonzero weight floor; no empty rows at sharp depth edges.
 // For f in [-.5,.5], only the centre uses the inner quadratic.
 // Evaluate each separable basis once, keeping all nine depth samples.
 vec2 left=.5*(.5-f)*(.5-f),right=.5*(.5+f)*(.5+f),middle=.75-f*f;
 vec3 wx=vec3(left.x,middle.x,right.x),wy=vec3(left.y,middle.y,right.y);
 vec2 lo=texel*.5,hi=vec2(1.)-lo;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 uv=clamp(origin+vec2(float(x),float(y))*texel,lo,hi);
  float weight=wx[x+1]*wy[y+1];
  float sampleDepth=viewDepth(uv);
  nearestDepth=min(nearestDepth,sampleDepth);
  weight*=max(.00001,exp(-abs(sampleDepth-center)/depthWidth));
  cloud+=texture2D(clouds,uv)*weight;weightSum+=weight;
 }
 cloud/=max(weightSum,1.e-9);
 // Only distant cloud radiance is reprojected. The current depth mask
 // remains authoritative when a wing, terrain or a nearby bank enters.
 if(historyWeight>0.&&center>480.&&cloud.a>.012){
  vec4 old=cloudRotation*vec4(vUv*2.-1.,1.,1.);
  vec2 uv=old.xy/max(.001,old.w)*.5+.5;
  if(old.w>0.&&all(greaterThan(uv,texel))&&all(lessThan(uv,1.-texel))){
   vec4 prior=texture2D(priorCloud,uv);
   float similar=1.-smoothstep(.018,.145,abs(prior.a-cloud.a));
   cloud=mix(cloud,clamp(prior,cloud-.047,cloud+.047),historyWeight*similar*smoothstep(480.,900.,center));
  }
 }
 // A thin strut or wingtip can fall between all low-resolution rays. Their
 // integrals then describe the distant clouds behind the nearby aircraft.
 float shortRay=1.-smoothstep(45.,125.,center);
 float behind=smoothstep(2.*depthWidth,6.*depthWidth,nearestDepth-center);
 cloud*=1.-shortRay*behind;
 vec3 lit=coastalLight(base,center);
 if(lensFocus>0.){
  float blur=clamp(abs(1.-lensFocus/max(.02,center))-.12,0.,1.);
  if(blur>.035){
   vec2 dir=vec2(.83,.56);vec3 sum=lit;float samples=1.;
   for(int i=0;i<12;i++){
    vec2 pt=vUv+pixel*dir*blur*(1.1+.26*float(i));
    float other=viewDepth(pt);
    // Preserve crisp foreground silhouettes against distant sky.
    float w=smoothstep(.1,.4,abs(1.-lensFocus/max(.01,other)))*step(0.,(other-lensFocus)*(center-lensFocus));
    sum+=texture2D(tDiffuse,pt).rgb*w;samples+=w;
    dir=mat2(-.7374,.6755,-.6755,-.7374)*dir;
   }
   lit=sum/samples;
  }
 }
 gl_FragColor=vec4(lit*(1.-cloud.a)+cloud.rgb,base.a>3.99?4.:min(1.,base.a));
}`});
 private scale=.35;private width=1;private height=1;
 private quad=new FullScreenQuad(this.composite);private camera:T.PerspectiveCamera;private scene:T.Scene;private volumes:CloudVolumes;
 get sceneDepth(){return this.composite.uniforms.sceneDepth.value as T.DepthTexture|null;}
 constructor(scene:T.Scene,camera:T.PerspectiveCamera,volumes:CloudVolumes){super();this.scene=scene;this.camera=camera;this.volumes=volumes;}
 setResolution(scale:number){this.scale=T.MathUtils.clamp(scale,.15,.56);this.volumes.setDetail(this.scale);this.setSize(this.width,this.height);}
 setSize(width:number,height:number){this.width=width;this.height=height;this.hasHistory=false;this.target.setSize(Math.max(1,Math.round(width*this.scale)),Math.max(1,Math.round(height*this.scale)));this.prior.setSize(this.target.width,this.target.height);}
 render(renderer:T.WebGLRenderer,write:T.WebGLRenderTarget,read:T.WebGLRenderTarget,dt:number){
  this.volumes.setView(this.camera);
  this.volumes.setSceneDepth(read.depthTexture,this.target.width,this.target.height,this.camera.far);
  const clear=new T.Color();renderer.getClearColor(clear);const alpha=renderer.getClearAlpha(),auto=renderer.autoClear;renderer.autoClear=true;renderer.setClearColor(0x000000,0);
  try{renderer.setRenderTarget(this.target);renderer.clear();renderer.autoClear=false;
   const u=this.shafts.uniforms;
   if((u.strength.value>.0001||u.marineDensity.value>.001)&&read.depthTexture&&u.cloudShadowMap.value&&this.shafts.uniforms.coastLightMap?.value){
    u.airTime.value+=dt||0;u.sceneDepth.value=read.depthTexture;u.logFar.value=Math.log2(this.camera.far+1);
    u.eye.value.setFromMatrixPosition(this.camera.matrixWorld);
    u.cameraWorld.value.copy(this.camera.matrixWorld);u.inverseProjection.value.copy(this.camera.projectionMatrixInverse);
    this.shaftQuad.render(renderer);
   }
   renderer.render(this.scene,this.camera);}finally{renderer.setClearColor(clear,alpha);renderer.autoClear=auto;}
  const screen=this.composite.uniforms;
  screen.pixel.value.set(1/read.width,1/read.height);
  screen.clouds.value=this.target.texture;screen.priorCloud.value=this.prior.texture;
  screen.historyWeight.value=this.hasHistory&&this.screenQuality.value>0?.24*(1.-T.MathUtils.smoothstep(this.lastEye.distanceTo(this.camera.position),2,14)):0;
  screen.cloudRotation.value.multiply(this.camera.matrixWorld);
  screen.cloudRotation.value.setPosition(0,0,0);
  screen.cloudRotation.value.elements[15]=0;
  screen.cloudRotation.value.multiply(this.camera.projectionMatrixInverse);
  screen.screenInv.value.copy(this.camera.projectionMatrixInverse);
  screen.screenProj.value.copy(this.camera.projectionMatrix);
  screen.screenView.value.copy(this.camera.matrixWorldInverse);
  this.composite.uniforms.tDiffuse.value=read.texture;this.composite.uniforms.sceneDepth.value=read.depthTexture;this.composite.uniforms.texel.value.set(1/this.target.width,1/this.target.height);this.composite.uniforms.logFar.value=Math.log2(this.camera.far+1);renderer.setRenderTarget(this.renderToScreen?null:write);this.quad.render(renderer);
  screen.cloudRotation.value.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse);
  this.lastEye.copy(this.camera.position);this.hasHistory=true;
  const tmp=this.prior;this.prior=this.target;this.target=tmp;
 }
 dispose(){this.prior.dispose();this.target.dispose();this.composite.dispose();this.quad.dispose();this.shafts.dispose();this.shaftQuad.dispose();}
}
