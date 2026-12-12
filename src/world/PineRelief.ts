/** Limestone bedding tilts along the headlands. Joints interrupt the same bed at
 * different points, so entire ledges stand out in the low light. */
export function pineLimestoneRelief(x:number,z:number,height:number,shore:number){
 const bedding=height + .105*z - .053*x;
 const joints=z/21 + .16*Math.sin(x*.083) + height*.019;
 const column=Math.floor(joints);
 const width=.15+.05*Math.sin(column*7.321);
 const edge=Math.abs(joints-column-.5);
 const face=Math.max(0,1-(edge/.51)**4);
 const bedOffset=2.4*Math.sin(column*4.23)+1.9*Math.sin(z*.043);
 const strata=bedding+bedOffset;
 const ledge=Math.sin(strata*.54);
 const shelf=(Math.tanh(3.2*ledge)+.36*Math.sin(strata*.24)) * 2.9;
 const blocks=face*(3.2+3*Math.sin(column*3.73))-(1-face)*width*16;
 const grain=1.1*Math.sin(x*.21+z*.15)*Math.sin(z*.094-height*.18);
 return shore*(shelf+blocks+grain);
}
