import base64, json, os, shutil
import pathlib; H=pathlib.Path(__file__).parent; A=str(H/'assets')+'/'; D=str(H.parent)+'/'; P=str(H)+'/'
def uri(f, mime): return f'data:{mime};base64,'+base64.b64encode(open(A+f,'rb').read()).decode()
assets={'board_silk':uri('board_silk.webp','image/webp'),'board_emperors':uri('board_emperors.webp','image/webp')}
for i in range(4): assets[f'face{i}']=uri(f'face{i}.webp','image/webp')
assets['faceend']=uri('faceend.webp','image/webp')
assets['dice_roll']=uri('dice_roll.mp3','audio/mpeg')
assets['dice_logo']=uri('dice_logo.webp','image/webp')
assets['route_amber']=uri('route_amber.webp','image/webp')
for c in ['amber','blue','red','green','diamond','pearl','black','violet','pink','lavender']: assets['mat_'+c]=uri(f'mat_{c}.webp','image/webp'); assets['coin_'+c]=uri(f'coin_{c}.webp','image/webp')
assets['bot']=uri('bot.svg','image/svg+xml')
html=open(P+'index.src.html').read()
html=html.replace('/*ASSETS*/','window.ASSETS='+json.dumps(assets)+';')
html=html.replace('/*ENGINE*/',open(P+'engine.js').read())
html=html.replace('/*AI*/',open(P+'ai.js').read())
open(D+'index.html','w').write(html)
for f in ['icon-192.png','icon-512.png','icon-maskable-512.png','favicon-192.png']: shutil.copy(A+f, D+f)
json.dump({"name":"தாயம் · Dhayam","short_name":"Dhayam","start_url":"./","scope":"./","display":"fullscreen","display_override":["fullscreen","standalone"],"orientation":"any",
 "background_color":"#2a1209","theme_color":"#2a1209","description":"Traditional Tamil Dhayam (Thayam) board game",
 "icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png","purpose":"any"},{"src":"icon-maskable-512.png","sizes":"512x512","type":"image/png","purpose":"maskable"}]},
 open(D+'manifest.json','w'),ensure_ascii=False,indent=1)
open(D+'sw.js','w').write("""const C='dhayam-v28';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','manifest.json','icon-192.png','icon-512.png','icon-maskable-512.png','favicon-192.png'])));self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim();});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r;}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))));});
""")
print('index.html', os.path.getsize(D+'index.html')//1024, 'KB')
