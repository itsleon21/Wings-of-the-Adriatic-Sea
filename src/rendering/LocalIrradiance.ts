import * as T from 'three';
import {islands,coveCave,coveRoofBottom,hotelIsland,hotelPoint,hotelScale,hotelWidthScale} from '../world/WorldConfig.ts';
import type {ArchipelagoLight} from './ArchipelagoLight.ts';

const cave=islands.find(i=>i.id==='cove')!;
const smooth=T.MathUtils.smoothstep;
export function shelterAt(p:T.Vector3){
 // Inverse of covePoint, relative to the island centre.
 const x=p.z-cave.z,z=cave.x-p.x;
 const edge=Math.min(x-coveCave.minX,coveCave.maxX-x,coveCave.halfWidth-Math.abs(z-coveCave.z));
 if(edge<=0)return 0;
 return smooth(edge,0,30)*smooth(coveRoofBottom(z,x)-p.y,0,12);
}

// Predict metering in stops from the actual lens direction. No GPU readback,
// and no abrupt exposure jumps from a passing boat or lightning flash.
export function lensExposure(light:ArchipelagoLight,p:T.Vector3,forward:T.Vector3,cloud:number){
 const shelter=shelterAt(p),mist=T.MathUtils.clamp(cloud,0,1);
 const glare=smooth(forward.dot(light.solar),.68,.998)*light.sun*(1-shelter)*(1-mist);
 const sky=smooth(forward.y,-.14,.72)*light.sun;
 const shadow=smooth(-forward.y,.12,.95)*(1-light.sun)*.09;
 return light.exposure*2**(.76*shelter-.39*glare-.14*sky-.21*mist+shadow);
}

const wall=hotelPoint(0,190),pier=hotelPoint(-85*hotelWidthScale,189);
export const quayFrame=new T.Vector4(wall.x,wall.z,hotelIsland.height,101*hotelScale*hotelWidthScale);
export const timberFrame=new T.Vector4(pier.x,pier.z,60,3.3);

// Finite reflecting surfaces. Project each receiver onto its closest point
// on the wall/deck. Distance terms approximate their visible solid angles.
export const localBounceGLSL=`
vec3 quayDelta=vec3(quayFrame.x,clamp(vPackedWorld.y,1.,quayFrame.z),
 clamp(vPackedWorld.z,quayFrame.y-quayFrame.w,quayFrame.y+quayFrame.w))-vPackedWorld;
float wallD2=dot(quayDelta,quayDelta);
float wallWeight=(1.-smoothstep(0.,8.,quayDelta.x))*460./(460.+wallD2);
float wallFace=max(0.,dot(packedN,quayDelta)*inversesqrt(1.+wallD2));
vec3 deckDelta=vec3(clamp(vPackedWorld.x,timberFrame.x,timberFrame.x+timberFrame.z),
 timberFrame.w,timberFrame.y)-vPackedWorld;
float deckD2=dot(deckDelta,deckDelta);
float deckWeight=55./(55.+deckD2);
float deckFace=max(0.,dot(packedN,deckDelta)*inversesqrt(1.+deckD2));
float bounceSun=incidentFlux.x*(1.-cloudShade*cloudEnabled*.8);
float bounceSky=incidentFlux.y;
float waterView=(1.-smoothstep(1.,38.,vPackedWorld.y))*(1.-deckWeight*.65);
float downFacing=max(0.,.28-.72*packedN.y);
vec3 relay=vec3(.034,.117,.143)*waterView*downFacing*(bounceSky*.52+bounceSun*max(0.,airSun.y));
relay+=vec3(1.,.82,.59)*wallWeight*wallFace*(.074*bounceSky+.31*bounceSun*max(0.,airSun.x)*airColor);
relay+=vec3(1.,.51,.20)*deckWeight*deckFace*(.067*bounceSky+.19*bounceSun*max(0.,airSun.y)*airColor);
reflectedLight.indirectDiffuse*=1.-.28*deckWeight-.16*wallWeight;
reflectedLight.indirectDiffuse+=material.diffuseColor*relay;
`;
