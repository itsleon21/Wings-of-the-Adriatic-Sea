import type {subject as landmark} from '../journey/PhotoFlights';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {flightPrint,type PrintInfo} from './FlightPrint.ts';

export interface Exposure {
 info:PrintInfo;
 develop:()=>string|undefined;
}
export class PhotoStudio{
 active=false;
 film=0;
 exposure=0;
 private controls:OrbitControls;
 private camera:T.PerspectiveCamera;
 private bar:HTMLElement;
 private saved?:{p:T.Vector3;q:T.Quaternion;up:T.Vector3;fov:number;near:number};
 private keys=new Set<string>();
 private canvas:HTMLCanvasElement;
 private capture:()=>Exposure;
 private subject:()=>ReturnType<typeof landmark>|undefined;
 private onExit:()=>void;
 private pending=false;
 private busy=false;
 private proof:HTMLInputElement;
 private framing:HTMLElement;
 private status:HTMLElement;
 private frameText='';
 private savedMessage='';
 private aim=new T.Vector3();
 private forward=new T.Vector3();
 private right=new T.Vector3();
 private move=new T.Vector3();
 constructor(app:HTMLElement,camera:T.PerspectiveCamera,canvas:HTMLCanvasElement,capture:()=>Exposure,subject:()=>ReturnType<typeof landmark>|undefined,onExit:()=>void){
  this.camera=camera;this.canvas=canvas;this.capture=capture;this.subject=subject;this.onExit=onExit;
  this.controls=new OrbitControls(camera,canvas);this.controls.enabled=false;
  this.controls.minDistance=1.5;this.controls.maxDistance=600;
  this.bar=document.createElement('section');this.bar.id='photo-toolbar';this.bar.hidden=true;
  this.bar.setAttribute('aria-label','摄影工具');
  this.bar.innerHTML=`<small>CAMERA &nbsp; / &nbsp; 35 MM</small><h2>空中暗房</h2>
   <div id="frame-note"></div><button id="photo-compose" hidden>构图建议 · C</button>
   <div class="film-types"><button aria-pressed="true">原色</button><button aria-pressed="false">暖调</button><button aria-pressed="false">银盐</button></div>
   <label>视角 <output id="focal-readout"></output><input aria-label="摄影视角" type="range" min="22" max="90" value="55"></label>
   <label>曝光 <output id="ev-readout"></output><input aria-label="曝光" type="range" min="-1.5" max="1.5" step=".1" value="0"></label>
   <div class="proof-options"><label><input type="checkbox" id="photo-focus"> 景深</label><label><input type="checkbox" id="photo-grid"> 三分线</label><label><input type="checkbox" id="photo-print"> 明信片边框</label></div>
   <button id="photo-save">保存 PNG</button><button id="photo-clean">隐藏工具栏 · Tab恢复</button><button id="photo-exit">返回飞行</button>
   <p>拖动环绕 · 滚轮缩放 · 右键平移<br>WASD 平移 · Q/E 升降 · P 退出</p><span role="status" id="photo-status"></span>`;
  app.append(this.bar);
  this.proof=this.el<HTMLInputElement>('#photo-print');
  this.framing=this.el('#frame-note');this.status=this.el('#photo-status');
  const [fov,ev]=this.bar.querySelectorAll<HTMLInputElement>('input[type=range]');
  fov.oninput=()=>{camera.fov=fov.valueAsNumber;camera.updateProjectionMatrix();this.readouts();};
  ev.oninput=()=>{this.exposure=ev.valueAsNumber;this.readouts();};
  this.el<HTMLInputElement>('#photo-grid').onchange=e=>{
   document.body.classList.toggle('thirds',(e.target as HTMLInputElement).checked);
  };
  this.bar.querySelectorAll<HTMLButtonElement>('.film-types button').forEach((b,i)=>{
   b.onclick=e=>{this.chooseFilm(i);if(e.detail)b.blur();};
  });
  this.el('#photo-compose').onclick=()=>this.compose();
  this.el('#photo-save').onclick=()=>{if(!this.busy)this.pending=true;};
  this.el('#photo-clean').onclick=()=>this.bar.hidden=true;
  this.el('#photo-exit').onclick=()=>this.exit();
  window.addEventListener('keydown',this.down);window.addEventListener('keyup',this.up);window.addEventListener('blur',this.clear);
 }
 private el<E extends HTMLElement=HTMLElement>(selector:string){return this.bar.querySelector<E>(selector)!;}
 get focusDistance(){
  return this.active&&this.el<HTMLInputElement>('#photo-focus').checked?this.controls.getDistance():0;
 }
 private chooseFilm(index:number){
  this.film=index;
  this.bar.querySelectorAll('.film-types button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
 }
 private readouts(){
  this.el('#focal-readout').textContent=Math.round(this.camera.fov)+'°';
  this.el('#ev-readout').textContent=(this.exposure>0?'+':'')+this.exposure.toFixed(1)+' EV';
 }
 enter(target:T.Vector3,assignment=false){
  if(this.active)return;
  this.active=true;
  const c=this.camera;
  this.saved={p:c.position.clone(),q:c.quaternion.clone(),up:c.up.clone(),fov:c.fov,near:c.near};
  // Start on the exact composition that prompted the shutter key, including cockpit.
  this.pivot.copy(target);
  this.aim.copy(c.position).addScaledVector(c.getWorldDirection(this.forward),Math.max(3,c.position.distanceTo(target)));
  this.controls.target.copy(this.aim);c.up.set(0,1,0);this.controls.enabled=true;this.controls.update();
  this.frameText=' ';this.bar.hidden=false;this.status.textContent=this.savedMessage='';
  this.proof.checked=assignment;this.el<HTMLInputElement>('#photo-grid').checked=false;
  const [fov,ev]=this.bar.querySelectorAll<HTMLInputElement>('input[type=range]');
  fov.value=String(c.fov);ev.value='0';this.exposure=0;this.chooseFilm(0);this.readouts();
  document.body.classList.add('photo-mode');
 }
 exit(){
  if(!this.active)return;
  this.active=false;this.pending=false;this.controls.enabled=false;this.keys.clear();
  document.body.classList.remove('photo-mode','thirds');this.bar.hidden=true;
  const s=this.saved!,c=this.camera;c.position.copy(s.p);c.quaternion.copy(s.q);c.up.copy(s.up);
  c.fov=s.fov;c.near=s.near;c.updateProjectionMatrix();c.updateMatrixWorld();
  (document.activeElement as HTMLElement)?.blur();this.onExit();
 }
 private pivot=new T.Vector3();
 // Bias the aircraft to the left third of the print. Keep the landmark in
 // the opposite third, choosing a longer lens for small or distant subjects.
 private compose(){
  const subject=this.subject();
  if(!subject)return;
  const range=subject.position.distanceTo(this.pivot);
  if(range>subject.reach||range<45)return;
  const c=this.camera,axis=subject.position.clone().sub(this.pivot).normalize();
  const right=new T.Vector3().crossVectors(axis,new T.Vector3(0,1,0));
  if(right.lengthSq()<.01)right.set(1,0,0);else right.normalize();
  const up=new T.Vector3().crossVectors(right,axis).normalize();
  const angle=T.MathUtils.clamp(2*Math.atan(subject.radius/range)*60,30,49);
  const h=13,w=h*Math.min(c.aspect,1.9);
  const distance=h/Math.tan(T.MathUtils.degToRad(angle*.5));
  c.position.copy(this.pivot).addScaledVector(axis,-distance).addScaledVector(right,w*.65).addScaledVector(up,h*.68);
  this.aim.copy(this.pivot);
  this.controls.target.copy(this.pivot).addScaledVector(right,w*.32).addScaledVector(up,h*.35);
  c.fov=angle;c.updateProjectionMatrix();this.controls.update();
  this.el<HTMLInputElement>('input[type=range]').value=String(angle);
  this.readouts();(document.activeElement as HTMLElement)?.blur();
 }
 private clear=()=>this.keys.clear();
 private down=(e:KeyboardEvent)=>{
  if(!this.active||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.code==='KeyC'&&!e.repeat)this.compose();
  if(e.code==='Tab'&&this.bar.hidden){e.preventDefault();this.bar.hidden=false;}
  if(e.code==='Enter'&&!e.repeat&&!(e.target instanceof HTMLButtonElement)&&!this.busy){e.preventDefault();this.pending=true;}
  if(['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE'].includes(e.code)){e.preventDefault();this.keys.add(e.code);}
 };
 private up=(e:KeyboardEvent)=>this.keys.delete(e.code);
 update(dt:number,height:(x:number,z:number)=>number){
  if(!this.active)return;
  const c=this.camera,axis=(a:string,b:string)=>Number(this.keys.has(a))-Number(this.keys.has(b));
  const v=this.move.copy(this.forward.set(0,0,-1).applyQuaternion(c.quaternion)).multiplyScalar(axis('KeyW','KeyS'));
  v.addScaledVector(this.right.set(1,0,0).applyQuaternion(c.quaternion),axis('KeyD','KeyA'));v.y+=axis('KeyE','KeyQ');
  v.multiplyScalar(Math.min(.05,dt)*35);
  if(this.forward.copy(c.position).add(v).distanceTo(this.aim)<600){c.position.add(v);this.controls.target.add(v);}
  this.controls.update();
  const floor=height(c.position.x,c.position.z)+2;
  if(c.position.y<floor){
   this.controls.target.y+=floor-c.position.y;
   c.position.y=floor;
   c.updateMatrixWorld();
  }
 }
 // Called immediately after presenting the frame, before WebGL clears it. This
 // avoids a duplicate render or a stale camera if the shutter follows a drag.
 presented(note:string,ready:boolean){
  if(this.frameText!==note){
   const focus=this.subject(),range=focus?.position.distanceTo(this.pivot)??0;
   this.el('#photo-compose').hidden=!focus||range>focus.reach||range<45;
   this.frameText=note;this.framing.textContent=note;this.framing.dataset.ready=String(ready);
  }
  if(!this.pending||this.busy)return;
  this.pending=false;this.busy=true;
  const exposure=this.capture(),session=this.saved;
  const source=this.proof.checked?flightPrint(this.canvas,exposure.info):this.canvas;
  source.toBlob(blob=>{
   this.busy=false;
   if(!blob){this.status.textContent='保存失败，请重试';return;}
   const url=URL.createObjectURL(blob),a=document.createElement('a');
   a.href=url;a.download='亚德里亚海之翼-'+Date.now()+'.png';a.click();
   setTimeout(()=>URL.revokeObjectURL(url),10000);
   const message=exposure.develop();
   if(this.saved===session){
    this.savedMessage=message??'照片已交给浏览器保存';
    this.status.textContent=this.savedMessage;
   }
  },'image/png');
 }
 dispose(){
  this.exit();this.controls.dispose();window.removeEventListener('keydown',this.down);
  window.removeEventListener('keyup',this.up);window.removeEventListener('blur',this.clear);this.bar.remove();
 }
}
