import profile from './mc72-outline.json' with {type:'json'};

export {profile};
export const d = profile.datum;
export const stationZ = (s: number) => d.cowlZ + (s - d.cowlStation) * (d.tailZ - d.cowlZ) / (d.tailStation - d.cowlStation);
export const lineY = (y: number) => d.shaftY + (d.shaftLine - y) * d.heightScale;
export const breadth = (x: number) => x * d.breadthScale;
export const mc72CockpitEye = [0, .69, stationZ(795)] as const;
export const mc72FloatHalfSpan = breadth(201);
export const mc72Wingtip = {y: lineY(313), z: stationZ(588)};
