/* La sauvegarde en ligne de Primus : retrouver toutes ses données sur un autre téléphone, avec un code personnel.
   Facultative : rien ne part tant qu'on n'a pas touché « Activer ». Pas d'e-mail ni de mot de passe.
   Le code (80 bits au hasard) reste sur le téléphone. On en tire deux clés : k ouvre la sauvegarde côté Supabase,
   l'autre chiffre les données ici, avant l'envoi. Supabase ne reçoit jamais de quoi les lire (voir supabase/sauvegarde.sql).
   window.PRIMUS = le pont avec l'appli (défini dans index.html). window.SAUV = ce que l'appli affiche.
   État, à part des données de l'appli : localStorage 'primus-sauv' = { q: cet appareil, c: code, r: version connue, at: date,
   h: empreinte du dernier envoi, ok: code noté, cf: autre version trouvée en ligne } */
(()=>{'use strict';
const P=window.PRIMUS,SK='primus-sauv',AB='0123456789ABCDEFGHJKMNPQRSTVWXYZ'; /* sans I, L, O, U : pas de confusion en recopiant */
if(!P||P.off||!(window.crypto&&crypto.subtle))return;
const enc=new TextEncoder(),hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
let S={};try{S=JSON.parse(localStorage.getItem(SK)||'{}')||{}}catch(e){}
const keep=()=>{try{localStorage.setItem(SK,JSON.stringify(S))}catch(e){}};
const rnd=n=>crypto.getRandomValues(new Uint8Array(n));
if(!S.q){S.q=hex(rnd(12));keep()}
const unlink=()=>{S={q:S.q};pend=null;vu=arm=false;keep()};
/* un envoi coupé par la mise en veille du téléphone ne doit pas tout bloquer */
const rpc=(f,b)=>Promise.race([P.rpc(f,b),new Promise((_,ko)=>setTimeout(()=>ko(new Error('lent')),40000))]);
let busy=false,last=0,err='',vu=false,arm=false,pend=null;

const newCode=()=>[...rnd(16)].map(x=>AB[x&31]).join('');
const show=c=>c.match(/.{4}/g).join('-');
const read=t=>{const c=String(t).toUpperCase().replace(/[\s\-–—_.]/g,'').replace(/O/g,'0').replace(/[IL]/g,'1');return c.length===16&&[...c].every(x=>AB.includes(x))?c:null};
let kc=null;
async function keys(c){if(kc&&kc.c===c)return kc;const m=await crypto.subtle.importKey('raw',enc.encode(c),'HKDF',false,['deriveBits','deriveKey']);
 const h=i=>({name:'HKDF',hash:'SHA-256',salt:enc.encode('primus-sauvegarde-1'),info:enc.encode(i)});
 return kc={c,k:hex(await crypto.subtle.deriveBits(h('acces'),m,256)),x:await crypto.subtle.deriveKey(h('donnees'),m,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}}
const pipe=async(b,T)=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(T)).arrayBuffer());
/* paquet : 1 octet (1 = tel quel, 2 = compressé) + 12 octets au hasard + données chiffrées, en base64 */
async function lock(c,text){const {x}=await keys(c);let v=1,b=enc.encode(text);if(window.CompressionStream&&window.DecompressionStream){b=await pipe(b,new CompressionStream('gzip'));v=2}
 const iv=rnd(12),d=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},x,b)),o=new Uint8Array(13+d.length);o[0]=v;o.set(iv,1);o.set(d,13);
 let s='';for(let i=0;i<o.length;i+=8192)s+=String.fromCharCode(...o.subarray(i,i+8192));return btoa(s)}
async function unlock(c,p){const {x}=await keys(c),o=Uint8Array.from(atob(p),z=>z.charCodeAt(0));
 let b=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:o.slice(1,13)},x,o.slice(13)));
 if(o[0]===2){if(!window.DecompressionStream)throw new Error('vieux');b=await pipe(b,new DecompressionStream('gzip'))}
 const r=JSON.parse(new TextDecoder().decode(b));if(!r||!r.sport||!r.days)throw new Error('illisible');return r}

const dev=()=>{const u=navigator.userAgent;return /iPhone/.test(u)?'iPhone':/iPad/.test(u)?'iPad':/Android/.test(u)?'Android':'Ordinateur'};
/* le temps passé dans l'appli (st.use) bouge sans arrêt : il part avec le reste, mais ne déclenche pas d'envoi à lui seul */
const print=async()=>hex(await crypto.subtle.digest('SHA-256',enc.encode(JSON.stringify({...P.st(),use:0}))));
const quand=at=>{const d=new Date(at),t=new Date(),h=d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});return (d.toDateString()===t.toDateString()?'aujourd’hui':'le '+d.toLocaleDateString('fr-FR',{day:'numeric',month:'long'}))+' à '+h};
const NET='Pas de réseau : réessaie quand tu es connecté',KO='Ça n’a pas marché. Réessaie dans un moment.';

