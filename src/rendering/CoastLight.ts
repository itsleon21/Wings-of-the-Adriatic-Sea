import * as T from 'three';
import {allLandforms, terrainHeight, terrainRadii} from '../world/WorldConfig.ts';

// One texel covers 24 metres. Fine cast shadows still come from the light cameras.
// Two adjacent tiles follow the morning and evening solar azimuths in TimeOfDay.
const columns = 640, rows = 576, metres = 24;
const west = -columns * metres / 2, north = -7680;
const slopes = [.025, .16, .46] as const;
const southing = .35;

export function bakeCoastLight(cached?:Uint8Array) {
 if(cached)return coastTexture(cached);
 const count = columns * rows;
 const land = new Float32Array(count);
 const proximity = new Float32Array(count).fill(1100);
 for (const island of allLandforms) {
  const {rx, rz} = terrainRadii(island);
  const startX = Math.max(0, Math.floor((island.x - rx * 1.125 - west) / metres));
  const endX = Math.min(columns, Math.ceil((island.x + rx * 1.125 - west) / metres));
  const startZ = Math.max(0, Math.floor((island.z - rz * 1.125 - north) / metres));
  const endZ = Math.min(rows, Math.ceil((island.z + rz * 1.125 - north) / metres));
  for (let j = startZ; j < endZ; j++) for (let i = startX; i < endX; i++) {
   const k = j * columns + i;
   const height = terrainHeight(island, west + (i + .5) * metres, north + (j + .5) * metres);
   if (height > 0) {land[k] = Math.max(land[k], height); proximity[k] = 0;}
  }
 }
 // Distance to dry land localises sea mist even where the island lies upwind of the sun.
 for (const step of [1, -1]) {
  const diagonal = metres * Math.SQRT2;
  for (let j = step > 0 ? 1 : rows-2; j >= 0 && j < rows; j += step) {
   for (let i = step > 0 ? 1 : columns-2; i > 0 && i < columns-1; i += step) {
    const k = j*columns+i, prev = k-step*columns;
    proximity[k] = Math.min(proximity[k], proximity[k-step]+metres, proximity[prev]+metres,
     proximity[prev-1]+diagonal, proximity[prev+1]+diagonal);
   }
  }
 }
 const data = new Uint8Array(count * 8);
 const stride = metres * Math.hypot(1, southing);
 for (const tile of [0, 1]) {
  const step = tile ? 1 : -1;
  // Each column reads the skyline of the preceding column towards the light.
  let ahead = new Float32Array(rows*3), here = new Float32Array(rows*3);
  for (let i = step > 0 ? 0 : columns-1; i >= 0 && i < columns; i += step) {
   for (let j = 0; j < rows; j++) {
    const k = j*columns+i, offset = (j*columns*2+tile*columns+i)*4;
    const next = Math.min(j+1,rows-1)*3;
    for (let band = 0; band < 3; band++) {
     const level = j*3+band;
     const upstream = ahead[level] + (ahead[next+band]-ahead[level])*southing;
     here[level] = Math.max(land[k], upstream-slopes[band]*stride);
     data[offset+band] = Math.min(255, Math.round(here[level]));
    }
    data[offset+3] = Math.round(255*(1-T.MathUtils.smoothstep(proximity[k], 60, 1000)));
   }
   [ahead,here]=[here,ahead];
  }
 }
 return coastTexture(data);
}
function coastTexture(data:Uint8Array){
 const texture = new T.DataTexture(data, columns*2, rows, T.RGBAFormat);
 texture.name = 'Adriatic headland shadow heights and coastal air';
 texture.magFilter = texture.minFilter = T.LinearFilter;
 texture.needsUpdate = true;
 return texture;
}

export const coastLightGLSL = /* glsl */`
 uniform sampler2D coastLightMap;
 // x is the atlas tile, y the solar slope, z the daylight transmission.
 uniform vec3 coastSun;
 vec4 coastAirAt(vec2 worldXZ) {
  vec2 uv=(worldXZ-vec2(${west}.,${north}.))/vec2(${columns*metres}.,${rows*metres}.);
  if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec4(0.);
  uv.x=(clamp(uv.x,${.5/columns},${1-.5/columns})+coastSun.x)*.5;
  return texture2D(coastLightMap,uv);
 }
 float headlandShadow(vec4 field,float height) {
  vec3 heights=field.rgb*255.;
  float ceiling=mix(heights.r,heights.g,clamp((coastSun.y-.025)/.135,0.,1.));
  ceiling=mix(ceiling,heights.b,clamp((coastSun.y-.16)/.30,0.,1.));
  return smoothstep(2.5,14.,ceiling-height)*coastSun.z;
 }`;
