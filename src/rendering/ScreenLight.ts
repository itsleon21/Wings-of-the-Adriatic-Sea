// The opaque ocean reserves 10 mantissa bits of the HDR alpha channel.
// This pass consumes them before atmospheric composition. No extra G-buffer.
export const screenLightGLSL=`
uniform mat4 screenInv,screenProj,screenView;
uniform float screenQuality;
vec3 atDepth(vec2 uv,float z){
 vec4 r=screenInv*vec4(uv*2.-1.,1.,1.);
 return r.xyz*(z/max(.00001,-r.z));
}
vec3 coastalLight(vec4 pixel,float z){
 vec3 P=atDepth(vUv,z);
 vec3 face=cross(dFdx(P),dFdy(P));
 if(screenQuality<.5||z>115.||z<.05)return pixel.rgb;
 if(screenQuality<10.&&z>50.)return pixel.rgb;
 float fade=screenQuality<10.?1.-smoothstep(28.,50.,z):1.-smoothstep(54.,115.,z);
 if(pixel.a>1.99&&pixel.a<3.99){
  // Trace in view space, retaining the prefiltered planar/environment
  // solution on misses, grazing edges, foam and self intersections.
  float bits=floor((pixel.a-2.)*512.+.5);
  vec2 tilt=(vec2(mod(bits,32.),floor(bits/32.))-16.)*.009;
  vec3 N=normalize(mat3(screenView)*vec3(tilt.x,1.,tilt.y));
  vec3 I=normalize(P),R=reflect(I,N);
  float grazing=clamp(-dot(I,N),0.,1.);
  if(grazing<.025||grazing>.93)return pixel.rgb;
  float stepLength=max(.19,z*.023),t=stepLength;
  // Project origin and ray once. Homogeneous projection is linear up
  // to the perspective divide, including asymmetric jittered frusta.
  vec4 clipOrigin=screenProj*vec4(P,1.);
  vec4 clipRay=screenProj*vec4(R,0.);
  float lastT=0.;
  for(int i=0;i<15;i++){
   if(float(i)>=screenQuality)break;
   vec3 Q=P+R*t;
   if(Q.z>-.08)break;
   vec4 clip=clipOrigin+clipRay*t;
   vec2 uv=clip.xy/clip.w*.5+.5;
   vec2 margin=min(uv,1.-uv);
   float edge=min(margin.x,margin.y);
   if(edge<.002)break;
   float dz=-Q.z-viewDepth(uv);
   if(dz>0.){
    // Binary refinement rejects foreground silhouettes with a depth discontinuity.
    float hi=t,lo=lastT;
    for(int j=0;j<3;j++){
     float mid=(lo+hi)*.5;
     Q=P+R*mid;clip=clipOrigin+clipRay*mid;
     vec2 probe=clip.xy/clip.w*.5+.5;
     float delta=-Q.z-viewDepth(probe);
     if(delta>0.){hi=mid;uv=probe;dz=delta;}else lo=mid;
    }
    vec4 hit=texture2D(tDiffuse,uv);
    if((hit.a>1.5&&hit.a<3.99)||hi<.22)break;
    float confidence=(1.-smoothstep(.04,.19+.014*z,dz))*smoothstep(.008,.1,edge)
      *smoothstep(.2,.85,hi)*(1.-smoothstep(6.,25.,hi))*(1.-smoothstep(.58,.93,grazing));
    return mix(pixel.rgb,min(hit.rgb,vec3(2.6)),fade*confidence*(.065+.16*pow(1.-grazing,3.)));
   }
   lastT=t;t+=stepLength;stepLength*=screenQuality<10.?1.57:1.32;
  }
  return pixel.rgb;
 }
 // Short range, depth-limited diffuse transfer. Near samples occupy more
 // solid angle. A tangent-plane bias keeps flat expanses neutral.
 vec3 n=face*inversesqrt(max(dot(face,face),1.e-18));
 float radius=clamp(.07*z,.16,2.4);
 vec2 span=vec2(screenProj[0][0],screenProj[1][1])*(.5*radius/z);
 vec3 bounced=vec3(0.);float occupied=0.;
 vec2 axis=vec2(.8,.6);
 for(int j=0;j<8;j++){
  if(screenQuality<10.&&j>=4)break;
  vec2 uv=vUv+axis*span*(.22+(screenQuality<10.?.213:.104)*float(j));
  axis=mat2(-.7374,.6755,-.6755,-.7374)*axis;
  if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))continue;
  vec3 delta=atDepth(uv,viewDepth(uv))-P;
  float len=length(delta);
  float w=max(0.,dot(n,delta)/max(.001,len)-.095)*(1.-smoothstep(.25,1.,len/radius));
  if(w<.003)continue;
  if(screenQuality<10.)w*=1.8;
  occupied+=w;
  bounced+=min(texture2D(tDiffuse,uv).rgb,vec3(1.65))*w;
 }
 return pixel.rgb*(1.-min(.27,occupied*.092)*fade)+min(pixel.rgb,vec3(.65))*bounced*.075*fade;
}`;
