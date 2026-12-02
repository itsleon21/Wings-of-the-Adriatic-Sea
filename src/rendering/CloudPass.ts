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
   strength:{value:0},lightColor:{value:new T.Color()}},
  vertexShader:'varying vec2 uvRay;void main(){uvRay=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 uvRay;
   uniform sampler2D sceneDepth,cloudShadowMap;
   uniform mat4 cameraWorld,inverseProjection;
   uniform vec3 eye,sun,lightColor;
   uniform vec2 cloudDrift;
   uniform float strength,logFar;
   void main(){
    vec4 view=inverseProjection*vec4(uvRay*2.-1.,1.,1.);
    vec3 ray=normalize(mat3(cameraWorld)*view.xyz);
    float depth=exp2(texture2D(sceneDepth,uvRay).r*logFar)-1.;
    float reach=min(3900.,depth/max(.1,-normalize(view.xyz).z));
    float stepLength=reach/12.,light=0.;
    for(int i=0;i<12;i++){
     vec3 p=eye+ray*((float(i)+.5)*stepLength);
     vec2 ground=p.xz-p.y*sun.xz/max(.08,sun.y);
     vec2 uv=(ground-cloudDrift)/22000.+.5;
     float shade=texture2D(cloudShadowMap,uv).r;
     // Transitional shadow densities trace the illuminated edges of openings.
     float gap=smoothstep(.012,.19,shade)*(1.-smoothstep(.21,.58,shade));
     float air=exp(-max(0.,p.y)/370.)*smoothstep(-6.,14.,p.y);
     light+=gap*air*stepLength/1600.;
    }
    float forward=.18+.82*pow(max(0.,dot(ray,sun)),3.);
    gl_FragColor=vec4(lightColor*(strength*light*forward),0.);
   }`
 });
 private shaftQuad=new FullScreenQuad(this.shafts);
 bindCloudShadows(uniforms:Record<string,T.IUniform>){
  this.shafts.uniforms.cloudShadowMap=uniforms.cloudShadowMap;
  this.shafts.uniforms.cloudDrift=uniforms.cloudDrift;
 }
 setAirLight(sun:T.Vector3,color:T.Color,elevation:number,coverage:number,rain:number){
  const smooth=T.MathUtils.smoothstep;
  this.shafts.uniforms.strength.value=.28*smooth(elevation,-.006,.085)*(1-smooth(elevation,.28,.65))*
   smooth(coverage,.10,.49)*(1-smooth(coverage,.72,.97))*(1-rain);
  this.shafts.uniforms.sun.value.copy(sun);
  this.shafts.uniforms.lightColor.value.copy(color);
 }
 private composite=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{tDiffuse:{value:null},clouds:{value:this.target.texture},sceneDepth:{value:null},texel:{value:new T.Vector2(1,1)},logFar:{value:1}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`uniform sampler2D tDiffuse;uniform sampler2D clouds;uniform sampler2D sceneDepth;uniform vec2 texel;uniform float logFar;varying vec2 vUv;
float viewDepth(vec2 uv){return exp2(texture2D(sceneDepth,uv).r*logFar)-1.;}
void main(){
 vec4 base=texture2D(tDiffuse,vUv);float center=viewDepth(vUv);vec2 grid=vUv/texel-.5,origin=(floor(grid)+.5)*texel,f=fract(grid);vec4 cloud=vec4(0.);float weightSum=0.;
 float nearestDepth=1.e8,depthWidth=max(4.,center*.02);
 // A depth-aware nine-tap reconstruction has a nonzero weight floor; no empty rows at sharp depth edges.
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 offset=vec2(float(x),float(y)),uv=clamp(origin+offset*texel,texel*.5,vec2(1.)-texel*.5);
  vec2 w=max(vec2(0.),vec2(1.5)-abs(offset-f));float weight=w.x*w.y;
  float sampleDepth=viewDepth(uv);
  nearestDepth=min(nearestDepth,sampleDepth);
  weight*=max(.00001,exp(-abs(sampleDepth-center)/depthWidth));
  cloud+=texture2D(clouds,uv)*weight;weightSum+=weight;
 }
 cloud/=max(weightSum,1.e-9);
 // A thin strut or wingtip can fall between all low-resolution rays. Their
 // integrals then describe the distant clouds behind the nearby aircraft.
 float shortRay=1.-smoothstep(45.,125.,center);
 float behind=smoothstep(2.*depthWidth,6.*depthWidth,nearestDepth-center);
 cloud*=1.-shortRay*behind;
 gl_FragColor=vec4(base.rgb*(1.-cloud.a)+cloud.rgb,base.a);
}`});
 private scale=.35;private width=1;private height=1;
 private quad=new FullScreenQuad(this.composite);private camera:T.PerspectiveCamera;private scene:T.Scene;private volumes:CloudVolumes;
 get sceneDepth(){return this.composite.uniforms.sceneDepth.value as T.DepthTexture|null;}
 constructor(scene:T.Scene,camera:T.PerspectiveCamera,volumes:CloudVolumes){super();this.scene=scene;this.camera=camera;this.volumes=volumes;}
 setResolution(scale:number){this.scale=T.MathUtils.clamp(scale,.15,.5);this.volumes.setDetail(this.scale);this.setSize(this.width,this.height);}
 setSize(width:number,height:number){this.width=width;this.height=height;this.target.setSize(Math.max(1,Math.round(width*this.scale)),Math.max(1,Math.round(height*this.scale)));}
 render(renderer:T.WebGLRenderer,write:T.WebGLRenderTarget,read:T.WebGLRenderTarget){
  this.volumes.setView(this.camera);
  this.volumes.setSceneDepth(read.depthTexture,this.target.width,this.target.height,this.camera.far);
  const clear=new T.Color();renderer.getClearColor(clear);const alpha=renderer.getClearAlpha(),auto=renderer.autoClear;renderer.autoClear=true;renderer.setClearColor(0x000000,0);
  try{renderer.setRenderTarget(this.target);renderer.clear();renderer.autoClear=false;
   const u=this.shafts.uniforms;
   if(u.strength.value>.0001&&read.depthTexture&&u.cloudShadowMap.value){
    u.sceneDepth.value=read.depthTexture;u.logFar.value=Math.log2(this.camera.far+1);
    u.eye.value.setFromMatrixPosition(this.camera.matrixWorld);
    u.cameraWorld.value.copy(this.camera.matrixWorld);u.inverseProjection.value.copy(this.camera.projectionMatrixInverse);
    this.shaftQuad.render(renderer);
   }
   renderer.render(this.scene,this.camera);}finally{renderer.setClearColor(clear,alpha);renderer.autoClear=auto;}
  this.composite.uniforms.tDiffuse.value=read.texture;this.composite.uniforms.sceneDepth.value=read.depthTexture;this.composite.uniforms.texel.value.set(1/this.target.width,1/this.target.height);this.composite.uniforms.logFar.value=Math.log2(this.camera.far+1);renderer.setRenderTarget(this.renderToScreen?null:write);this.quad.render(renderer);
 }
 dispose(){this.target.dispose();this.composite.dispose();this.quad.dispose();this.shafts.dispose();this.shaftQuad.dispose();}
}
