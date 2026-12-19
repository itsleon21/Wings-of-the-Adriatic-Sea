import {ControlPreferences} from './ControlPreferences.ts';
import type { FlightInput } from './FlightController';
export class Input {
  readonly preferences=new ControlPreferences();
  private deadzone=.09;
  private mode='auto';
  private dockPressed=false;
  private keys = new Set<string>();
  private controlled = new Set(['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','Space','ShiftLeft','ShiftRight','ControlLeft','ControlRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
  private action:(key:string)=>void;private loseFocus:()=>void;
  constructor(action: (key: string) => void, loseFocus: () => void) {
    const zone=document.querySelector?.<HTMLInputElement>('#stick-deadzone');
    const mode=document.querySelector?.<HTMLSelectElement>('#stick-mode');
    zone?.addEventListener('input',()=>{
      this.deadzone=zone.valueAsNumber/100;
      document.getElementById('stick-value')!.textContent=zone.value+'%';
    });
    mode?.addEventListener('change',()=>{this.mode=mode.value;mode.blur();});
    this.action=action;this.loseFocus=loseFocus;
    window.addEventListener('keydown', this.down); window.addEventListener('keyup', this.up); window.addEventListener('blur', this.blur); document.addEventListener('visibilitychange', this.visibility);
  }
  private down = (event: KeyboardEvent) => {
    if (event.metaKey || event.altKey || (event.target instanceof HTMLElement && ['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName)&&!['Escape','KeyP','KeyJ'].includes(event.code))) return;
    if(event.target instanceof HTMLElement&&['BUTTON','A'].includes(event.target.tagName)&&['Space','Enter'].includes(event.code))return;
    if (this.controlled.has(event.code) || ['Enter','KeyJ','KeyP','KeyR','Escape','KeyH','KeyM','KeyC','KeyL','KeyV','KeyF','KeyI','KeyX','KeyZ'].includes(event.code)) event.preventDefault();
    this.keys.add(event.code); if (!event.repeat) this.action(event.code);
  };
  private up = (event: KeyboardEvent) => { this.keys.delete(event.code); };
  private blur = () => { this.clear(); this.loseFocus(); };
  private visibility = () => { if (document.hidden) this.blur(); };
  get panelHeld(){return this.keys.has('KeyB');}
  clear() { this.keys.clear(); }
  read(throttle=0): FlightInput {
    const has = (...codes: string[]) => codes.some(code => this.keys.has(code)) ? 1 : 0;
    const input:FlightInput={ pitch: this.preferences.pitch(has('KeyW','ArrowUp'),has('KeyS','ArrowDown')), roll: has('KeyD','ArrowRight') - has('KeyA','ArrowLeft'), yaw: has('KeyE') - has('KeyQ'), throttle: has('ShiftLeft','ShiftRight') - has('ControlLeft','ControlRight'), aerobatic:Boolean(has('Space')) };
    if(this.mode==='off'||!navigator.getGamepads)return input;
    let pad:Gamepad|undefined|null;
    try{pad=navigator.getGamepads().find(device=>device?.connected);}
    catch{return input;}
    if(!pad){this.dockPressed=false;return input;}
    const standard=this.mode==='pad'||(this.mode==='auto'&&pad.mapping==='standard');
    const axis=(i:number)=>{
      const raw=pad.axes[i]??0;
      const amount=Math.max(0,Math.abs(raw)-this.deadzone)/(1-this.deadzone);
      return Math.sign(raw)*amount*(.62+.38*amount*amount);
    };
    input.roll ||= axis(0);
    input.pitch ||= this.preferences.pitch(axis(1),0);
    input.yaw ||= axis(standard||this.mode==='swap'?2:3);
    const lever=pad.axes[this.mode==='swap'?3:2];
    if(standard){
      input.throttle ||= (pad.buttons[7]?.value??0)-(pad.buttons[6]?.value??0);
      input.aerobatic ||= !!pad.buttons[5]?.pressed;
    }else if(lever!==undefined){
      const error=(1-lever)*.5-throttle;
      input.throttle ||= Math.abs(error)<.005?0:Math.max(-1,Math.min(1,error*18));
    }
    const dock=!!pad.buttons[0]?.pressed;
    if(dock&&!this.dockPressed)this.action('KeyF');
    this.dockPressed=dock;
    return input;
  }
  dispose() { window.removeEventListener('keydown',this.down); window.removeEventListener('keyup',this.up); window.removeEventListener('blur',this.blur); document.removeEventListener('visibilitychange',this.visibility); }
}
