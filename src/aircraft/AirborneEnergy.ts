import type {FlightTuning} from './FlightConfig.ts';
/** Specific-energy approximation; lift changes the path, thrust/drag/gravity change speed. */
export function airborneSpeed(C:Readonly<FlightTuning>,speed:number,verticalSpeed:number,bank:number,throttle:number,alignment=1,groundEffect=0){
 const v=Math.max(1,speed),bankLoad=Math.min(2.5,1/Math.max(.4,Math.abs(Math.cos(bank)))),loadFactor=bankLoad;
 const turningDrag=5*(loadFactor**2-1)*(C.raceHandling?.turnDrag??1);
 const inducedDrag=(1-.43*groundEffect)*.12*C.gravity*(C.liftSpeed/Math.max(v,C.liftSpeed*.85))**2*(1+turningDrag);
 const cruiseInduced=.12*C.gravity*(C.liftSpeed/C.cruiseSpeed)**2;
 const parasiteDrag=Math.max(0,C.linearDrag*v+C.drag*v*v-cruiseInduced);
 const boost=Math.min(1,Math.max(0,(v/C.cruiseSpeed-.72)/.46));
 // Give the last part of the lever its record-run reserve. Blend in only
 // after lift-off, keeping static thrust continuous with the water run.
 const curve=C.id==='m5'?2:C.id==='mc72'&&!C.raceHandling?2.35:1;
 const t=Math.min(1,Math.max(0,(v-C.takeoffSpeed)/(C.cruiseSpeed-C.takeoffSpeed)));
 const power=curve===1?throttle:throttle+(Math.pow(Math.max(0,throttle),curve)-throttle)*t*t*(3-2*t);
 const thrust=power*C.thrust*(1+(C.raceHandling?.highSpeedPower??0)*boost*boost*(3-2*boost))*Math.max(.35,alignment);
 return {acceleration:thrust-parasiteDrag-inducedDrag-C.gravity*verticalSpeed/v,inducedDrag,loadFactor};
}