/* envoyer. Rien n'est remplacé en ligne si un autre appareil a écrit entre-temps : on demande (S.cf). */
async function push(o){o=o||{};if(!S.c||busy||!P.st().onb||(S.cf&&!o.force))return 'non';if(navigator.onLine===false)return 'net';
 busy=true;const c=S.c;let out='err';
 try{const h=await print();if(!o.now&&h===S.h)out='ok';
  else{last=Date.now();const {k}=await keys(c),r=await rpc('sauv_put',{k,base:S.r||0,d:await lock(c,JSON.stringify(P.st())),nom:dev(),qui:S.q,force:!!o.force});
   if(S.c!==c)out='non';
   else if(r.ok){S.r=r.rev;S.at=r.at;S.h=h;delete S.cf;out='ok'}
   else if(r.conflit){S.cf={nom:r.nom,at:r.at};out='conflit'}
   else if(r.absente){unlink();out='absente'}
   else out='pleine';keep()}
  err=''}catch(e){err=KO}
 busy=false;return out}
async function auto(){if(!S.c||S.cf||Date.now()-last<180000)return;const a=S.at,r=await push();if(r==='absente')P.toast('Ta sauvegarde en ligne a été supprimée depuis un autre appareil');if(S.at!==a||r==='conflit'||r==='absente')P.maj()}

async function get(c,old){const {k}=await keys(c),r=await rpc('sauv_get',{k,ancienne:!!old});return r&&{at:r.at,nom:r.nom,rev:r.rev,o:await unlock(c,r.d),c,old}}
const why=e=>navigator.onLine===false?NET:e&&e.message==='vieux'?'Mets à jour ton téléphone pour lire cette sauvegarde':KO;
/* mettre une sauvegarde sur ce téléphone. Une ancienne version est renvoyée tout de suite comme version du jour. */
function put(x){S={q:S.q,c:x.c,r:x.rev,at:x.at,ok:1};keep();P.load(x.o)}

/* champ « Colle ta sauvegarde ou ton code » : renvoie true si c'était un code */
function code(t){const c=read(t);if(!c)return false;if(busy)return true;if(navigator.onLine===false){P.toast(NET);return true}
 busy=true;P.toast('Je cherche ta sauvegarde…');
 get(c).then(x=>{if(!x)P.toast('Aucune sauvegarde avec ce code. Vérifie chaque lettre.');else if(P.st().onb){pend=x;P.maj(1)}else put(x)}).catch(e=>P.toast(why(e))).finally(()=>{busy=false});return true}

const btn=(a,t,c,m)=>`<button class="btn ${c||''}" data-act="${a}"${m?` style="margin-top:${m}px"`:''}>${t}</button>`;
const INFO=`<details class="nmore" style="margin-top:8px"><summary class="sm">Ce qui est envoyé</summary><p class="mute sm">Toutes tes données Primus, verrouillées sur ton téléphone avant l’envoi. Sans ton code, personne ne peut les lire, même pas Darius. Elles sont gardées en Europe (Francfort), et effacées après 12 mois sans utiliser Primus. Tu peux les supprimer quand tu veux.</p></details>`;
const codeBox=()=>`<p class="sm" style="margin:10px 0 6px">Ton code personnel</p><p id="sauvCode" style="font:700 19px/1.5 ui-monospace,Menlo,monospace;letter-spacing:.03em;text-align:center;padding:12px 4px;border:1px solid var(--line);border-radius:12px;-webkit-user-select:all;user-select:all">${show(S.c)}</p><div class="acts" style="margin-top:10px">${btn('sauvCopy','Copier','sm')}${navigator.share?btn('sauvShare','Me l’envoyer','sm ghost'):''}</div>`;
const conflit=()=>`<h3>Deux versions de tes données</h3><p class="mute sm">Une version plus récente vient d’un autre appareil (${P.esc(S.cf.nom||'inconnu')}, ${quand(S.cf.at)}). Laquelle veux-tu garder ?</p><div class="acts" style="margin-top:10px">${btn('sauvLa','Garder l’autre','sm')}${btn('sauvIci','Garder celle d’ici','sm ghost')}</div>`;
const noter=()=>`<h3>Note ton code</h3><p class="mute sm">Il ouvre ta sauvegarde sur un autre téléphone. Garde-le hors de celui-ci : si tu perds les deux, personne ne peut te le redonner.</p>${codeBox()}<button class="btn wide ghost" data-act="sauvOk" style="margin-top:10px">C’est noté</button>`;
/* dans Réglages > Sauvegarde */
function box(){
 if(pend)return `<div style="margin-top:8px"><p class="sm">Sauvegarde trouvée : <b>${P.esc(pend.o.user&&pend.o.user.f||'')}</b>, ${quand(pend.at)}. Elle remplacera ce qu’il y a sur ce téléphone.</p><div class="acts" style="margin-top:10px">${btn('sauvPend','Remplacer','sm')}${btn('sauvNon','Annuler','sm ghost')}</div></div>`;
 if(!S.c)return `<p class="mute sm" style="margin-top:8px">Si tu changes de téléphone, tu retrouves tout avec un code. Sans e-mail.</p>${btn('sauvOn','Activer la sauvegarde en ligne','wide',10)}${INFO}`;
 if(S.cf)return `<div style="margin-top:8px">${conflit()}</div>`;
 if(!S.ok)return `<div style="margin-top:8px">${noter()}</div>${INFO}`;
 return `<p class="sm" style="margin-top:8px">✓ Sauvegardé ${quand(S.at)}.</p>${err?`<p class="mute sm">Le dernier envoi n’a pas marché. Primus réessaie tout seul.</p>`:''}${vu?codeBox():btn('sauvVu','Voir mon code','ghost wide',10)}
<details class="nmore" style="margin-top:8px"><summary class="sm">Autres options</summary><div class="acts" style="margin-top:8px">${btn('sauvNow','Sauvegarder maintenant','sm ghost')}${btn('sauvOld','Revenir à la version d’avant','sm ghost')}</div><button class="btn danger wide sm" data-act="sauvDel" style="margin-top:12px">${arm?'Sûr ? Elle sera effacée pour toujours':'Supprimer ma sauvegarde en ligne'}</button><p class="mute sm" style="margin-top:6px">Tes données restent sur ce téléphone.</p></details>${INFO}`}
/* sur l'accueil : seulement s'il y a quelque chose à faire */
function home(){if(S.c&&S.cf)return `<section class="card" style="border-color:var(--acc)">${conflit()}</section>`;
 if(S.c&&!S.ok)return `<section class="card" style="border-color:var(--acc)">${noter()}</section>`;return ''}
