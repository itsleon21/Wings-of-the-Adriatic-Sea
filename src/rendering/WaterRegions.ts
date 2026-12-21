import {allLandforms} from '../world/WorldConfig.ts';

// Relative attenuation, suspended mineral return, weed density, surf energy.
// Region weights fall off through the shelf, without a hard atlas boundary.
export const waterRegions={
 coral:[-.33,.06,-.14,.06], hotel:[-.14,.22,-.06,-.16],
 harbor:[.44,.64,.02,-.22], pine:[.06,-.16,.23,.1],
 cove:[-.09,.45,.14,-.12], 'north-coast':[.08,-.21,.08,.45],
 town:[.17,.31,.03,-.07], lighthouse:[-.07,-.09,.09,.22]
} as const;

export const regionGLSL=`
const vec4 waterTint[${allLandforms.length}]=vec4[${allLandforms.length}](
 ${allLandforms.map(({id})=>'vec4('+waterRegions[id as keyof typeof waterRegions].join(',')+')').join(',')}
);
vec4 waterRegion(vec2 p,int i){
 vec2 r=(p-islands[i].xy)/islands[i].zw;
 return (1.-smoothstep(.62,2.26,dot(r,r)))*waterTint[i];
}`;
