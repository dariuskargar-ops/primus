/* Primus : garde une copie de l'appli pour l'ouvrir sans réseau.
   Les données des testeurs restent dans le navigateur (localStorage) : ce fichier n'y touche jamais.
   Avec du réseau, la page vient toujours du site (toujours la dernière version) ; sans réseau, ou si le réseau traîne, la copie gardée s'affiche. */
const C='primus-v1',PAGE='./',FILES=['./','manifest.webmanifest','icon-180.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('primus-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
const isPage=(r,u)=>r.mode==='navigate'||u.pathname.endsWith('/')||u.pathname.endsWith('/index.html');
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
 if(u.origin===self.location.origin){
  const page=isPage(r,u),key=page?PAGE:r;
  const net=fetch(r).then(res=>{if(res&&res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(key,cp))}return res});
  const cached=()=>caches.match(key,{ignoreSearch:true});
  if(!page){e.respondWith(net.catch(()=>cached().then(m=>m||Response.error())));return}
  // page : le site d'abord ; si pas de réponse en 4 s et qu'une copie existe, on montre la copie
  e.respondWith(new Promise(res=>{let done=false;const go=x=>{if(!done&&x){done=true;res(x)}};
   const t=setTimeout(()=>cached().then(go),4000);
   net.then(x=>{clearTimeout(t);go(x)}).catch(()=>{clearTimeout(t);cached().then(m=>{if(m)go(m);else if(!done){done=true;res(Response.error())}})});
   e.waitUntil(net.catch(()=>{}))}));
  return}
 if(u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com'){
  e.respondWith(caches.open(C).then(c=>c.match(r).then(m=>{const n=fetch(r).then(res=>{if(res&&(res.ok||res.type==='opaque'))c.put(r,res.clone());return res});if(m){n.catch(()=>{});return m}return n})))}
});
