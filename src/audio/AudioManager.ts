import {islandDay} from '../world/IslandDay.ts';
import {coastalSound,shoreMix} from './CoastalSound.ts';
import {StreamingHotelRadio} from './StreamingHotelRadio.ts';
import {HotelRadio} from './HotelRadio.ts';
import type {Vector3} from 'three';
import {islands,hotelIsland,hotelScale} from '../world/WorldConfig.ts';
interface HarborHornSource{position:Vector3;ferry:boolean}
interface ActiveHarborHorn{boat:HarborHornSource;gain:GainNode;filter:BiquadFilterNode;pan:StereoPannerNode}
interface EngineSoundState{buffet?:number;rpm:number;cockpit:boolean;groundSpeed:number;planing:number}
const engineVoices={
 m5:{pulses:3,harmonics:[1,.40,.22,.08,.04],blades:2},
 redwing:{pulses:4,harmonics:[1,.27,.33,.10,.09],blades:2},
 racer:{pulses:6,harmonics:[1,.54,.17,.31,.16],blades:4},
};
export class AudioManager {
 private background?:StreamingHotelRadio;private nearHotel=false;
 private hotelRadio?:HotelRadio;private hotelArrived=false;
 private hornBuffer?:AudioBuffer;
 private activeHorn?:ActiveHarborHorn;
 private hornDelay=1.2;
 private taxiGain?:GainNode;private taxiFilter?:BiquadFilterNode;
 private bellClock=-1;private engineFilter?:BiquadFilterNode;private splashBuffer?:AudioBuffer;private surfGain?:GainNode;private forestGain?:GainNode;private birdClock=0;private birdDelay=7;private birdIndex=0;
 private context?:AudioContext;private master?:GainNode;private music?:GainNode;private engine?:OscillatorNode;private engineGain?:GainNode;private windGain?:GainNode;private rainGain?:GainNode;
 private propeller?:OscillatorNode;private propellerGain?:GainNode;private engineVoice='';
 muted=false;available=true;private volume=.42;private musicVolume=.42;
 async unlock(){
  try{
   if(!this.context){
    const ctx=this.context=new AudioContext();this.master=ctx.createGain();this.master.connect(ctx.destination);
    this.music=ctx.createGain();this.music.gain.value=this.muted?0:this.musicVolume;this.music.connect(ctx.destination);
    this.engine=ctx.createOscillator();this.engineGain=ctx.createGain();const filter=this.engineFilter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=310;
    this.engine.connect(filter);filter.connect(this.engineGain);this.engineGain.connect(this.master);this.engine.start();
    this.propeller=ctx.createOscillator();this.propeller.type='triangle';this.propellerGain=ctx.createGain();
    this.propellerGain.gain.value=0;this.propeller.connect(this.propellerGain);this.propellerGain.connect(this.master);this.propeller.start();
    const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),data=buffer.getChannelData(0);let last=0;
    for(let i=0;i<data.length;i++){last=(last+(Math.random()*2-1)*.04)/1.04;data[i]=last*3;}
    const source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;const band=ctx.createBiquadFilter();band.type='lowpass';band.frequency.value=1200;
    this.windGain=ctx.createGain();source.connect(band);band.connect(this.windGain);this.windGain.connect(this.master);source.start();
    const rainBuffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),rainData=rainBuffer.getChannelData(0);for(let i=0;i<rainData.length;i++)rainData[i]=(Math.random()*2-1)*.35;
    this.splashBuffer=rainBuffer;const rain=ctx.createBufferSource();rain.buffer=rainBuffer;rain.loop=true;const rainFilter=ctx.createBiquadFilter();rainFilter.type='lowpass';rainFilter.frequency.value=2900;this.rainGain=ctx.createGain();this.rainGain.gain.value=0;rain.connect(rainFilter);rainFilter.connect(this.rainGain);this.rainGain.connect(this.master);rain.start();
    // Broadband wash has its own noise source; foliage retains the softer wind source.
    const surfFilter=ctx.createBiquadFilter();surfFilter.type='bandpass';surfFilter.frequency.value=850;surfFilter.Q.value=.45;this.surfGain=ctx.createGain();this.surfGain.gain.value=0;const surfSource=ctx.createBufferSource();surfSource.buffer=rainBuffer;surfSource.loop=true;surfSource.connect(surfFilter);surfSource.start();surfFilter.connect(this.surfGain);this.surfGain.connect(this.master);
    const forestFilter=ctx.createBiquadFilter();forestFilter.type='highpass';forestFilter.frequency.value=1500;this.forestGain=ctx.createGain();this.forestGain.gain.value=0;source.connect(forestFilter);forestFilter.connect(this.forestGain);this.forestGain.connect(this.master);
    const taxi=ctx.createBufferSource();taxi.buffer=rainBuffer;taxi.loop=true;
    this.taxiFilter=ctx.createBiquadFilter();this.taxiFilter.type='lowpass';this.taxiFilter.frequency.value=650;
    this.taxiGain=ctx.createGain();this.taxiGain.gain.value=0;taxi.connect(this.taxiFilter);this.taxiFilter.connect(this.taxiGain);this.taxiGain.connect(this.master);taxi.start();
    this.engineGain.gain.value=0;this.windGain.gain.value=0;
    void this.loadHarborHorn(ctx);
   }
   await this.context.resume();
  }catch{this.available=false;}
 }
 backgroundMusic(position:Vector3,paused:boolean){
  const ctx=this.context;
  if(!ctx||!this.music)return;
  const distance=Math.hypot(position.x-hotelIsland.x,position.z-hotelIsland.z,position.y);
  // A small gap between entry and exit radii avoids starting and stopping at the boundary.
  this.nearHotel=distance<(this.nearHotel?650:550);
  if(!this.background&&!paused&&!this.muted&&!this.nearHotel){
   this.background=new StreamingHotelRadio(ctx,this.music,import.meta.env.BASE_URL+'audio/flight-background.mp3',undefined,1.4);
  }
  this.background?.update(true,.24,paused||this.muted||this.nearHotel);
 }
 /** Local user-supplied hotel recording, sharing the game's audio unlock and master gain. */
 hotelMusic(position:Vector3,onWater:boolean,paused:boolean){
  if(!this.context||!this.music)return;
  const distance=Math.hypot(position.x-hotelIsland.x,position.z-hotelIsland.z);
  const rangeScale=hotelScale/Math.SQRT1_2;
  if(distance>650*rangeScale||position.y>60)this.hotelArrived=false;
  if(onWater&&distance<450*rangeScale&&position.y<25)this.hotelArrived=true;
  if(!this.hotelArrived){
   this.hotelRadio?.dispose();
   this.hotelRadio=undefined;
   return;
  }
  this.hotelRadio??=new HotelRadio(this.context,this.music,import.meta.env.BASE_URL+'audio/hotel-nataligino-1920.mp3');
  this.hotelRadio.update(true,Math.max(0,Math.min(1,(650*rangeScale-distance)/(300*rangeScale)))*.30,paused);
 }
 thunder(distance=410){if(!this.context||!this.master||!this.splashBuffer||this.muted)return;const ctx=this.context,t=ctx.currentTime+.015,source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();source.buffer=this.splashBuffer;source.loop=true;filter.type='lowpass';filter.frequency.setValueAtTime(150,t);filter.frequency.exponentialRampToValueAtTime(35,t+3);gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.58/(1+distance/2400),t+.12);gain.gain.exponentialRampToValueAtTime(.001,t+3.2);source.connect(filter);filter.connect(gain);gain.connect(this.master);source.start(t);source.stop(t+3.3);source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};}
 setVolume(value:number){this.volume=Math.max(0,Math.min(1,value));}
 setMusicVolume(value:number){this.musicVolume=Math.max(0,Math.min(1,value));}
 toggle(){this.muted=!this.muted;return this.muted;}
 update(throttle:number,speed:number,onWater:boolean,paused:boolean,rain=0,wind=0,aircraft='redwing',enginePitch=1,engineStopped=false,drive?:EngineSoundState){
  if(!this.context||!this.master||!this.engine||!this.engineGain||!this.windGain)return;
  const t=this.context.currentTime;this.master.gain.setTargetAtTime(this.muted||paused?0:this.volume,t,.1);
  this.music?.gain.setTargetAtTime(this.muted?0:this.musicVolume,t,.1);
  const key=aircraft==='m5'||aircraft==='redwing'?aircraft:'racer',voice=engineVoices[key];
  if(this.engineVoice!==key){
   this.engineVoice=key;
   const harmonics=Float32Array.from([0,...voice.harmonics]);
   this.engine.setPeriodicWave(this.context.createPeriodicWave(new Float32Array(harmonics.length),harmonics));
  }
  const shaft=(drive?.rpm??(500+throttle*1200))/60;
  const power=engineStopped?0:Math.min(1,shaft/10);
  const cockpit=drive?.cockpit??false;
  this.engine.frequency.setTargetAtTime(Math.max(12,shaft*voice.pulses*enginePitch),t,.14);
  this.engineFilter?.frequency.setTargetAtTime((cockpit?195:300)+throttle*(aircraft==='m5'?180:395)+speed*1.2,t,.25);
  this.engineGain.gain.setTargetAtTime(power*(.026+throttle*.058),t,.13);
  this.propeller?.frequency.setTargetAtTime(Math.max(9,shaft*voice.blades),t,.12);
  this.propellerGain?.gain.setTargetAtTime(power*(cockpit?.28:1)*(.009+throttle*.025),t,.13);
  const surfaceSpeed=drive?.groundSpeed??speed;
  const waterWash=onWater&&!engineStopped?Math.sqrt(Math.max(0,Math.min(1,surfaceSpeed/40)))*(.085-.03*(drive?.planing??0)):0;
  this.taxiGain?.gain.setTargetAtTime(waterWash,t,.18);
  this.taxiFilter?.frequency.setTargetAtTime(420+Math.min(1800,surfaceSpeed*32),t,.2);
  this.rainGain?.gain.setTargetAtTime(rain*.17,t,.4);
  this.windGain.gain.setTargetAtTime(Math.min(.18,speed/400)+(drive?.buffet??0)*.115+wind*.025+(onWater?Math.min(.06,speed/550):0),t,.1);
 }
 private async loadHarborHorn(context:AudioContext){
  try{
   const response=await fetch(import.meta.env.BASE_URL+'audio/harbor-ship-horn.mp3');
   if(!response.ok)return;
   const buffer=await context.decodeAudioData(await response.arrayBuffer());
   if(context.state!=='closed')this.hornBuffer=buffer;
  }catch{
   // Harbor ambience can continue if the recording is unavailable.
  }
 }
 harborHorn(dt:number,listener:Vector3,heading:number,source:()=>HarborHornSource|undefined){
  const ctx=this.context,master=this.master;
  if(!ctx||ctx.state!=='running'||!master||!this.hornBuffer||this.muted||this.volume===0||dt<=0)return;
  this.hornDelay-=dt;
  let horn=this.activeHorn;
  if(!horn){
   if(this.hornDelay>0)return;
   const boat=source();
   if(!boat){this.hornDelay=1;return;}

   this.hornDelay=25+Math.random()*28;
   const recording=ctx.createBufferSource();
   const gain=ctx.createGain(),filter=ctx.createBiquadFilter(),pan=ctx.createStereoPanner();
   horn=this.activeHorn={boat,gain,filter,pan};
   recording.buffer=this.hornBuffer;
   recording.playbackRate.value=boat.ferry?.96:1.08;
   filter.type='lowpass';
   filter.Q.value=.25;
   gain.gain.value=0;
   recording.connect(filter).connect(gain).connect(pan).connect(master);
   recording.onended=()=>{
    recording.disconnect();filter.disconnect();gain.disconnect();pan.disconnect();
    if(this.activeHorn?.gain===gain)this.activeHorn=undefined;
   };
   recording.start();
  }

  const x=horn.boat.position.x-listener.x,z=horn.boat.position.z-listener.z;
  const distance=Math.hypot(x,z,horn.boat.position.y-listener.y);
  const proximity=Math.max(0,1-distance/650);
  const t=ctx.currentTime;
  horn.gain.gain.setTargetAtTime((horn.boat.ferry?.70:.54)*proximity**1.35,t,.10);
  horn.filter.frequency.setTargetAtTime(580+3000*proximity,t,.15);
  horn.pan.pan.setTargetAtTime((x*Math.cos(heading)-z*Math.sin(heading))/Math.max(1,distance)*.85,t,.10);
 }
 ambience(dt:number,position:Vector3,moored=false,night=0,rain=0,wind=0,hour=12){
  if(!this.context||!this.master||!this.surfGain||!this.forestGain||dt<=0)return;
  const routine=islandDay(hour);
  const sound=coastalSound(position,moored);let forest=0;for(const d of [...islands,hotelIsland]){const r=Math.hypot((position.x-d.x)/d.rx,(position.z-d.z)/d.rz);if(d.id!=='coral')forest=Math.max(forest,Math.max(0,1-r));}
  const heightFade=Math.exp(-Math.max(0,position.y-8)/110),t=this.context.currentTime;
  // Only sound the clock while crossing an hour, never on spawn or a time jump.
  const chime=this.bellClock>=0&&hour>=this.bellClock&&hour-this.bellClock<.012&&Math.floor(hour)!==Math.floor(this.bellClock);
  this.bellClock=hour;
  const town=islands.find(i=>i.id==='town')!,harbor=islands.find(i=>i.id==='harbor')!,nearTown=Math.hypot(position.x-town.x,position.z-town.z)<900,nearHarbor=Math.hypot(position.x-harbor.x,position.z-harbor.z)<750;
  if(hour>=6&&hour<=20.012&&chime&&heightFade>.2&&(nearTown||nearHarbor)){const ctx=this.context,base=nearTown?440:110;for(const [n,ratio] of (nearTown?[1,2.71,4.13]:[1,1.5]).entries()){const tone=ctx.createOscillator(),gain=ctx.createGain();tone.type='sine';tone.frequency.value=base*ratio;tone.connect(gain);gain.connect(this.master);gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.035*heightFade/(n+1),t+.04);gain.gain.exponentialRampToValueAtTime(.0001,t+(nearTown?3.8:1.7));tone.start(t);tone.stop(t+4);tone.onended=()=>{tone.disconnect();gain.disconnect();};}}
  this.birdClock+=dt;const mix=shoreMix(this.birdClock,night,rain,wind);sound.bird*=mix.birds*routine.gulls;this.surfGain.gain.setTargetAtTime(sound.surf*mix.surf,t,.8);this.forestGain.gain.setTargetAtTime(forest*heightFade*.08*mix.woodland,t,.8);
  if(this.birdClock<this.birdDelay||sound.bird<.15)return;
  this.birdDelay=this.birdClock+(5+(this.birdIndex++%5)*1.7)*(1-.36*routine.feeding);
  // Brief original synthetic gull phrases; nodes stop and disconnect rather than accumulating loops.
  const ctx=this.context,pan=ctx.createStereoPanner();pan.pan.value=Math.sin(this.birdIndex*2.39)*.75;pan.connect(this.master);
  const calls=2+this.birdIndex%2;for(let call=0;call<calls;call++){const o=ctx.createOscillator(),g=ctx.createGain(),filter=ctx.createBiquadFilter(),start=t+call*.30;filter.type='bandpass';filter.frequency.value=1800;filter.Q.value=.8;o.type='triangle';o.connect(filter);filter.connect(g);g.connect(pan);const pitch=740+this.birdIndex%4*110;o.frequency.setValueAtTime(pitch,start);o.frequency.exponentialRampToValueAtTime(pitch*1.65,start+.065);o.frequency.exponentialRampToValueAtTime(pitch*.85,start+.24);g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(.085*sound.bird,start+.035);g.gain.exponentialRampToValueAtTime(.0001,start+.27);o.start(start);o.stop(start+.29);o.onended=()=>{o.disconnect();filter.disconnect();g.disconnect();if(call===calls-1)pan.disconnect();};}

 }
 touchdown(impact:number,speed:number,aircraft='redwing'){
  if(!this.context||!this.master||!this.splashBuffer)return;
  const ctx=this.context,t=ctx.currentTime,source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();source.buffer=this.splashBuffer;filter.type='lowpass';filter.frequency.value=900+Math.min(1800,speed*18);source.connect(filter);filter.connect(gain);gain.connect(this.master);const duration=.42+Math.max(0,Math.min(1,impact))*.43;filter.frequency.exponentialRampToValueAtTime(aircraft==='m5'?260:380,t+duration);const strength=Math.min(.28,.04+Math.max(0,impact)*.14+speed*.001);gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(strength,t+.035);gain.gain.exponentialRampToValueAtTime(.0001,t+duration);source.start(t);source.stop(t+duration+.05);source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
 }
 /** Two short curtain strokes remain audible while the flight mix is held. */
 shutter(){
  const ctx=this.context,buffer=this.splashBuffer;
  if(!ctx||this.muted||this.volume<=0||!buffer||ctx.state!=='running')return;
  for(const [delay,pitch,level] of [[0,1600,.20],[.087,870,.13]]){
   const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
   const t=ctx.currentTime+delay;
   source.buffer=buffer;filter.type='bandpass';filter.frequency.value=pitch;filter.Q.value=1.3;
   source.connect(filter);filter.connect(gain);gain.connect(ctx.destination);
   gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(this.volume*level,t+.0015);
   gain.gain.exponentialRampToValueAtTime(.0001,t+.049);
   source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
   source.start(t);source.stop(t+.05);
  }
 }
 cue(kind:'checkpoint'|'complete'|'crash'|'splash'){
  if(!this.context||!this.master)return;try{
   const ctx=this.context,t=ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain();o.connect(g);g.connect(this.master);
   o.type=kind==='splash'?'triangle':'sine';o.frequency.setValueAtTime(kind==='complete'?520:kind==='checkpoint'?700:kind==='crash'?95:160,t);o.frequency.exponentialRampToValueAtTime(kind==='complete'?1040:kind==='checkpoint'?1000:45,t+.25);
   g.gain.setValueAtTime(.09,t);g.gain.exponentialRampToValueAtTime(.0001,t+.42);o.start(t);o.stop(t+.45);o.onended=()=>{o.disconnect();g.disconnect();};
  }catch{this.available=false;}
 }
 dispose(){this.background?.dispose();this.hotelRadio?.dispose();void this.context?.close();}
}
