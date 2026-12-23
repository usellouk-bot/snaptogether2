// Service Worker — רשת קודם לעדכונים, מעטפת שמורה לאופליין.
const CACHE='momenpix-shell-v3';
const SHELL=['./','./index.html','./manifest.json'];

self.addEventListener('install',(e)=>{
  e.waitUntil(caches.open(CACHE).then((c)=>c.addAll(SHELL)).then(()=>self.skipWaiting()));
});

self.addEventListener('activate',(e)=>{
  e.waitUntil(
    caches.keys()
      .then((keys)=>Promise.all(keys.filter((k)=>k!==CACHE).map((k)=>caches.delete(k))))
      .then(()=>self.clients.claim())
      .then(()=>self.clients.matchAll({type:'window'}).then((clients)=>{
        clients.forEach((c)=>c.postMessage({type:'SW_UPDATED'}));
      }))
  );
});

self.addEventListener('fetch',(e)=>{
  if(e.request.method!=='GET')return;
  // הדף הנפרד של עוזי לא נכנס למטמון האפליקציה הציבורית.
  if(/\/(admin\.html|admin-manifest\.json)$/.test(new URL(e.request.url).pathname))return;
  e.respondWith(
    fetch(e.request,{cache:'no-store'}).then((resp)=>{
      const url=new URL(e.request.url);
      if(resp.ok&&url.origin===self.location.origin){
        const copy=resp.clone();
        caches.open(CACHE).then((c)=>c.put(e.request,copy));
      }
      return resp;
    }).catch(async()=>{
      const cached=await caches.match(e.request,{ignoreSearch:true});
      if(cached)return cached;
      if(e.request.mode==='navigate'){
        const shell=await caches.match('./index.html');
        if(shell)return shell;
      }
      return new Response('Offline',{status:503});
    })
  );
});
