import { PerspectiveCamera, Vector3, Quaternion, Euler, MathUtils } from 'three';
import {getAircraft} from '../aircraft/AircraftCatalog.ts';
import type { FlightController } from '../aircraft/FlightController.ts';
export const cameraViews=[{id:'chase',name:'追尾'},{id:'wide',name:'远距追尾'},{id:'side',name:'侧方'},{id:'overhead',name:'俯瞰'},{id:'cockpit',name:'驾驶舱'}] as const;
export class ChaseCamera {
  panelHeld=false;
  private glance=0;
  private index=0;private targetPosition=new Vector3();private look=new Vector3();private forward=new Vector3();private right=new Vector3();private desired=new Vector3();
  private visualSpeed=0;private previousSpeed=0;private acceleration=0;private running=0;private bankLead=0;private wasFlying=false;
  private lastAnchor=new Vector3();private anchored=false;
  private lookYaw=0;private lookPitch=0;private desiredYaw=0;private desiredPitch=0;private movement=false;
  get view(){return cameraViews[this.index];}
  lookAround(dx:number,dy:number){this.desiredYaw=this.view.id==='cockpit'?MathUtils.clamp(this.desiredYaw-dx*.004,-1.8,1.8):this.desiredYaw-dx*.004;this.desiredPitch=MathUtils.clamp(this.desiredPitch-dy*.004,-1.35,.8);}
  recenter(){this.desiredYaw=this.desiredPitch=0;}
  setMovement(enabled:boolean){this.movement=enabled;}

