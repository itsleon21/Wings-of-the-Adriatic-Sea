/** Reuse the light-space depth maps computed for the airframe and nearby scenery.
 * Water uses an orthographic light camera, as do the opaque shadow receivers.
 * Read packed depth with nearest filtering, then blend comparison results.
 */
export const seaLightGLSL=`
 uniform sampler2D packedAircraft,packedSunNear;
 uniform mat4 packedAircraftMatrix,packedNearMatrix;
 uniform float packedAircraftEnabled,packedEnabled,packedShadowSize;
 uniform vec4 hullPose;
 uniform vec4 hullSize;

 float seaShadow(sampler2D atlas,vec3 q,float spread,float bias){
  vec3 margin=min(q,1.-q);
  float edge=smoothstep(0.,.048,min(margin.x,min(margin.y,margin.z)));
  if(edge<=0.)return 0.;
  float shade=0.;
  float stepSize=1./packedShadowSize;
  // Symmetric kernel; the water surface itself never casts.
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
   vec2 tap=vec2(float(x),float(y));
   vec4 packedZ=texture2D(atlas,q.xy+tap*max(stepSize,spread));
   float z=dot(packedZ,vec4(.99609375,.00389099121,.00001519918,.00000005960464));
   shade+=(x==0?2.:1.)*(y==0?2.:1.)*smoothstep(bias,bias*2.,q.z-z);
  }
  return shade*edge*.0625;
 }

 float castOnWater(vec3 world,float footprint){
  if(packedEnabled<.5)return 0.;
  float shade=seaShadow(packedSunNear,(packedNearMatrix*vec4(world,1.)).xyz,
    min(.003,(.07+footprint*.30)/140.),.00017);
  if(packedAircraftEnabled>.5){
   vec3 q=(packedAircraftMatrix*vec4(world,1.)).xyz;
   float spread=(.025+max(0.,q.z-.5)*.85+min(.35,footprint)*.28)/28.;
   shade=max(shade,seaShadow(packedAircraft,q,spread,.00019));
  }
  return shade;
 }

 // A soft, short-range loss of skylight under the keel(s), even in overcast light.
 float hullContactShade(vec3 world){
  if(hullSize.w<=0.)return 0.;
  vec2 v=world.xz-hullPose.xy;
  vec2 local=vec2(dot(v,hullPose.zw),dot(v,vec2(-hullPose.w,hullPose.z)));
  local.x=abs(local.x)-hullSize.x;
  local/=hullSize.yz;
  float r2=dot(local,local);
  return hullSize.w*(1.-smoothstep(.03,1.5,r2));
 }`;
