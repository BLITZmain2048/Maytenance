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
proc=subprocess.Popen([r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--no-first-run','--disable-extensions','--disable-background-networking','--remote-debugging-port=9328','--user-data-dir='+str(BASE/'_temporales'/('audit_'+str(int(time.time())))),'about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=0x08000000)
for attempt in range(50):
 try:
  urllib.request.urlopen('http://127.0.0.1:9328/json').close();break
 except Exception:time.sleep(.2)
tabs=json.load(urllib.request.urlopen('http://127.0.0.1:9328/json')); ws=WS(next(x['webSocketDebuggerUrl'] for x in tabs if x['type']=='page'))
def ev(s):return ws.call('Runtime.evaluate',{'expression':s,'returnByValue':True}).get('result',{}).get('value')
ws.call('Page.enable'); report=[]
for name,w,h in [('escritorio',1440,900),('movil',390,844),('tablet',834,1112)]:
 ws.call('Emulation.setDeviceMetricsOverride',{'width':w,'height':h,'deviceScaleFactor':1,'mobile':False})
 screens=[('plantilla','plantilla')] if name=='tablet' else [(x,x) for x in ['acceso','plantilla','constructor','movil','revision']]+[('plantilla_latex','plantilla?modo=latex'),('movil_paso3','movil?orden=125'),('movil_fotos','movil?orden=125')]
 for filename,route in screens:
  ws.call('Page.navigate',{'url':BASE.joinpath('index.html').as_uri()+'#'+route});time.sleep(.3)
  if route=='plantilla':ev("mode='pdf';render()")
  if filename=='movil_fotos':ev('step=6;render()')
  elif filename=='movil_paso3':ev('step=3;render()')
  result=ev("JSON.stringify({viewport:innerWidth,width:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('main *,header *,.demo *')].filter(e=>e.getClientRects().length && e.getBoundingClientRect().right>innerWidth+1 && getComputedStyle(e).display!=='none').map(e=>e.tagName+'.'+e.className).slice(0,15),resources:performance.getEntriesByType('resource').map(r=>r.name)})")
  report.append([filename+'_'+name,json.loads(result)])
  png=ws.call('Page.captureScreenshot',{'format':'png','captureBeyondViewport':False})['data'];BASE.joinpath('capturas',filename+'_'+name+'.png').write_bytes(base64.b64decode(png))
  if name=='movil':
   metrics=ws.call('Page.getLayoutMetrics'); height=metrics['cssContentSize']['height'];png=ws.call('Page.captureScreenshot',{'format':'png','captureBeyondViewport':True,'clip':{'x':0,'y':0,'width':w,'height':height,'scale':1}})['data'];BASE.joinpath('capturas',filename+'_movil_completa.png').write_bytes(base64.b64decode(png))
ws.call('Emulation.setDeviceMetricsOverride',{'width':390,'height':844,'deviceScaleFactor':1,'mobile':False});ws.call('Page.navigate',{'url':BASE.joinpath('index.html').as_uri()+'#acceso'});time.sleep(.3);ev("document.activeElement.blur()");ws.call('Input.dispatchKeyEvent',{'type':'keyDown','key':'Tab','code':'Tab','windowsVirtualKeyCode':9});ws.call('Input.dispatchKeyEvent',{'type':'keyUp','key':'Tab','code':'Tab','windowsVirtualKeyCode':9});report.append(['focus',ev("({tag:document.activeElement.tagName,text:document.activeElement.textContent,outline:getComputedStyle(document.activeElement).outlineStyle,width:getComputedStyle(document.activeElement).outlineWidth})")]);BASE.joinpath('capturas','foco_teclado_movil.png').write_bytes(base64.b64decode(ws.call('Page.captureScreenshot',{'format':'png'})['data']));BASE.joinpath('verificacion.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(report,ensure_ascii=False))
try:ws.call('Browser.close')
except ConnectionError:pass
