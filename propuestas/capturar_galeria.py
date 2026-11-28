import socket, json, urllib.request, time, base64, os, struct
from pathlib import Path
BASE=Path(__file__).resolve().parent
class WS:
 def __init__(self,url):
  from urllib.parse import urlparse
  u=urlparse(url); self.s=socket.create_connection((u.hostname,u.port)); self.s.settimeout(20); key=base64.b64encode(os.urandom(16)).decode(); self.s.sendall(f'GET {u.path} HTTP/1.1\r\nHost: {u.hostname}:{u.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n'.encode()); b=b''
  while not b.endswith(b'\r\n\r\n'):b+=self.s.recv(1)
  self.i=0
 def read(self,n):
  b=b''
  while len(b)<n:
   part=self.s.recv(n-len(b))
   if not part:raise ConnectionError('Navegador cerrado')
   b+=part
  return b
 def call(self,method,params={}):
  self.i+=1; data=json.dumps(dict(id=self.i,method=method,params=params)).encode(); n=len(data); mask=os.urandom(4); h=bytes([129,128|(n if n<126 else 126 if n<65536 else 127)])+(struct.pack('!H',n) if 126<=n<65536 else struct.pack('!Q',n) if n>=65536 else b''); self.s.sendall(h+mask+bytes(x^mask[i%4] for i,x in enumerate(data)))
  while True:
   a,b=self.read(2); n=b&127
   if n==126:n=struct.unpack('!H',self.read(2))[0]
   if n==127:n=struct.unpack('!Q',self.read(8))[0]
   msg=json.loads(self.read(n))
   if msg.get('id')==self.i:
    if 'error' in msg:raise RuntimeError(msg)
    return msg.get('result',{})
import subprocess
try:
 tabs=json.load(urllib.request.urlopen("http://127.0.0.1:9437/json"));WS(next(x["webSocketDebuggerUrl"] for x in tabs if x["type"]=="page")).call("Browser.close")
except Exception:pass
time.sleep(.5)
proc=subprocess.Popen([r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe','--headless=new','--no-sandbox','--disable-gpu','--in-process-gpu','--hide-scrollbars','--no-first-run','--disable-extensions','--disable-background-networking','--remote-debugging-port=9437','--user-data-dir='+str(BASE/'_temporales'/('edge_'+str(int(time.time())))),'about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=0x08000000)
try:
 for attempt in range(100):
  try:
   tabs=json.load(urllib.request.urlopen('http://127.0.0.1:9437/json'));break
  except Exception:time.sleep(.2)
 ws=WS(next(x['webSocketDebuggerUrl'] for x in tabs if x['type']=='page'))
 def ev(s):return ws.call('Runtime.evaluate',{'expression':s,'returnByValue':True,'awaitPromise':True}).get('result',{}).get('value')
 ws.call('Page.enable');out=BASE/'capturas_galeria';out.mkdir(exist_ok=True);report=[]
 for name,w,h in [('escritorio',1440,900),('movil',390,844)]:
  ws.call('Emulation.setDeviceMetricsOverride',{'width':w,'height':h,'deviceScaleFactor':1,'mobile':False})
  ws.call('Page.navigate',{'url':(BASE/'index.html').as_uri()});time.sleep(.5)
  images=ev("""Promise.all([...document.images].map(async i=>{i.loading="eager";await i.decode();return {src:i.getAttribute('src'),width:i.naturalWidth}}))""")
  assert images and len(images)==20 and all(i['width']>0 for i in images),images
  ev('scrollTo(0,0)');time.sleep(.2)
  (out/('galeria_'+name+'.png')).write_bytes(base64.b64decode(ws.call('Page.captureScreenshot',{'format':'png','captureBeyondViewport':False})['data']))
  dimensions=ev('({viewport:innerWidth,width:document.documentElement.scrollWidth})');assert dimensions['viewport']==dimensions['width']
  ws.call('Input.dispatchKeyEvent',{'type':'keyDown','key':'Tab','code':'Tab','windowsVirtualKeyCode':9});ws.call('Input.dispatchKeyEvent',{'type':'keyUp','key':'Tab','code':'Tab','windowsVirtualKeyCode':9})
  focus=ev('({text:document.activeElement.textContent,outline:getComputedStyle(document.activeElement).outlineStyle})')
  sticky=ev("(()=>{let t=document.querySelector('.table-wrap');t.scrollLeft=300;let a=t.getBoundingClientRect().left,b=t.querySelector('tbody th').getBoundingClientRect().left;return {scroll:t.scrollLeft,fixed:Math.abs(a-b)<2}})()")
  report.append(dict(size=[w,h],images=images,dimensions=dimensions,focus=focus,table=sticky))
 (out/'verificacion.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(report))
 try:ws.call('Browser.close')
 except ConnectionError:pass
finally:
 try:proc.wait(timeout=3)
 except subprocess.TimeoutExpired:
  subprocess.run(['taskkill','/PID',str(proc.pid),'/T','/F'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