const offer=()=>S.c?'':`<section class="card"><h3>Mets tes données à l’abri</h3><p class="mute sm">Si tu changes de téléphone, tu retrouves tout avec un code. Sans e-mail.</p><div class="acts" style="margin-top:10px">${btn('sauvOn','Activer','sm')}${btn('bkLater','Plus tard','ghost sm')}</div>${INFO}</section>`;

document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-act^=sauv]');if(!b||b.disabled)return;const a=b.dataset.act;
 if(a!=='sauvDel')arm=false;
 const net=()=>{if(navigator.onLine===false){P.toast(NET);return false}if(busy){P.toast('Un instant, un envoi est en cours');return false}return true};
 const txt=()=>'Mon code de sauvegarde Primus : '+show(S.c);
 switch(a){
 case 'sauvOn':{if(!net()||S.c)break;b.disabled=true;S.c=newCode();S.r=0;const r=await push({now:1});if(r!=='ok'){unlink();P.toast(r==='pleine'?'Plus de place pour le moment. Réessaie plus tard.':KO)}P.maj(1);break}
 case 'sauvOk':S.ok=1;keep();P.maj(1);P.toast('Tes données sont à l’abri');break;
 case 'sauvVu':vu=true;P.maj(1);break;
 case 'sauvCopy':navigator.clipboard.writeText(show(S.c)).then(()=>P.toast('Code copié : colle-le dans tes notes'),()=>P.toast('Appuie longtemps sur le code pour le copier'));break;
 case 'sauvShare':navigator.share({text:txt()}).catch(()=>{});break;
 case 'sauvNow':{if(!net())break;b.disabled=true;const r=await push({now:1});P.maj(1);P.toast(r==='ok'?'Sauvegardé':r==='conflit'?'Un autre appareil a une version plus récente':r==='absente'?'Cette sauvegarde a été supprimée':KO);break}
 case 'sauvLa':case 'sauvOld':{if(!net())break;b.disabled=true;busy=true;const c=S.c;try{const x=await get(c,a==='sauvOld');if(!x)P.toast(a==='sauvOld'?'Pas encore de version d’avant':'Cette sauvegarde a été supprimée');else if(a==='sauvLa')put(x);else pend=x}catch(er){P.toast(why(er))}busy=false;P.maj(1);break}
 case 'sauvIci':{if(!net())break;b.disabled=true;const r=await push({now:1,force:1});P.maj(1);P.toast(r==='ok'?'C’est fait : la version d’ici est gardée':KO);break}
 case 'sauvPend':{const x=pend;pend=null;if(x)put(x);break}
 case 'sauvNon':pend=null;P.maj(1);break;
 case 'sauvDel':if(!arm){arm=true;P.maj(1);break}if(!net())break;b.disabled=true;busy=true;try{await rpc('sauv_del',{k:(await keys(S.c)).k});unlink();P.toast('Sauvegarde en ligne supprimée')}catch(er){P.toast(KO)}busy=false;arm=false;P.maj(1);break}});

window.SAUV={box,home,offer,code,on:()=>!!S.c,unlink};
setInterval(()=>{if(!document.hidden)auto()},30000);
/* en quittant l'appli : dernier envoi s'il y a du nouveau ; en revenant : même chose */
document.addEventListener('visibilitychange',()=>{if(document.hidden)push();else auto()});
setTimeout(auto,4000);
P.maj();
})();
