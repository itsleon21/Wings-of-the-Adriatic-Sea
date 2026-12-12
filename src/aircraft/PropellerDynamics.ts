export class PropellerDynamics{
 angularSpeed=0;
 update(dt:number,throttle:number,airspeed=0,airborne=false,stopped=false,id='redwing'){
 if(dt<=0||!Number.isFinite(dt))return this.angularSpeed;const power=Math.max(0,Math.min(1,throttle)),maximum=id==='mc72'?210:id==='m5'?120:155;
 const windmill=airborne?Math.min(maximum*.32,Math.max(0,airspeed)*.65):0;
 const idleBlend=Math.min(1,power/.025);
 const powered=(18+(maximum-18)*Math.pow(power,.72))*idleBlend*idleBlend*(3-2*idleBlend);
 const target=stopped?0:Math.max(windmill,powered);
 this.angularSpeed+=(target-this.angularSpeed)*(1-Math.exp(-dt*(target===0?3.7:target>this.angularSpeed?1.8:2.4)));
 if(target===0&&this.angularSpeed<.15)this.angularSpeed=0;return this.angularSpeed;
 }
 reset(){this.angularSpeed=0;}
}


/** Blend before the sampled blades reach half of their repeating angular spacing. */
export function propellerBlur(angularSpeed:number,frameInterval:number,bladeCount:number){
 const bladeSpacing=2*Math.PI/bladeCount;
 const sweep=angularSpeed*Math.max(frameInterval,1/120)/bladeSpacing;
 const blend=Math.min(1,Math.max(0,(sweep-.15)/.26));
 return blend*blend*(3-2*blend);
}

/** Keep blade motion below the sampling limit so fast RPM cannot look stopped or reversed. */
export function propellerVisualAdvance(angularSpeed:number,dt:number,frameInterval:number,bladeCount:number){
 const limit=.44*(2*Math.PI/Math.max(2,bladeCount))/Math.max(dt,frameInterval,1/120);
 return dt*angularSpeed/Math.hypot(1,angularSpeed/limit);
}
