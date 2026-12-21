"""Run from the game root after npm run build. Requires Playwright and Chrome.
   python3 tools/water-run.py runBefore (repeat with runAfter on next build)
   Fixed-step launch and landing clips for water-report.py.
"""
import os,sys,re
os.makedirs("../desktop-release/light61",exist_ok=True)
os.chdir("dist")
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=True,args=['--enable-gpu','--ignore-gpu-blocklist','--mute-audio'])
 p=b.new_page(viewport={'width':1050,'height':680})
 p.on('pageerror',lambda e:print(str(e)[:500],flush=True))
 p.on('console',lambda e:print(e.text[:850],flush=True) if e.type in ('error','warning') else None)
 def hook(route):
  r=route.fetch()
  body,count=re.subn(r'(renderScene\(\w+\)\{)',r'\1window.game=this;',r.text(),count=1)
  assert count==1, "Review hook needs updating"
  route.fulfill(response=r,body=body)
 p.route("**/assets/game-*.js",hook)
 import json
 p.set_default_timeout(360000)
 p.goto('http://127.0.0.1:%d/index.html?aircraft=redwing&launch=1&berth=hotel&weather=sunny&time=noon'%server.server_port,wait_until='domcontentloaded')
 for i in range(36):
  p.wait_for_timeout(10000)
  if p.evaluate("!!window.game?.started"): break
  print(p.evaluate("document.body.innerText.slice(0,350)"),flush=True)
 else: raise RuntimeError("Flight did not start")
 p.add_style_tag(content='body *:not(:has(canvas)):not(canvas){visibility:hidden!important}')
 import json
 p.evaluate("""()=>{const g=game,f=g.flight,base=g.moored.berth.clone();g.moored=undefined;g.clock.waitUntil(10);g.clock.setAutomatic(false);g.weather.setAutomatic(false);g.daylight.lunarAge=.5;
 f.moorAt(base.x+35,base.z,-Math.PI/2);g.world.resetWater();
 window.framesOut=[];window.trace=[];g.update=()=>{};
 g.chase.update=()=>{const cam=g.camera;cam.position.copy(f.position).add(base.clone().set(-11,3.2,9));cam.lookAt(f.position);cam.updateMatrixWorld()};
 const render=g.render.bind(g);let n=0,launch=0,land=0;
 g.render=()=>{if(window.done)return;
 if(launch&&n===launch+30){
 f.position.set(base.x+86,g.world.ocean.heightAt(base.x+86,base.z)+1.76,base.z);
 f.velocity.set(29,-1.65,0);f.pitch=0;f.bank=0;f.throttle=.1;g.world.clearWake();
 }
 const inbound=launch&&n>=launch+30;
 for(let i=0;i<2;i++)f.update(1/60,{pitch:inbound?0:f.groundSpeed>24?.24:0,roll:0,yaw:0,throttle:inbound?0:1});
 render(1,1/30);
 if(f.state==='AIRBORNE'&&!launch)launch=n;
 if(inbound&&f.state==='LANDING'&&!land)land=n;
 if(n%3===0){trace.push([n,f.state,+f.groundSpeed.toFixed(1)]);framesOut.push(g.renderer.domElement.toDataURL('image/jpeg',.84))}
 n++;if(n>450||land&&n>land+60||f.state==='CRASHED')window.done=true;
 }}""")
 p.wait_for_function('window.done')
 result=p.evaluate('()=>[trace,framesOut]')
 print(result[0][::6],flush=True)
 json.dump(result,open('../../desktop-release/light61/'+sys.argv[1]+'.json','w'))
 if '--coast' in sys.argv:
  p.evaluate("""()=>{const g=game;window.done=false;g.world.clearWake();g.flight.state='AIRBORNE';g.flight.position.set(-4203,50,1200);g.flight.previousPosition.copy(g.flight.position);g.flight.velocity.set(0,0,0);
   g.chase.update=()=>{g.camera.position.set(-4167,14,1154);g.camera.lookAt(-4203,0,1133);g.camera.updateMatrixWorld()};
   g.render=()=>{g.flight.simulationTime+=1/30;Object.getPrototypeOf(g).render.call(g,1,1/30)}
  }""")
  p.wait_for_timeout(3000)
  for i in range(4):
   p.screenshot(path='../../desktop-release/surf63/shore'+str(i)+'.jpg',quality=94)
   p.wait_for_timeout(1300)