  readonly camera:PerspectiveCamera;
  constructor(camera:PerspectiveCamera){this.camera=camera;}
  cycle(flight:FlightController){this.recenter();this.lookYaw=this.lookPitch=0;this.index=(this.index+1)%cameraViews.length;this.update(flight,0,true);return this.view;}
  keepAbove(minimum:number){if(this.camera.position.y<minimum){this.camera.position.y=minimum;this.camera.lookAt(this.look);this.camera.updateMatrixWorld();}}
  reset(flight:FlightController){this.recenter();this.lookYaw=this.lookPitch=0;this.index=0;this.update(flight,1,true);}
  update(flight:FlightController,dt:number,immediate=false,pose?:{position:Vector3;quaternion:Quaternion},raceActive=false) {
    const flying=flight.state==='AIRBORNE',speed=flying?flight.airspeed:flight.groundSpeed,base=flight.tuning.cameraDistance,mode=this.view.id;
    const anchor=pose?.position??flight.position;
    const blend=immediate?1:1-Math.exp(-dt*3);
    this.visualSpeed=MathUtils.lerp(this.visualSpeed,speed,blend);
    // Differentiate the filtered speed, not a staircase of fixed physics samples.
    const acceleration=dt>0&&!immediate&&this.wasFlying===flying?(this.visualSpeed-this.previousSpeed)/dt:0;
    this.previousSpeed=this.visualSpeed;this.wasFlying=flying;
    // On the step, bring the eye closer to the spray. Ease back slowly after liftoff.
    const skim=!flying?MathUtils.smoothstep(speed,3,flight.tuning.takeoffSpeed*.86):0;
    this.running=MathUtils.lerp(this.running,skim,immediate?1:1-Math.exp(-dt*(flying?1.6:3)));
    const lead=flying&&!flight.rolling&&!flight.maneuver?Math.sin(flight.bank):0;
    this.bankLead=MathUtils.lerp(this.bankLead,lead,immediate?1:1-Math.exp(-dt*5));
    this.acceleration=MathUtils.lerp(this.acceleration,MathUtils.clamp(acceleration,-10,10),blend);
    const rush=MathUtils.smoothstep(this.visualSpeed,flight.tuning.liftSpeed*.65,flight.tuning.maxSpeed);

    // Carry the rig with aircraft translation before smoothing its relative orbit.
    // Independent world-space lag previously left the camera aiming behind fast aerobatics.
    if(this.anchored&&!immediate){this.desired.copy(anchor).sub(this.lastAnchor);this.camera.position.add(this.desired);this.look.add(this.desired);}
    this.lastAnchor.copy(anchor);this.anchored=true;
    this.forward.set(-Math.sin(flight.heading),0,-Math.cos(flight.heading));this.right.set(Math.cos(flight.heading),0,-Math.sin(flight.heading));
    this.desired.copy(anchor);this.targetPosition.copy(anchor);
    if(mode==='cockpit'){
      const attitude=pose?.quaternion??flight.orientation,position=pose?.position??flight.position;
      const blend=immediate?1:1-Math.exp(-12*dt);this.lookYaw=MathUtils.lerp(this.lookYaw,this.desiredYaw,blend);this.lookPitch=MathUtils.lerp(this.lookPitch,this.desiredPitch,blend);
      // Deterministic and sub-centimetre: disabled by the comfort setting, never modifies flight physics.
      const vibration=this.movement?Math.sin(flight.simulationTime*31)*.003*flight.throttle+Math.sin(flight.simulationTime*25)*flight.waterImpact*.012:0;
      const id=flight.tuning.id;
      const target=id==='m5'?.84:id==='mc72'?.69:id==='gloster6'?1.30:id==='s6'?1.02:.735;
      this.glance=MathUtils.lerp(this.glance,this.panelHeld?1:0,immediate?1:1-Math.exp(-dt*13));
      const glancePitch=MathUtils.lerp(this.lookPitch-.135,-target,this.glance);
      const head=new Quaternion().setFromEuler(new Euler(glancePitch+vibration,this.lookYaw*(1-this.glance),0,'YXZ')).premultiply(attitude);
      // Eye stays above the seat cushion, behind the windshield; never move it to the bow.
      const eye=new Vector3().fromArray(getAircraft(flight.tuning.id).cockpitEye).applyQuaternion(attitude).add(position);
      this.camera.position.copy(eye);this.forward.set(0,0,-1).applyQuaternion(head);this.camera.up.set(0,1,0).applyQuaternion(head);this.camera.lookAt(eye.clone().addScaledVector(this.forward,100));this.camera.near=.08;
      const inspection=id==='m5'?21:id==='redwing'?27:id==='mc72'?40:48;
      this.camera.fov=MathUtils.lerp(75,inspection,this.glance);this.camera.updateProjectionMatrix();return;
    }
    this.glance=0;this.camera.near=.4;
    // Match the short 12 m parasol to a closer lens. No dry/wet state
    // switch: the same curve carries the camera through rotation and flare.
    const portrait=mode==='chase'&&flight.tuning.id==='redwing';
    const open=portrait?MathUtils.smoothstep(this.visualSpeed,17,75):0;
    if(mode==='side'){
      this.desired.addScaledVector(this.right,base*1.5+this.visualSpeed*.07).addScaledVector(this.forward,-base*.22);this.desired.y+=base*.32;
      this.targetPosition.addScaledVector(this.forward,5);this.targetPosition.y+=1.3;
    }else if(mode==='overhead'){
      this.desired.addScaledVector(this.forward,-base*.7);this.desired.y+=base*3+this.visualSpeed*.14;this.targetPosition.addScaledVector(this.forward,base*.4);
    }else{
      const wide=mode==='wide'?1.85:1;
      this.desired.addScaledVector(this.forward,-(portrait?17.45+open*3.5+this.acceleration*.068:base+this.visualSpeed*.045+this.acceleration*.18)*wide);
      this.desired.y+=portrait?6.95-.64*this.running+open*.78:(flight.tuning.cameraHeight*(1-.19*this.running)+this.visualSpeed*.012-this.acceleration*.045)*wide;
      // Look gently into a bank while keeping the horizon level and the aircraft in frame.
      if(flight.state==='AIRBORNE'&&!flight.maneuver&&!flight.rolling){
        const speedBlend=MathUtils.smoothstep(speed,flight.tuning.takeoffSpeed,flight.tuning.cruiseSpeed);
        this.targetPosition.addScaledVector(this.right,-this.bankLead*base*(raceActive?.41:.32)*speedBlend);
      }
      this.targetPosition.addScaledVector(this.forward,mode==='wide'?13:portrait?8.6+open*3.8:18);
      this.targetPosition.y+=(portrait?.84:1.4)+MathUtils.clamp(flight.velocity.y*.085,-2.5,2.5);
    }
    const orbitBlend=immediate?1:1-Math.exp(-12*dt);
    this.lookYaw=MathUtils.lerp(this.lookYaw,this.desiredYaw,orbitBlend);
    this.lookPitch=MathUtils.lerp(this.lookPitch,this.desiredPitch,orbitBlend);
    if(Math.abs(this.lookYaw)+Math.abs(this.lookPitch)>.0001){
      this.desired.sub(anchor);
      const radius=this.desired.length(),yaw=Math.atan2(this.desired.x,this.desired.z)+this.lookYaw;
      const elevation=MathUtils.clamp(Math.asin(this.desired.y/radius)+this.lookPitch,-1.4,1.55);
      this.desired.set(Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),Math.cos(yaw)*Math.cos(elevation)).multiplyScalar(radius).add(anchor);
      this.targetPosition.lerp(anchor,Math.min(1,(Math.abs(this.lookYaw)+Math.abs(this.lookPitch))*2));
    }
    this.desired.y=Math.max(3,this.desired.y);this.camera.position.lerp(this.desired,immediate?1:1-Math.exp(-4*dt));
    // Lock attention onto the rendered aircraft during aerobatics; retain a level horizon.
    if(flight.maneuver||flight.rolling){this.targetPosition.copy(anchor);this.targetPosition.y+=1;this.look.copy(this.targetPosition);}
    else this.look.lerp(this.targetPosition,immediate?1:1-Math.exp(-5*dt));this.camera.up.set(0,1,0);this.camera.lookAt(this.look);
    const targetFov=mode==='overhead'?50:mode==='side'?48:portrait?50+open*10+Math.max(0,this.acceleration)*.11:54+rush*17+Math.max(0,this.acceleration)*.3;
    this.camera.fov=MathUtils.lerp(this.camera.fov,targetFov,immediate?1:1-Math.exp(-dt*3));this.camera.updateProjectionMatrix();
  }
}
