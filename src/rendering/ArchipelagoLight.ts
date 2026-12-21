import * as T from 'three';
import {seaBounce} from './MarineLight.ts';
import type {DaylightValues} from './TimeOfDay.ts';
import type {WeatherValues} from './WeatherConfig.ts';

const smooth=T.MathUtils.smoothstep;
const neutralCloud=new T.Color(.92,.95,1);
const moonTint=new T.Color(.49,.66,.94);
const skyBlue=new T.Color(.66,.80,1);
const nightSky=new T.Color(.32,.48,.78);
const limestone=new T.Color(.32,.265,.19);

export function moonlightAt(clock:DaylightValues,weather:WeatherValues,phase:number){
 const elevation=smooth(clock.moonDirection[1],0,.17);
 const transmission=(1-.92*smooth(weather.coverage,.18,.94))*(1-.9*weather.rain);
 const mist=smooth(weather.fogFar,1500,7500);
 return elevation*clock.nightness*Math.pow(T.MathUtils.clamp(phase,0,1),.8)*transmission*(.20+.80*mist);
}

// One linear-light frame shared by the key, environment, water and aircraft.
// The radiometric ratios are art-directed for the existing ACES output pass.
export class ArchipelagoLight {
 readonly direction=new T.Vector3();
 readonly solar=new T.Vector3();
 readonly keyColor=new T.Color();
 readonly sky=new T.Color();
 readonly ground=new T.Color();
 readonly sea=new T.Color();
 readonly horizon=new T.Color();
 sun=0;moon=0;key=0;skyGain=0;environment=0;warmth=0;exposure=1;ambient=0;
 update(c:DaylightValues,w:WeatherValues,phase:number){
  const e=c.solarElevation,night=c.nightness,day=c.day;
  const overcast=smooth(w.coverage,.13,.96),mist=1-smooth(w.fogFar,1550,7400);
  const clear=(1-.78*overcast)*(1-.88*w.rain)*(1-.64*mist);
  // The air mass at low elevation removes more blue than red. Weather.sun
  // already includes cloud attenuation, so don't apply coverage twice.
  const beam=smooth(e,0,.057)*(.39+.61*smooth(e,.012,.36));
  this.sun=beam*T.MathUtils.clamp(w.sun/3.6,0,1)*(1-.71*w.rain)*(1-.39*mist);
  this.moon=moonlightAt(c,w,phase);
  this.solar.fromArray(c.solarDirection).normalize();
  // The sun and moon are antipodal. Cross the horizon only at zero direct
  // energy, rather than normalising their near-zero weighted sum.
  this.direction.fromArray(e>=0?c.solarDirection:c.moonDirection).normalize();
  this.warmth=c.warm*day*clear;
  this.keyColor.setRGB(1,.946-c.warm*(.17+.23*c.sunset),.846-c.warm*(.43+.18*c.sunset))
   .lerp(neutralCloud,.57*overcast).lerp(moonTint,1-smooth(e,-.055,.014));
  this.key=3.62*this.sun+.74*this.moon;
  // Zenith, reflected water and the broad horizon are distinct diffuse lobes.
  this.sky.copy(skyBlue).lerp(neutralCloud,.76*overcast).lerp(nightSky,night);
  seaBounce(this.sea,c,w);
  this.ground.copy(this.sea).multiplyScalar(1.15).lerp(limestone,day*.35);
  this.ground.r+=.045*night;this.ground.g+=.072*night;this.ground.b+=.12*night;
  this.skyGain=.12+.33*night+day*(.22+.69*w.ambient+.36*overcast)+.48*c.warm;
  this.environment=.68+.18*day+.10*overcast*day-.055*night;
  this.horizon.setRGB(.036,.054,.079).multiplyScalar(.76*day+.12*night);
  const gold=this.warmth*(1-smooth(e,.15,.63));
  this.horizon.r+=gold*.23;this.horizon.g+=gold*.123;this.horizon.b+=gold*.046;
  this.ambient=.037*night+day*(1-.42*overcast-.16*w.rain);
  this.exposure=.94+.29*night+.078*c.warm+.075*overcast*day;
  return this;
 }
}

// Adapt in stops, with faster recovery when emerging into bright sunlight.
export function adaptExposure(current:number,target:number,dt:number){
 if(dt<=0)return current;
 const rate=target<current?2.35:1.12;
 return current*Math.pow(target/current,-Math.expm1(-rate*dt));
}
