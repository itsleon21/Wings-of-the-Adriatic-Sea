import * as T from 'three';
import type {DaylightValues} from './TimeOfDay.ts';
import type {WeatherValues} from './WeatherConfig.ts';

// Linear HDR radiance below the horizon, also used for the lower half of
// the sky probe. The disc is handled separately by direct lighting.
export function seaBounce(out:T.Color,clock:DaylightValues,w:WeatherValues){
 const smooth=T.MathUtils.smoothstep;
 const low=(1-smooth(clock.solarElevation,.02,.48))*clock.day;
 const clear=1-smooth(w.coverage,.12,.99);
 const day=clock.day;
 return out.setRGB(
  .002+day*(.052-.031*clear)+low*clear*.086,
  .005+day*(.096+.056*clear)+low*clear*.016,
  .011+day*(.134+.084*clear)-low*clear*.065
 );
}

// One coverage transfer for the terrain, the sea and the shaft integrator.
// Channels may coincide when a single cloud layout drives all weather.
export const cloudAttenuationGLSL=`
 float cloudExtinction(vec3 layers,float cover){
  float clear=layers.r*min(1.,cover/.38);
  float broken=mix(clear,layers.g,smoothstep(.38,.62,cover));
  return mix(broken,layers.b,smoothstep(.62,.97,cover));
 }
`;

// Three's radiance atlas is already filtered in linear space. Sample one
// broad lobe from the same PMREM as the aircraft. A slightly raised ray
// keeps the below-horizon water bounce out of sky reflections.
export const marineSkyGLSL=`
 uniform sampler2D skyRadiance;
 uniform vec3 probeLayout;
 #define ENVMAP_TYPE_CUBE_UV
 #define CUBEUV_TEXEL_WIDTH probeLayout.x
 #define CUBEUV_TEXEL_HEIGHT probeLayout.y
 #define CUBEUV_MAX_MIP probeLayout.z
 #include <cube_uv_reflection_fragment>
 vec3 skyLobe(vec3 fallback,vec3 ray,float day){
  if(probeLayout.z<4.||day<.002)return fallback;
  vec3 dir=normalize(vec3(ray.x,max(.064,ray.y),ray.z));
  vec3 radiance=bilinearCubeUV(skyRadiance,dir,max(4.,probeLayout.z-1.));
  return mix(fallback,min(radiance,vec3(1.65)),.86*day*smoothstep(-.065,.15,ray.y));
 }
`;
