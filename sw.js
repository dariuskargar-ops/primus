/* Primus : garde une copie de l'appli pour l'ouvrir sans réseau.
   Les données des testeurs restent dans le navigateur (localStorage) : ce fichier n'y touche jamais.
   Avec du réseau, la page vient toujours du site (toujours la dernière version) ; sans réseau, ou si le réseau traîne, la copie gardée s'affiche. */
const C='primus-v62',PAGE='./',FILES=['./','sauvegarde.js?v=3','manifest.webmanifest','icon-180.png','icon-512.png','icon-180.png?v=2','icon-512.png?v=2','manifest.webmanifest?v=2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('primus-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
const isPage=(r,u)=>r.mode==='navigate'||u.pathname.endsWith('/')||u.pathname.endsWith('/index.html');
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
 if(u.pathname.endsWith('/admin.html'))return;
 if(u.searchParams.has('b'))return; // l'appli va chercher le brief du jour : toujours le site, jamais la vieille copie (sinon un réseau lent laissait le brief de la veille)
 if(u.pathname.endsWith('.mp4'))return; // vidéos : toujours depuis le site (lecture par morceaux), jamais gardées en copie // tableau de bord de Darius : jamais gardé en copie, jamais mélangé avec l'appli
 // livres entiers : un livre ouvert une fois reste lisible sans réseau, et n'est pas retéléchargé aux mises à jour (cache à part)
 if(u.origin===self.location.origin&&/\/livres\/\w+\.json$/.test(u.pathname)){e.respondWith(caches.open('livres-1').then(c=>c.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok){const cp=res.clone();c.delete(r,{ignoreSearch:true}).then(()=>c.put(r,cp))}return res}))));return}
 if(u.origin===self.location.origin){
  // no-cache : redemande au site s'il y a une nouvelle version (GitHub laisse sinon l'ancienne page 10 minutes)
  const page=isPage(r,u),key=page?PAGE:r;
  const net=fetch(r,page?{cache:'no-cache'}:{}).then(res=>{if(res&&res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(key,cp))}return res});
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

/* rappels : affiche la notification envoyée par Primus, et ouvre l'appli quand on la touche */
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={body:e.data?e.data.text():''}}
 e.waitUntil(self.registration.showNotification(d.title||'Primus',{body:d.body||'',icon:'icon-180.png',badge:'icon-180.png',tag:d.tag||'primus',data:{url:'./'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{for(const c of cs){if('focus' in c)return c.focus()}return self.clients.openWindow('./')}))});
