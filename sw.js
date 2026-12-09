// 서비스 워커: 앱 파일을 기기에 저장해 두고, 인터넷이 없어도 오프라인 모드로 열리게 한다.
// 전략: 저장본을 바로 보여주고(빠름) 뒤에서 새 버전을 받아 저장본을 갱신 → 다음에 열 때 새 버전.
// 앱 파일을 추가·삭제하면 아래 SHELL 목록도 고칠 것 (npm test가 빠진 파일을 잡아준다).
const VERSION='v0.9.5';
const CACHE='openrun-'+VERSION,FONTS='openrun-fonts';
const SHELL=['./','index.html','config.js','manifest.webmanifest','icon.svg','icon-180.png','icon-192.png','icon-512.png',
  'css/app.css','js/main.js','js/engine.js','js/rules.js','js/core.js','js/art.js',
  'js/data/kicks.js','js/data/wear.js','js/data/tech.js','js/data/life.js','js/data/more.js','js/data/extra.js','js/data/winter.js'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('openrun-')&&k!==CACHE&&k!==FONTS).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

// 저장본 먼저, 뒤에서 갱신
async function swr(cacheName,req,key=req){
  const c=await caches.open(cacheName),hit=await c.match(key,{ignoreSearch:true});
  const net=fetch(req,{cache:'no-cache'}).then(r=>{if(r&&(r.ok||r.type==='opaque'))c.put(key,r.clone());return r}).catch(()=>null);
  if(hit){net.catch(()=>{});return hit}
  return (await net)||new Response('오프라인이에요',{status:503,headers:{'content-type':'text/plain; charset=utf-8'}});
}

self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url);
  // 게임 API·실시간 연결은 절대 저장하지 않는다
  if(url.pathname.includes('/api/')||url.pathname.endsWith('/healthz'))return;
  // 글꼴(Pretendard, jsDelivr)
  if(url.hostname==='cdn.jsdelivr.net'||url.hostname==='fonts.googleapis.com'||url.hostname==='fonts.gstatic.com'){e.respondWith(swr(FONTS,req));return}
  if(url.origin!==self.location.origin)return;
  // 페이지 이동: 인터넷이 없으면 저장된 index.html
  if(req.mode==='navigate'){
    e.respondWith(fetch(req,{cache:'no-cache'}).then(r=>{if(r.ok&&(url.pathname.endsWith('/')||url.pathname.endsWith('index.html'))){const cp=r.clone();caches.open(CACHE).then(c=>c.put('index.html',cp))}return r})
      .catch(async()=>(await caches.match('index.html',{ignoreSearch:true}))||Response.error()));
    return;
  }
  e.respondWith(swr(CACHE,req));
});

// ---------- 알림 ----------
// 서버가 보낸 웹 푸시: 앱이 닫혀 있어도 알림을 띄운다
self.addEventListener('push',e=>{
  let d={};try{d=e.data?e.data.json():{}}catch(x){d={title:'오픈런 클럽',body:e.data&&e.data.text()}}
  e.waitUntil(self.registration.showNotification(d.title||'오픈런 클럽',{body:d.body||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag,renotify:!!d.tag,data:{id:d.id,tab:d.tab}}));
});
// 알림을 누르면 앱을 열고 해당 제품(또는 교환함)으로
self.addEventListener('notificationclick',e=>{
  e.notification.close();const d=e.notification.data||{},q=d.id?'?item='+encodeURIComponent(d.id):d.chat?'?chat='+encodeURIComponent(d.chat):d.tab?'?tab='+d.tab:'';
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{
    const c=cs.find(x=>x.url.startsWith(self.registration.scope));
    if(c){c.postMessage({open:d});return c.focus()}
    return self.clients.openWindow('index.html'+q);
  }));
});
