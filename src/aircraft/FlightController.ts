import {keelContact} from './KeelProfile.ts';
import {airborneSpeed} from './AirborneEnergy.ts';
import { Euler, Quaternion, Vector3, MathUtils } from 'three';
import {touchdownProblems} from './LandingEnvelope.ts';
import {hasTwinFloats,hullWaterContact,keelHeights} from './WaterContact.ts';
import type {TouchdownContact,WaterField} from './WaterContact.ts';
import { FlightConfig, Spawn } from './FlightConfig.ts';
import type { FlightTuning } from './FlightConfig.ts';
export type ManeuverId = 'loop' | 'immelmann';
export type FlightState = 'ON_WATER' | 'TAKEOFF_RUN' | 'AIRBORNE' | 'LANDING' | 'CRASHED' | 'RESETTING';
export interface FlightInput { pitch: number; roll: number; yaw: number; throttle: number; aerobatic?: boolean }
export const neutralInput = (): FlightInput => ({ pitch: 0, roll: 0, yaw: 0, throttle: 0 });
const flatWater=()=>({height:0,dx:0,dz:0,velocity:0});
export class FlightController {
  readonly position = new Vector3(); readonly previousPosition = new Vector3();
  readonly velocity = new Vector3(); readonly orientation = new Quaternion(); readonly previousOrientation = new Quaternion();
  state: FlightState = 'ON_WATER'; throttle = 0; pitch = 0; bank = 0; heading = Spawn.heading;
  crashReason = ''; hardLanding=false; landingCount = 0; rolling = false;
  maneuver: ManeuverId|null=null; maneuverProgress=0;private maneuverAngle=0;private maneuverRoll=0;private maneuverEntryPitch=0;private maneuverEntryBank=0;
  get maneuverName(){return this.maneuver==='loop'?'垂直筋斗':this.maneuver==='immelmann'?'殷麦曼转向':'';}
  private clearManeuver(){this.maneuver=null;this.maneuverProgress=this.maneuverAngle=this.maneuverRoll=this.maneuverEntryPitch=this.maneuverEntryBank=0;}
  requestManeuver(id:ManeuverId):string {
    if(!this.tuning.aerobatics||this.tuning.id==='redwing')return '此机型不支持辅助特技';
    if(this.maneuver)return '当前特技进行中';
    if(this.state!=='AIRBORNE')return '起飞后才能执行特技';
    if(this.altitude<180)return '特技需要海拔至少180米，并远离岛屿';
    if(this.airspeed<85)return '特技需要空速至少306 km/h';
    if(Math.abs(this.levelBank)>.2||Math.abs(this.pitch)>.12||Math.abs(this.velocity.y)/this.airspeed>.15||this.rolling)return '先松开操纵键，恢复平飞姿态';
    this.clearManeuver();this.maneuver=id;this.maneuverEntryPitch=this.pitch;this.maneuverEntryBank=this.levelBank;this.waterPitch=this.waterBank=0;return `${this.maneuverName}开始 · 油门仍可调节`;
  }
  simulationTime=0;waterImpact=0;planing=0;floatLoadLeft=0;floatLoadRight=0;
  lastTouchdown?:TouchdownContact;
  private windX=0;private windZ=0;
  private waterField?:WaterField;private waterPitch=0;private waterBank=0;
  setWind(x:number,z:number){this.windX=Number.isFinite(x)?x:0;this.windZ=Number.isFinite(z)?z:0;}
  setWaterSurface(field:WaterField){this.waterField=field;this.reset(this.state==='AIRBORNE');}
  private forward = new Vector3(); private up = new Vector3(); private acceleration = new Vector3();
  private euler = new Euler(0, 0, 0, 'YXZ');
  readonly tuning: Readonly<FlightTuning>;
  private readonly realistic:boolean;
  engineHeat=0;
  buffet=0;
  groundEffect=0;
  private deliveredPower=0;
  get shaftPower(){return this.deliveredPower;}
  get thermalLimit(){return MathUtils.smoothstep(this.engineHeat,1,1.25);}
  readonly surfaceInput={pitch:0,roll:0,yaw:0};
  constructor(airborne = false, tuning: Readonly<FlightTuning> = FlightConfig, realistic=false) { this.realistic=realistic;this.tuning=tuning;this.reset(airborne); }
  private get restingHeight(){return this.tuning.restingOffset??(this.tuning.hullOffset-.17);}
 private sampleWater(){return hullWaterContact(this.waterField??flatWater,this.position.x,this.position.z,this.heading,this.simulationTime,this.tuning.floatHalfSpan);}
  private hullSupport(water:ReturnType<typeof hullWaterContact>,twin:boolean){
    const probe=(side:-1|0|1)=>keelContact(this.tuning.id,side,this.tuning.floatHalfSpan,this.position,this.orientation,side===0?water.center:side===1?water.right:water.left,this.heading);
    if(!twin)return probe(0);
    const left=probe(-1),right=probe(1);
    return left.support>=right.support?left:right;
  }
  get landingContact(){
    const water=this.sampleWater(),keels=keelHeights(water,this.levelBank,this.tuning.floatHalfSpan,hasTwinFloats(this.tuning.id));
    const sample=keels.first===-1?water.left:keels.first===1?water.right:water.center;
    return{clearance:this.position.y-this.tuning.hullOffset-Math.max(keels.left,keels.right,keels.center),verticalSpeed:this.velocity.y-(sample.velocity??0)};
  }
  get airspeed(){return Math.hypot(this.velocity.x-this.windX,this.velocity.y,this.velocity.z-this.windZ);}
  get groundSpeed(){return Math.hypot(this.velocity.x,this.velocity.z);}
  get groundTrack(){return this.groundSpeed<3?this.heading:Math.atan2(-this.velocity.x,-this.velocity.z);}
  get altitude() { return Math.max(0, this.position.y - this.tuning.hullOffset); }
  get levelBank() { return Math.atan2(Math.sin(this.bank),Math.cos(this.bank)); }
  reset(airborne = false) {
    this.clearManeuver();this.state = 'RESETTING';this.simulationTime=0;this.waterImpact=0;this.waterPitch=this.waterBank=0; this.position.set(Spawn.x, airborne ? 130 : this.restingHeight, Spawn.z);
    const initial=airborne?this.tuning.initialSpeed:0;
    this.velocity.set(-Math.sin(Spawn.heading)*initial,0,-Math.cos(Spawn.heading)*initial); this.throttle = airborne ? 0.6 : 0;
    this.resetControls(this.throttle);
    this.lastTouchdown=undefined;this.planing=this.floatLoadLeft=this.floatLoadRight=0;
    if(airborne){this.velocity.x+=this.windX;this.velocity.z+=this.windZ;}
    this.pitch = this.bank = 0; this.heading = Spawn.heading; this.crashReason = ''; this.hardLanding=false; this.landingCount = 0; this.rolling = false;
    if(!airborne&&this.waterField)this.position.y+=hullWaterContact(this.waterField,this.position.x,this.position.z,this.heading,0,this.tuning.floatHalfSpan).height;
    this.setOrientation(); this.previousPosition.copy(this.position); this.previousOrientation.copy(this.orientation);
    this.state = airborne ? 'AIRBORNE' : 'ON_WATER';
  }
  recoverAt(position:Vector3,heading:number){
    const time=this.simulationTime,landings=this.landingCount;
    this.reset(true);this.simulationTime=time;this.landingCount=landings;
    this.position.copy(position);this.heading=heading;
    this.velocity.set(-Math.sin(heading)*this.tuning.initialSpeed+this.windX,0,-Math.cos(heading)*this.tuning.initialSpeed+this.windZ);
    this.setOrientation();this.previousPosition.copy(this.position);this.previousOrientation.copy(this.orientation);
  }
  private setOrientation() { this.orientation.setFromEuler(this.euler.set(this.pitch+this.waterPitch, this.heading, this.bank+this.waterBank, 'YXZ')); }
  private resetControls(power:number){
    this.engineHeat=this.buffet=this.groundEffect=0;
    this.deliveredPower=power;
    this.surfaceInput.pitch=this.surfaceInput.roll=this.surfaceInput.yaw=0;
  }
  moorAt(x:number,z:number,heading:number){this.resetControls(0);this.clearManeuver();this.waterImpact=this.planing=this.floatLoadLeft=this.floatLoadRight=0;this.lastTouchdown=undefined;this.position.set(x,this.restingHeight,z);this.heading=heading;this.bank=this.pitch=this.waterPitch=this.waterBank=0;this.velocity.set(0,0,0);this.throttle=0;this.rolling=false;this.state='ON_WATER';this.position.y+=this.sampleWater().height;this.setOrientation();this.previousPosition.copy(this.position);this.previousOrientation.copy(this.orientation);}
  crash(reason: string) { if (this.state === 'CRASHED') return; this.clearManeuver();this.state = 'CRASHED'; this.resetControls(0);this.crashReason = reason; this.velocity.set(0, 0, 0); this.throttle = 0; this.rolling = false; }
  private updateManeuver(dt:number,waterHeight:number){
    const C=this.tuning,id=this.maneuver!,total=id==='loop'?Math.PI*2:Math.PI;
    const before=this.velocity.clone();
    if(this.maneuverAngle<total){
      this.maneuverAngle=Math.min(total,this.maneuverAngle+.85*dt);const t=Math.min(1,this.maneuverAngle/.35),entry=1-t*t*(3-2*t);this.pitch=this.maneuverAngle+this.maneuverEntryPitch*entry;this.bank=this.maneuverEntryBank*entry;
    }else if(id==='immelmann'){this.maneuverRoll=Math.min(Math.PI,this.maneuverRoll+1.65*dt);this.bank=this.maneuverRoll;}
    this.setOrientation();this.forward.set(0,0,-1).applyQuaternion(this.orientation);
    const speed=Math.max(0,this.airspeed+(airborneSpeed(C,this.airspeed,this.airspeed*this.forward.y,0,this.deliveredPower).acceleration)*dt);
    this.velocity.copy(this.forward).multiplyScalar(Math.min(C.maxSpeed,speed));
    this.velocity.x+=this.windX;this.velocity.z+=this.windZ;
    // Trapezoidal integration follows the arc; no teleport or extra invulnerability.
    this.position.addScaledVector(before,dt*.5).addScaledVector(this.velocity,dt*.5);
    this.maneuverProgress=id==='loop'?this.maneuverAngle/total:.75*this.maneuverAngle/total+.25*this.maneuverRoll/Math.PI;
    if(this.position.y-C.hullOffset<=waterHeight){this.crash('特技时接触水面，请先爬升至安全高度');return;}
    if(speed<C.liftSpeed*.85){this.crash('特技空速不足，请保留足够油门后重试');return;}
    if(this.maneuverAngle>=total&&(id==='loop'||this.maneuverRoll>=Math.PI)){
      if(id==='immelmann')this.heading+=Math.PI;
      this.pitch=this.bank=0;this.clearManeuver();this.setOrientation();
    }
  }
  update(dt: number, input: FlightInput) {
    if (!Number.isFinite(dt) || dt <= 0 || this.state === 'CRASHED') return;
    const C=this.tuning;
    dt = Math.min(dt, 1 / 30);this.simulationTime+=dt;this.waterImpact*=Math.exp(-dt*3); this.previousPosition.copy(this.position); this.previousOrientation.copy(this.orientation);
    this.throttle = Math.max(0, Math.min(1, this.throttle + input.throttle * C.throttleRate * dt));
    const race=C.raceHandling,spool= race?.throttleResponse??1.8;
    // Normalized thermal reserve. Cooling improves with airflow and reduced power.
    const airflow=Math.min(1,this.airspeed/C.cruiseSpeed);
    const heating=MathUtils.smoothstep(this.throttle,.84,1);
    // Gameplay endurance in seconds, not a measured coolant temperature.
    const endurance=C.id==='mc72'?61:C.id==='s6'?74:C.id==='gloster6'?67:C.id==='m5'?93:80;
    const heatRate=heating*(1.28-.28*airflow)/endurance-(1-heating)*(.025+.018*airflow);
    this.engineHeat=MathUtils.clamp(this.engineHeat+heatRate*dt,0,1.25);
    const powerTarget=Math.min(this.throttle,1-.24*this.thermalLimit);
    const spoolRate=powerTarget>this.deliveredPower?spool:spool*4/3;
    this.deliveredPower=this.realistic||race||this.thermalLimit>0
      ? this.deliveredPower+(powerTarget-this.deliveredPower)*(1-Math.exp(-spoolRate*dt))
      : powerTarget;
    // Pilot demand is filtered before the visible surfaces and the airframe.
    // Heavy racers stiffen near top speed. The light Gloster reverses quickly.
    const feel=controlFeel[C.id];
    const load=MathUtils.clamp((this.airspeed/C.cruiseSpeed-.7)/.6,0,1);
    const lag=feel?feel.lag*(1+load*feel.stiffness):0;
    const servo=lag>0?-Math.expm1(-dt/lag):1-Math.exp(-dt*C.attitudeResponse*(this.realistic?4:5));
    for(const axis of ['pitch','roll','yaw'] as const){
      this.surfaceInput[axis]+=(input[axis]-this.surfaceInput[axis])*(race&&axis==='roll'?1:servo);
    }
    const water=this.sampleWater();
    if(this.maneuver){this.buffet=this.groundEffect=0;this.updateManeuver(dt,water.height);return;}
    const speed = this.airspeed, onWater = this.state !== 'AIRBORNE';
    const response = 1 - Math.exp(-C.attitudeResponse * dt), authority = Math.min(1, Math.max(0.15, speed / C.liftSpeed));
    const controls=this.surfaceInput;
    const span=C.id==='m5'?11.9:C.id==='mc72'?9.5:C.id==='gloster6'?9:C.id==='redwing'?12:9.7;
    const clearance=Math.max(0,this.altitude-water.height);
    const uprightLift=MathUtils.smoothstep(Math.cos(this.bank),.55,1);
    this.groundEffect=onWater?0:uprightLift/(1+(3.1*(clearance+.8)/span)**2);
    const stallSpeed=C.liftSpeed/Math.sqrt(Math.max(.65,Math.cos(this.bank)));
    const margin=speed/stallSpeed;
    const buffetTarget=onWater||input.aerobatic?0:(1-MathUtils.smoothstep(margin,.83,1.07))*MathUtils.smoothstep(this.pitch,-.12,.07);
    this.buffet+=(buffetTarget-this.buffet)*(-Math.expm1(-dt*6));
    const vibration=this.buffet*(Math.sin(this.simulationTime*32)+.42*Math.sin(this.simulationTime*49));
    const liftAuthority=this.realistic&&!onWater?Math.min(1,Math.max(.15,(speed/C.liftSpeed)**2)):1;
    const waterControl=0.045+0.085*this.planing;
    // The force needed to deflect an unboosted elevator rises with dynamic pressure.
    // Keep full flare authority and avoid affecting the automatic aerobatic path.
    const pressure=onWater?0:MathUtils.smoothstep(speed,C.cruiseSpeed*.91,C.maxSpeed);
    const travel=1-pressure*(C.id==='mc72'?.25:C.id==='s6'?.18:C.id==='gloster6'?.13:C.id==='m5'?.11:.12);
    this.pitch += (controls.pitch * (onWater ? waterControl : C.maxPitch*liftAuthority*travel) + vibration*.021-this.buffet*.065 - this.pitch) * response;
    this.rolling=!onWater&&C.aerobatics&&Boolean(input.aerobatic)&&Math.abs(input.roll)>.05&&speed>=C.liftSpeed*.9;
    if(this.rolling) this.bank-=controls.roll*C.rollRate*authority*dt;
    else {
      const upright=Math.round(this.bank/(Math.PI*2))*Math.PI*2;
      const returning=Math.abs(input.roll)<.025;
      const rate=(race?.rollResponse??C.attitudeResponse)*(1-.32*pressure)*(1-.22*this.buffet);
      const rollResponse=feel||!onWater?-Math.expm1(-rate*(returning?(feel?.recovery??.87):1)*dt):response;
      this.bank += (upright+(onWater?0:-controls.roll*C.maxBank*authority)+vibration*.042-this.buffet*.045-this.bank)*rollResponse;
    }
    let bankTurn=Math.sin(this.bank)*C.turnRate*authority;
    let rudderAuthority=onWater?1:authority;
    if(this.realistic){
      // Upright coordinated turn: omega = g tan(bank) / true airspeed.
      // Bound the approximation through knife-edge and inverted attitudes.
      const lateralLift=Math.sin(this.bank)/Math.max(.5,Math.abs(Math.cos(this.bank)));
      bankTurn=onWater?0:C.gravity*lateralLift*liftAuthority/Math.max(speed,C.liftSpeed*.65);
      rudderAuthority=onWater
        ? Math.min(1,this.groundSpeed/(C.takeoffSpeed*.42)+this.deliveredPower*.22)
        : liftAuthority*.72;
    }else if(race&&!onWater){
      const fast=MathUtils.smoothstep(speed,C.cruiseSpeed,C.maxSpeed);
      bankTurn*=Math.min(1.22,C.cruiseSpeed/Math.max(speed,C.liftSpeed))*(1+(race.turnGain-1)*fast);
    }
    // Rudder input becomes less effective relative to bank at racing speed.
    // In a slow M.5 turn the pilot must coordinate a little adverse yaw.
    if(!onWater&&feel)rudderAuthority*=travel;
    if(race)rudderAuthority*=onWater?race.waterGain*Math.min(1,this.groundSpeed/12+.18*this.deliveredPower):race.yawGain;
    const adverse=this.realistic&&!onWater&&C.id==='m5'&&!this.rolling
      ? .035*(controls.roll+this.bank/C.maxBank)*authority : 0;
    this.heading+=(bankTurn+adverse-controls.yaw*C.yawRate*rudderAuthority)*dt;
    const groundSpeed=this.groundSpeed,twin=hasTwinFloats(C.id);
    const step=Math.max(0,Math.min(1,(groundSpeed/C.takeoffSpeed-.28)/.67));
    this.planing=onWater&&this.waterField?step*step*(3-2*step):0;
    const waterBlend=1-Math.exp(-dt*3.5),waveResponse=1-.76*this.planing;
    const lateralSpeed=this.velocity.x*Math.cos(this.heading)-this.velocity.z*Math.sin(this.heading);
    const turnHeel=Math.max(-.075,Math.min(.075,lateralSpeed*(twin?.017:.024)));
    const humpTrim=(twin?.10:.125)*4*this.planing*(1-this.planing);
    const trim=humpTrim+.055*this.planing;
    this.waterPitch+=((onWater?Math.max(-.13,Math.min(.13,water.pitch))*waveResponse+trim:0)-this.waterPitch)*waterBlend;
    this.waterBank+=((onWater?Math.max(-.12,Math.min(.12,water.bank))*waveResponse-turnHeel:0)-this.waterBank)*waterBlend;
    this.setOrientation(); this.forward.set(0, 0, -1).applyQuaternion(this.orientation); this.up.set(0, 1, 0).applyQuaternion(this.orientation);
    if (onWater) {
      const draftDrag=this.waterField?1+.26*Math.sin(this.planing*Math.PI)-.27*this.planing:1;
      const nextSpeed=Math.max(0,groundSpeed+(this.deliveredPower*C.thrust-groundSpeed*C.waterDrag*draftDrag-groundSpeed**2*.0015)*dt);
      const heave=this.waterField?this.velocity.y:0;
      const sx=Math.cos(this.heading),sz=-Math.sin(this.heading);
      const slip=this.velocity.x*sx+this.velocity.z*sz,sideSlip=Math.max(-nextSpeed,Math.min(nextSpeed,slip*Math.exp(-dt*3.4)));
      const forwardSpeed=Math.sqrt(Math.max(0,nextSpeed**2-sideSlip**2));
      this.velocity.set(-Math.sin(this.heading)*forwardSpeed+sx*sideSlip,heave,-Math.cos(this.heading)*forwardSpeed+sz*sideSlip);
      if(this.waterField){
        const keels=keelHeights(water,this.bank+this.waterBank,C.floatHalfSpan,twin);
        const keel=this.position.y-C.hullOffset;
        this.floatLoadLeft=Math.max(0,Math.min(1,(keels.left-keel+.16)/.27));
        this.floatLoadRight=Math.max(0,Math.min(1,(keels.right-keel+.16)/.27));
        const support=this.hullSupport(water,twin).support;
        const draft=Math.max(.09,C.hullOffset-this.restingHeight);
        const target=support-draft*(1-.64*this.planing),error=target-this.position.y;
        // Buoyancy may lag a rising crest, but cannot suspend the keel above a receding one.
        this.position.y=Math.min(this.position.y,support-.025);
        const verticalAcceleration=(C.id==='m5'?15:22)*error-(C.id==='m5'?7:8)*(this.velocity.y-water.velocity);
        this.velocity.y=Math.max(-4,Math.min(4,this.velocity.y+verticalAcceleration*dt));
        this.waterImpact=Math.max(this.waterImpact,Math.min(1,Math.abs(verticalAcceleration)*nextSpeed/320));
        const chop=Math.abs(water.dx*this.velocity.x+water.dz*this.velocity.z-water.velocity);
        const differential=twin?(this.floatLoadLeft-this.floatLoadRight):0;
        this.heading+=differential*Math.min(1,nextSpeed/12)*.12*dt;
        const extraDrag=Math.min(.025,(chop*.002+Math.abs(differential)*.06)*dt);
        this.velocity.x*=1-extraDrag;this.velocity.z*=1-extraDrag;
      }
      this.position.addScaledVector(this.velocity,dt);if(!this.waterField)this.position.y=this.restingHeight+(C.hullOffset-this.restingHeight)*this.planing;
      if (this.state === 'LANDING' && nextSpeed < 7) { this.state = 'ON_WATER'; this.landingCount++; }
      else if (this.state !== 'LANDING') this.state = nextSpeed > 1.5 ? 'TAKEOFF_RUN' : 'ON_WATER';
      const intoAir=(this.velocity.x-this.windX)*-Math.sin(this.heading)+(this.velocity.z-this.windZ)*-Math.cos(this.heading);
      if (intoAir >= C.takeoffSpeed && nextSpeed>=C.takeoffSpeed*.68 && input.pitch > 0.1 && this.throttle > 0.5) {
        if(!this.waterField)this.position.y=C.hullOffset+.035;
        this.state = 'AIRBORNE'; this.velocity.y = 2.2+water.velocity; this.pitch = Math.max(.10,this.pitch+this.waterPitch); this.waterPitch=0; this.setOrientation();
        this.lastTouchdown=undefined;
      }
      return;
    }
    const liftFraction = Math.min(1, (speed / C.liftSpeed) ** 2);
    const recovery=(race?.stallAid??0)*(1-liftFraction);
    const climbScale=this.pitch>0?(race?.climbGain??1)*(1-recovery):1;
    const oldVertical=this.velocity.y;
    // Keep the accessible pitch response, but pay for altitude with kinetic energy.
    const verticalAcceleration=this.deliveredPower*C.thrust*this.forward.y+C.gravity*(this.up.y*liftFraction*(1-.16*this.buffet)-1)+this.pitch*speed*.65*climbScale-this.velocity.y*.62+recovery*C.gravity;
    const vertical=Math.max(-30,Math.min(30,oldVertical+verticalAcceleration*dt));
    const airX=this.velocity.x-this.windX,airZ=this.velocity.z-this.windZ;
    const alignment=speed>1?(this.forward.x*airX+this.forward.y*this.velocity.y+this.forward.z*airZ)/speed:1;
    const energy=airborneSpeed(C,speed,(oldVertical+vertical)*.5,this.bank,this.deliveredPower,alignment,this.groundEffect);
    const slip=airX*Math.cos(this.heading)-airZ*Math.sin(this.heading);
    const slipDrag=this.realistic?.012*slip*slip:0;
    const nextSpeed=Math.max(Math.abs(vertical),Math.min(C.maxSpeed,speed+(energy.acceleration-slipDrag)*dt));
    const nextVertical=Math.max(-nextSpeed*.85,Math.min(nextSpeed*.85,vertical));
    const horizontalSpeed=Math.sqrt(Math.max(0,nextSpeed*nextSpeed-nextVertical*nextVertical));
    const steering=1-Math.exp(-(race?.trackResponse??1.4)*authority*dt);
    this.acceleration.set(airX,0,airZ);if(this.acceleration.lengthSq()<.0001)this.acceleration.set(-Math.sin(this.heading),0,-Math.cos(this.heading));this.acceleration.normalize();
    this.acceleration.lerp(this.forward.set(-Math.sin(this.heading),0,-Math.cos(this.heading)),steering).normalize();
    this.velocity.set(this.acceleration.x*horizontalSpeed+this.windX,nextVertical,this.acceleration.z*horizontalSpeed+this.windZ);
    this.position.addScaledVector(this.velocity,dt);
    if(this.position.y-C.hullOffset>Math.max(water.center.height,water.left.height,water.right.height)+C.floatHalfSpan+.12)return;
    const surface=this.sampleWater(),keels=keelHeights(surface,this.bank,C.floatHalfSpan,twin);
    const hit=this.waterField?this.hullSupport(surface,twin):undefined;
    const contactHeight=hit?hit.support-C.hullOffset:Math.max(keels.left,keels.right,keels.center);
    // A flying boat can touch on a wing float before its central keel.
    const outrigger=!twin?Math.max(keels.left,keels.right):-Infinity;
    const firstHeight=Math.max(outrigger,contactHeight);
    if(this.position.y-C.hullOffset<=firstHeight){
      const side=hit&&contactHeight>=outrigger?hit.side:keels.first,sample=side===-1?surface.left:side===1?surface.right:surface.center;
      const verticalSpeed=this.velocity.y-(sample.velocity??0);
      if(verticalSpeed>0&&this.velocity.y>0)return;
      this.position.y=C.hullOffset+firstHeight;
      if(touchdownProblems(C,Math.max(nextSpeed,this.groundSpeed),verticalSpeed,this.bank,this.pitch).length>0){
        this.hardLanding=true;
        this.crash('着水过猛，请降低下降率并保持机翼水平');
      }else{
        const impact=Math.min(1,Math.max(0,-verticalSpeed)/C.safeLandingSink+.2);
        this.lastTouchdown={side,sink:Math.max(0,-verticalSpeed),impact,
          x:hit&&side===hit.side?hit.x:this.position.x+Math.cos(this.heading)*C.floatHalfSpan*side,
          z:hit&&side===hit.side?hit.z:this.position.z-Math.sin(this.heading)*C.floatHalfSpan*side};
        this.waterImpact=impact;this.state='LANDING';this.velocity.y=sample.velocity??0;
        this.floatLoadLeft=side===-1?1:0;this.floatLoadRight=side===1?1:0;
      }
    }
  }
}

const controlFeel:Partial<Record<FlightTuning['id'],{lag:number;stiffness:number;recovery:number}>>={
 m5:{lag:.124,stiffness:.12,recovery:1.38},
 mc72:{lag:.054,stiffness:.85,recovery:1.05},
 s6:{lag:.092,stiffness:.46,recovery:.86},
 gloster6:{lag:.04,stiffness:.22,recovery:1.22},
 m67:{lag:.069,stiffness:.51,recovery:1.08},
};
