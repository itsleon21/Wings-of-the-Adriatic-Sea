import * as T from 'three';

export function createPropellerLight(){
 return {
  sun:new T.Vector4(-.52,.64,.56,.8),moon:new T.Vector4(0,1,0,0),ambient:1,
  lamps:[new T.Vector4(),new T.Vector4()],
  beacon:new T.Vector4(),beam:new T.Vector3(0,0,-1),
 };
}
export type PropellerLight=ReturnType<typeof createPropellerLight>;

/** Translucent exposure of the blade sweep, with the hub left unobscured. */
export function createPropellerDisc(radius:number,tint:number,bladeCount=2){
 const disc=new T.Mesh(new T.RingGeometry(.14,radius,64),new T.ShaderMaterial({
  uniforms:{amount:{value:0},tint:{value:new T.Color(tint)},propLight:{value:createPropellerLight()},bladeCount:{value:Math.max(2,bladeCount)}},
  vertexShader:`varying vec2 discUV;varying vec3 worldPosition;
   varying vec3 axisX;varying vec3 axisY;
   #include <common>
   #include <logdepthbuf_pars_vertex>
   void main(){
    discUV=uv;
    worldPosition=(modelMatrix*vec4(position,1.)).xyz;
    axisX=normalize(modelMatrix[0].xyz);
    axisY=normalize(modelMatrix[1].xyz);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    #include <logdepthbuf_vertex>
   }`,
  fragmentShader:`varying vec2 discUV;varying vec3 worldPosition;
   varying vec3 axisX;varying vec3 axisY;
   uniform float amount;uniform vec3 tint;uniform float bladeCount;
   struct Lighting {vec4 sun;vec4 moon;float ambient;vec4 lamps[2];vec4 beacon;vec3 beam;};
   uniform Lighting propLight;
   #include <logdepthbuf_pars_fragment>
   float glint(vec3 light,vec3 view,vec3 normal,vec3 grain){
    vec3 halfAngle=light+view;
    halfAngle*=inversesqrt(max(1e-5,dot(halfAngle,halfAngle)));
    float face=pow(abs(dot(normal,halfAngle)),18.);
    return face*pow(abs(dot(halfAngle,grain)),3.)*.65+
      face*pow(max(0.,dot(light,grain)),4.)*.35;
   }
   void main(){
    #include <logdepthbuf_fragment>
    vec2 p=(discUV-.5)*2.;
    float radius=length(p);
    float sweep=smoothstep(.14,.46,radius)*(1.-smoothstep(.73,1.,radius));
    float blur=clamp(amount,0.,1.);
    float sector=.5+.5*cos(atan(p.y,p.x)*bladeCount);
    float arcs=mix(smoothstep(1.-.73*blur,1.,sector),1.,smoothstep(.58,1.,blur));
    vec3 radial=normalize(p.x*axisX+p.y*axisY);
    vec3 plane=normalize(cross(axisX,axisY));
    vec3 tangent=cross(plane,radial);
    vec3 normal=normalize(plane+tangent*.27);
    vec3 view=normalize(cameraPosition-worldPosition);
    float sun=propLight.sun.w*glint(normalize(propLight.sun.xyz),view,normal,tangent);
    float moon=propLight.moon.w*glint(normalize(propLight.moon.xyz),view,normal,tangent);
    float local=0.;
    for(int i=0;i<2;i++){
     vec4 lamp=propLight.lamps[i];
     if(lamp.w<=0.)continue;
     vec3 delta=lamp.xyz-worldPosition;
     float distanceSq=max(dot(delta,delta),.001);
     local+=lamp.w*glint(delta*inversesqrt(distanceSq),view,normal,tangent)*exp(-distanceSq/1200.);
    }
    vec3 beaconDelta=worldPosition-propLight.beacon.xyz;
    float beaconDistance=max(length(beaconDelta),.001);
    vec3 beaconRay=beaconDelta/beaconDistance;
    float beamAlignment=abs(dot(beaconRay.xz,propLight.beam.xz))+beaconRay.y*propLight.beam.y;
    local+=propLight.beacon.w*smoothstep(.995,.999,beamAlignment)*
      (1.-smoothstep(200.,1100.,beaconDistance))*glint(-beaconRay,view,normal,tangent);
    float light=clamp(sun+moon+local,0.,1.);
    vec3 highlights=vec3(1.,.87,.72)*(sun+min(local,1.))+vec3(.55,.72,1.)*moon;
    vec3 color=tint*mix(.11,.65,propLight.ambient)+highlights*.56;
    float opacity=blur*sweep*arcs*(mix(.008,.075,propLight.ambient)+light*.14);
    gl_FragColor=vec4(color,opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
  transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
 }));
 disc.name='Propeller sweep';
 disc.visible=false;
 return disc;
}
