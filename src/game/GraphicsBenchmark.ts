import {PerspectiveCamera, Vector3} from 'three';
import {mooringSites} from '../world/Moorings';
import {createCloudLayout} from '../rendering/CloudLayout';
import {desktopGame} from '../rendering/DesktopGraphics';

export class GraphicsBenchmark {
 private start = 0;
 private last = 0;
 private samples: number[] = [];
 private panel?: HTMLElement;
 private port = mooringSites.find(site => site.id === 'harbor')!;
 readonly cloudSeed = 7343;
 private route = desktopGame ? new URLSearchParams(location.search).get('bench') : null;
 private cloud = this.route==='cloud' ? createCloudLayout(this.cloudSeed,'cloudy').find(cell=>cell.layer==='cruising') : undefined;
 get active() { return this.route === 'harbor' || this.route === 'cloud' || this.route === 'night'; }
 begin(app: HTMLElement) {
  if (!this.active) return;
  this.start = performance.now();
  this.panel = document.createElement('aside');
  this.panel.className = 'graphics-benchmark';
  this.panel.innerHTML = '<output aria-live="polite">正在预热…</output> <a href="./">返回游戏</a>';
  app.append(this.panel);
 }
 pose(camera: PerspectiveCamera, focus: Vector3) {
  if (!this.active) return;
  const elapsed = this.start ? (performance.now()-this.start)/1000 : 0;
  const progress = Math.min(1,Math.max(0,(elapsed-4)/16));
  const {berth,dx,dz} = this.port;
  if (this.cloud) {
   const {x,y,z,width}=this.cloud;
   camera.position.set(x+(progress-.5)*width*2.1,y,z);
   camera.lookAt(camera.position.x+570,y,z-35);
  } else {
   const distance = 860-progress*690;
   camera.position.set(berth.x+dx*distance, this.route==='night'?34-29*progress:88-60*progress, berth.z+dz*distance);
   camera.lookAt(berth.x,8,berth.z);
  }
  focus.copy(camera.position);
 }
 sample(now: number, width: number, height: number) {
  if (!this.panel || !this.start) return;
  const elapsed = now-this.start;
  const previous = this.last;
  this.last = now;
  if (elapsed<4000 || !previous || elapsed>=20000 && this.panel.dataset.finished) return;
  this.panel.querySelector('output')!.textContent='正在采样 · '+Math.min(16,Math.floor((elapsed-4000)/1000))+' / 16 秒';
  if (elapsed<20000) {
   this.samples.push(now-previous);
   return;
  }
  if (!this.samples.length || this.panel.dataset.finished) return;
  this.panel.dataset.finished='true';
  const sorted=[...this.samples].sort((a,b)=>a-b);
  const mean=this.samples.reduce((sum,ms)=>sum+ms,0)/this.samples.length;
  const p99=sorted[Math.ceil(sorted.length*.99)-1];
  const max=sorted[sorted.length-1];
  this.panel.querySelector('output')!.textContent=
   `${width} × ${height} · 平均 ${(1000/mean).toFixed(1)} FPS · P99 ${p99.toFixed(1)} ms · 最慢 ${max.toFixed(1)} ms · 超过 50 ms 的帧 ${sorted.filter(ms=>ms>50).length}`;
 }
}
