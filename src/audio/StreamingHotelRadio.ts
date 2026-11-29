/** Long user-supplied recording: browser range loading avoids a full decoded AudioBuffer. */
export class StreamingHotelRadio{
 readonly gain:GainNode;private media:HTMLAudioElement;private source:MediaElementAudioSourceNode;private context:AudioContext;private pending=false;private shouldPlay=false;private disposed=false;private retryAt=0;private pauseAt=0;private readonly fadeOutSeconds:number;
 constructor(context:AudioContext,output:AudioNode,url:string,media?:HTMLAudioElement,fadeOutSeconds=0){this.fadeOutSeconds=fadeOutSeconds;this.context=context;this.media=media??new Audio(url);this.media.preload='metadata';this.media.loop=true;this.source=context.createMediaElementSource(this.media);this.gain=context.createGain();this.gain.gain.value=0;this.source.connect(this.gain);this.gain.connect(output);}
 update(active:boolean,level:number,paused:boolean){
  if(this.disposed)return;
  const time=this.context.currentTime,play=active&&!paused;
  if(this.shouldPlay&&!play)this.pauseAt=time+this.fadeOutSeconds;
  this.shouldPlay=play;
  this.gain.gain.setTargetAtTime(play?level:0,time,this.fadeOutSeconds>0?.28:.5);
  if(!play){
   if(time<this.pauseAt)return;
   this.media.pause();
   if(!active&&Number.isFinite(this.media.duration))this.media.currentTime=0;
   return;
  }
  if(this.context.state==='running'&&this.media.paused&&!this.pending&&time>=this.retryAt){
   this.pending=true;
   void this.media.play().catch(()=>{this.retryAt=this.context.currentTime+2;}).finally(()=>{
    this.pending=false;
    if(this.disposed||!this.shouldPlay&&this.context.currentTime>=this.pauseAt)this.media.pause();
   });
  }
 }
 dispose(){this.disposed=true;this.media.pause();this.media.removeAttribute('src');this.media.load();this.source.disconnect();this.gain.disconnect();}
}
