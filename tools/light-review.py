"""Run from the game root after npm run build. Requires Playwright and Chrome.
   python3 tools/light-review.py before61  (repeat with after61 on next build)
   Tests rendering at fixed poses only. Keep the same window and quality settings.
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
 p.evaluate("""()=>{let g=game;window.base=g.moored.berth.clone();g.update=()=>{};g.daylight.lunarAge=.5;g.clock.setAutomatic(false);g.weather.setAutomatic(false)}""")
 data={}
 for key,h,w,x,y,z,cx,cy,cz in [
 ('dock',9,'sunny',0,0,0,16,4,10),('run',10,'sunny',70,0,0,12,3,-13),('low',12,'sunny',18,20,-45,17,6,-9),('orbit',15,'cloudy',180,300,120,21,19,9),('top',11,'sunny',0,1000,0,0.1,45,0),('gold',17.7,'sunny',185,36,0,21,2,3),('rain',14,'rain',45,4,0,16,4,-8),('night',22,'sunny',120,30,0,19,4,6)]:
  p.evaluate("""([h,w,x,y,z,a,b,c])=>{const g=game,f=g.flight;g.clock.waitUntil(h);g.weather.select(w,true); f.position.set(base.x+x,y||.68,base.z+z);f.previousPosition.copy(f.position);f.orientation.setFromAxisAngle(base.clone().set(0,1,0),Math.PI/2);f.previousOrientation.copy(f.orientation);f.state=y?'AIRBORNE':'WATER';f.velocity.set(y?-55:x?-23:0,0,0);g.chase.update=()=>{let cam=g.camera;cam.position.copy(f.position).add(base.clone().set(a,b,c));cam.up.set(0,1,0);cam.lookAt(f.position);cam.updateMatrixWorld()}}""",[h,w,x,y,z,cx,cy,cz])
  p.wait_for_timeout(2600)
  data[key]=p.evaluate("""async()=>{let d=[],t=await new Promise(requestAnimationFrame);for(let i=0;i<40;i++){let n=await new Promise(requestAnimationFrame);d.push(n-t);t=n}return [+(40000/d.reduce((a,b)=>a+b)).toFixed(1),+d.sort((a,b)=>a-b)[37].toFixed(1),game.renderer.domElement.width,game.renderer.domElement.height]}""")
  print(key,data[key],flush=True)
  path='../../desktop-release/light61/'+sys.argv[1]
  p.screenshot(path=path+'-'+key+'.jpg',quality=94)
  json.dump(data,open(path+'.json','w'))
