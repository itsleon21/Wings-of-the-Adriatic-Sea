import {Quaternion,Vector3} from 'three';
import type {AircraftId} from './FlightConfig.ts';
import type {WaterSample,WaterSide} from './WaterContact.ts';

// Lowest model-space vertex in each longitudinal fifth of the exported float or hull.
const stations:Record<AircraftId,number[][]>={
 mc72:[[-3.474,-1.769],[-2.182,-1.826],[-1.965,-1.827],[-.816,-1.703],[.521,-1.559]],
 s6:[[-2.690,-1.711],[-1.483,-1.817],[-.891,-1.820],[-.296,-1.659],[.901,-1.534]],
 gloster6:[[-2.908,-1.711],[-1.651,-1.817],[-1.035,-1.820],[-.415,-1.659],[.831,-1.534]],
 m67:[[-2.061,-1.621],[-1.595,-1.640],[-.728,-1.623],[.539,-1.417],[1.805,-1.280]],
 m5:[[-2.641,-.989],[-2.208,-1.001],[-.736,-.873],[.996,-.281],[2.766,.116]],
 redwing:[[-3.162,-.900],[-2.515,-.900],[-.792,-.872],[.939,-.514],[2.639,-.199]]
};
const offset=new Vector3();
export function keelContact(id:AircraftId,side:WaterSide,span:number,position:Vector3,attitude:Quaternion,water:WaterSample,heading:number){
 const arm=side*span;
 let support=-Infinity,x=0,z=0;
 for(const [station,height] of stations[id]){
  offset.set(arm,height,station).applyQuaternion(attitude);
  const level=water.height+water.dx*(offset.x-arm*Math.cos(heading))+water.dz*(offset.z+arm*Math.sin(heading));
  if(level-offset.y>support){support=level-offset.y;x=position.x+offset.x;z=position.z+offset.z;}
 }
 return{support,x,z,side};
}
