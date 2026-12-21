export const qualityPresets={
 cinema:{name:'电影',resolution:1.25,cloudScale:.56,shadows:true,reflection:true},
 ultra:{name:'极致',resolution:1,cloudScale:.45,shadows:true,reflection:true},
 high:{name:'精致',resolution:1,cloudScale:.30,shadows:true,reflection:true},
 balanced:{name:'平衡',resolution:.80,cloudScale:.30,shadows:true,reflection:false},
 performance:{name:'流畅',resolution:.65,cloudScale:.20,shadows:false,reflection:false},
} as const;
export type QualityId=keyof typeof qualityPresets;
export function resolveQuality(value:string|null):QualityId{return value==='cinema'||value==='ultra'||value==='balanced'||value==='performance'?value:'high';}
