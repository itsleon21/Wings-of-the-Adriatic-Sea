// Dimensions are unscaled model metres and service loads are game tuning, in tonnes.
// The block coefficient approximates submerged volume / (length × beam × draft).
export function hullContact(length:number,beam:number,tonnes:number,block:number,keelDepth:number){
 const draft=tonnes/(1.025*length*beam*block);
 return {length,beam,draft,waterline:keelDepth-draft};
}
export const shipHulls={
 ferry:hullContact(20,6.6,86,.53,1.15),
 fishing:hullContact(14,5,39,.49,1.15),
 sailing:hullContact(14,5,28,.40,1.15),
};
export const boatplaneHulls={
 redwing:hullContact(8.1,1.38,1.48,.32,.90),
 m5:hullContact(8.4,1.30,1.05,.30,1.00),
 s56:hullContact(7.63,1.48,1.15,.29,.78),
 fba17:hullContact(8.7,1.44,1.83,.31,.86),
 parasol:hullContact(7.63,1.48,1.31,.29,.78),
};
