/* Le compte Primus : e-mail et mot de passe, pour retrouver ses données sur un autre appareil. Obligatoire si P.oblige (voir « le mur »).
   Connexion : Supabase Auth. Données : supabase/sauvegarde.sql.
   Argent, Spiritualité et cycle (PRIV) sont chiffrés ici, avant l'envoi, avec une clé au hasard gardée par l'appareil (S.k).
   Cette clé est aussi gardée en ligne, verrouillée avec le mot de passe : un nouvel appareil l'ouvre en se connectant.
   Mot de passe changé : l'appareil qui a déjà la clé la reverrouille avec le nouveau. Sans aucun appareil, ces trois sujets restent fermés (S.v).
   Dans l'appli iPhone, la clé est aussi rangée dans le trousseau iCloud de la personne : window.COFFRE = { get(i), set(i, k), del(i) }, promesses, fourni par l'appli (absent sur le site).
   Un nouvel iPhone la retrouve donc même si le mot de passe a été oublié.
   window.PRIMUS = le pont avec l'appli (défini dans index.html). window.SAUV = ce que l'appli affiche.
   État, à part des données de l'appli : localStorage 'primus-compte' = { q: cet appareil, m: e-mail, a/t/x: connexion, k: clé, i: son empreinte,
   r: version connue, at: date, h: empreinte du dernier envoi, cf: autre version trouvée en ligne, v: sujets verrouillés, n: clé de rechange, nc: clé verrouillée pas encore envoyée, out: à reconnecter,
   ac: accords donnés à part { sante: {ok, at}, spi: {ok, at} }, co: empreinte de la clé déjà rangée au trousseau, att: { m, sa } compte créé dont le code n'a pas encore été écrit, pl: date jusqu'à laquelle on peut continuer sans compte,
   deja: déconnexion volontaire, donc un compte existe, ou: accord retiré, la version d'avant est à effacer en ligne, e: envoi pas encore confirmé, l: les derniers envois connus, fu: sujets privés à reprendre du compte, av: jour de la dernière copie de secours }
   Appareils ensemble (voir « synchroniser ») : 'primus-compte-base' = le dernier état commun avec le compte, 'primus-compte-envoi' = ce qui est en train de partir. */
(()=>{'use strict';
const P=window.PRIMUS,SK='primus-compte',PRIV=['money','spi','cyc','cycD','cycL'],
/* données sensibles (RGPD, article 9) : chaque groupe ne part qu'avec son accord, donné à part et retirable. k = sujets, n = notes du jour dans st.snap */
 GR={sante:{k:['sport','sleep','food','kcal','cyc','cycD','cycL'],n:['sport','sommeil','cuisine']},spi:{k:['spi'],n:['spiritualite']}},
 SPI='"spiritualite"',CACHE='"pilier-prive"';
if(!P||P.off||!(window.crypto&&crypto.subtle))return;
const enc=new TextEncoder(),dec=new TextDecoder(),rnd=n=>crypto.getRandomValues(new Uint8Array(n));
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const b64=o=>{let s='';for(let i=0;i<o.length;i+=8192)s+=String.fromCharCode(...o.subarray(i,i+8192));return btoa(s)},un64=s=>Uint8Array.from(atob(s),z=>z.charCodeAt(0));
let S={};try{S=JSON.parse(localStorage.getItem(SK)||'{}')||{}}catch(e){}
const keep=()=>{try{localStorage.setItem(SK,JSON.stringify(S))}catch(e){}};
if(!S.q){S.q=hex(rnd(12));keep()}
const BK=SK+'-base',VK=SK+'-envoi',range=(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){try{localStorage.removeItem(k)}catch(_){}}},lire=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
let busy=false,last=0,err='',arm=false,pend=null,lus={};
const oui=g=>!!(S.ac&&S.ac[g]&&S.ac[g].ok),accord=(g,ok)=>{S.ac={...S.ac,[g]:{ok:ok?1:0,at:new Date().toISOString()}};if(!ok)S.ou=Date.now();keep()};
const unlink=()=>{S={q:S.q};pend=null;arm=false;range(BK,null);range(VK,null);keep()};

/* ---------- serveur ---------- */
const KO='Ça n’a pas marché. Réessaie dans un moment.',NET='Pas de réseau : réessaie quand tu es connecté.';
const MSG={invalid_credentials:'E-mail ou mot de passe incorrect.',user_already_exists:'Il y a déjà un compte avec cet e-mail. Connecte-toi.',email_exists:'Il y a déjà un compte avec cet e-mail. Connecte-toi.',weak_password:'Mot de passe trop simple : choisis-en un plus long.',same_password:'C’est déjà ton mot de passe. Choisis-en un autre.',otp_expired:'Code incorrect ou trop ancien. Vérifie-le, ou demandes-en un autre.',email_address_invalid:'Cette adresse e-mail n’est pas valable.',validation_failed:'Vérifie ton adresse e-mail.',over_email_send_rate_limit:'Attends une minute avant de redemander un e-mail.',over_request_rate_limit:'Trop d’essais. Attends quelques minutes.',email_address_not_authorized:'Les e-mails de Primus ne sont pas encore activés.',signup_disabled:'Les comptes ne sont pas encore ouverts.'};
const why=e=>navigator.onLine===false?NET:MSG[e&&e.code]||e&&e.txt||KO;
const dire=t=>Object.assign(new Error(t),{txt:t});
/* un envoi coupé par la mise en veille du téléphone ne doit pas tout bloquer */
const lent=p=>Promise.race([p,new Promise((_,ko)=>setTimeout(()=>ko(new Error('lent')),40000))]);
async function call(path,body,tok,meth){const r=await lent(fetch(P.url+path,{method:meth||'POST',headers:{apikey:P.key,'Content-Type':'application/json',...(tok?{Authorization:'Bearer '+tok}:{})},body:JSON.stringify(body||{})}));
 const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch(e){}
 if(!r.ok)throw Object.assign(new Error('http '+r.status),{status:r.status,code:j&&(j.error_code||j.code)});return j}
const auth=(p,b,tok,m)=>call('/auth/v1/'+p,b,tok,m);
const ses=j=>{S.a=j.access_token;S.t=j.refresh_token;S.x=Date.now()+(j.expires_in||3600)*1000;S.m=j.user&&j.user.email||S.m;delete S.out;delete S.deja;keep()};
let rf=null;
function token(){if(S.a&&Date.now()<S.x-60000)return Promise.resolve(S.a);if(!S.t)return Promise.reject(Object.assign(new Error('out'),{out:1}));
 if(!rf){const t=S.t;rf=auth('token?grant_type=refresh_token',{refresh_token:t}).then(j=>{if(S.t!==t)throw new Error('change');ses(j);return S.a},e=>{if(S.t===t&&e.status>=400&&e.status<500&&e.status!==429){S.out=1;delete S.a;delete S.t;keep();e.out=1}throw e}).finally(()=>{rf=null})}return rf}
const rpc=async(f,b)=>call('/rest/v1/rpc/'+f,b,await token());

/* ---------- verrou des sujets privés ---------- */
const gcm=k=>crypto.subtle.importKey('raw',k,'AES-GCM',false,['encrypt','decrypt']);
async function lock(k,b){const iv=rnd(12),d=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await gcm(k),b)),o=new Uint8Array(12+d.length);o.set(iv);o.set(d,12);return b64(o)}
const open=async(k,s)=>{const o=un64(s);return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:o.slice(0,12)},await gcm(k),o.slice(12)))};
async function mdp(pw,sel){return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:sel,iterations:600000},await crypto.subtle.importKey('raw',enc.encode(pw.normalize('NFKC')),'PBKDF2',false,['deriveBits']),256))}
const wrap=async(k,pw)=>{const sel=rnd(16);return b64(sel)+'.'+await lock(await mdp(pw,sel),k)};
const unwrap=async(c,pw)=>{const [s,d]=c.split('.');return open(await mdp(pw,un64(s)),d)};
const kid=async k=>hex(await crypto.subtle.digest('SHA-256',k)).slice(0,32);
async function cle(pw){const k=rnd(32);return{k:b64(k),i:await kid(k),c:await wrap(k,pw)}}

/* trousseau : jamais bloquant, réessayé à chaque envoi tant que la clé n'y est pas */
async function ranger(){const c=window.COFFRE,i=S.i,k=S.k;if(!c||!k||S.co===i)return;try{await c.set(i,k);if(S.i===i){S.co=i;keep()}}catch(e){}}
async function sortir(i){try{const k=window.COFFRE&&await lent(window.COFFRE.get(i));return k&&await kid(un64(k))===i?k:null}catch(e){return null}}

/* ce qui a le droit de partir : tout, moins les groupes sans accord */
const jours=(snap,f)=>Object.fromEntries(Object.entries(snap||{}).map(([d,x])=>[d,x&&x.p?{...x,p:f(x.p,d)}:x]));
function permis(){const o={...P.st()};for(const g in GR)if(!oui(g)){for(const x of GR[g].k)delete o[x];
 if(o.snap)o.snap=jours(o.snap,p=>Object.fromEntries(Object.entries(p).filter(([k])=>!GR[g].n.includes(k))))}return o}
/* ce qui part : d lisible (le pilier Spiritualité y apparaît sans son nom), p verrouillé. Les accords voyagent avec, pour valoir sur tous les appareils */
function couper(){const d=permis(),p={};for(const x of PRIV)if(x in d){p[x]=d[x];delete d[x]}d.accords={...S.ac,_e:S.l};return{d:JSON.stringify(d).split(SPI).join(CACHE),p:JSON.stringify(p)}}
/* pour chaque groupe, l'accord le plus récent gagne, quel que soit l'appareil où il a été donné ou retiré */
const adopter=a=>{for(const g in GR){const x=a&&a[g],y=S.ac&&S.ac[g];if(x&&x.at&&(!y||x.at>y.at))S.ac={...S.ac,[g]:x}}keep()};
/* recoller. Sans la clé : les sujets privés de cet appareil si c'est le même compte (gard), sinon vides.
   Groupe sans accord, donc absent en ligne : celui de cet appareil reste en place */
async function coller(r,gard){const o=JSON.parse(r.d.split(CACHE).join(SPI)),ici=P.st();if(!o||!o.user||!o.days)throw new Error('illisible');
 const ac=lus=o.accords||{};delete o.accords;adopter(ac);
 let p=null;if(r.priv&&S.k&&r.kid===S.i)try{p=JSON.parse(dec.decode(await open(un64(S.k),r.priv)))}catch(e){}
 if(!p&&gard){p={};for(const x of PRIV)if(x in ici)p[x]=ici[x]}Object.assign(o,p||{});
 if(ici.onb)for(const g in GR)if(!(ac[g]&&ac[g].ok)){for(const x of GR[g].k)if(x in ici)o[x]=ici[x];else delete o[x];
  o.snap=jours(o.snap,(q,d)=>{const m=ici.snap&&ici.snap[d]&&ici.snap[d].p||{},n={...q};for(const k of GR[g].n)if(k in m)n[k]=m[k];return n})}
 return o}

const dev=()=>{const u=navigator.userAgent;return /iPhone/.test(u)?'iPhone':/iPad/.test(u)?'iPad':/Android/.test(u)?'Android':'Ordinateur'};
/* même contenu = même texte, quel que soit l'ordre des champs */
const tri=x=>JSON.stringify(x,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(z=>[z,v[z]])):v);
/* ce qui appartient à un appareil (rappels, appli installée) ou bouge sans arrêt (temps passé) : ça part avec le reste, mais ne déclenche rien */
const nu=o=>({...o,use:0,notif:0,a2hs:0,bkAt:0});
const print=async()=>hex(await crypto.subtle.digest('SHA-256',enc.encode(tri(nu(permis())))));
const quand=at=>{const d=new Date(at),t=new Date(),h=d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});return (d.toDateString()===t.toDateString()?'aujourd’hui':'le '+d.toLocaleDateString('fr-FR',{day:'numeric',month:'long'}))+' à '+h};

/* envoyer. Rien n'est remplacé en ligne si un autre appareil a écrit entre-temps : réponse 'conflit', et sync() réunit les deux. */
async function push(o){o=o||{};if(!S.m||S.out||S.w||busy||!P.st().onb||(S.cf&&!o.force))return 'non';if(navigator.onLine===false)return 'net';
 busy=true;const m=S.m;let out='err';
 try{const h=await print();if(!o.now&&!S.ou&&h===S.h)out='ok';
  else{last=Date.now();const e=hex(rnd(6)),l=S.l;S.l=[...(l||[]),e].slice(-12);const c=couper(),ou=S.ou,nc=S.nc;range(VK,JSON.stringify(P.st()));S.e=e;keep();
   const r=await rpc('sauv_put',{base:S.r||0,d:c.d,priv:S.k?await lock(un64(S.k),enc.encode(c.p)):null,kid:S.k?S.i:null,cle:nc||null,nom:dev(),qui:S.q,force:!!o.force,oubli:!!ou});
   if(S.m!==m)out='non';
   else{if(r.ok){ranger();range(BK,lire(VK));S.r=r.rev;S.at=r.at;S.h=h;delete S.cf;if(S.nc===nc)delete S.nc;if(S.ou===ou)delete S.ou;out='ok'}
    else{S.l=l;out=r.conflit?'conflit':r.verrou?'out':'pleine';if(r.verrou)S.out=1}
    delete S.e;range(VK,null);keep()}}
  err=''}catch(e){err=KO;if(e.out)out='out'}
 busy=false;return out}

/* ---------- synchroniser : tous les appareils du compte se mettent à jour tout seuls ----------
   On lit le compte (à l'ouverture, au retour, chaque minute quand Primus sert), on réunit, on envoie.
   Réunir = comparer l'état d'ici (l) et celui du compte (r) au dernier état commun (b) : ce qui n'a changé que d'un côté est pris,
   ce qui a été ajouté des deux côtés est gardé des deux côtés. Sans état commun connu, on garde tout, rien n'est supprimé. */
const JR=/^\d{4}-\d\d-\d\d$/,obj=x=>x&&typeof x==='object'&&!Array.isArray(x),
 /* un seul bloc : celui de cet appareil si les deux ont changé */
 BLOC=new Set(['theme','av','pillars','custom','org','user','sport.gym.cur','sport.cardio.cur','lect.prof','spi.cnt','rev.tm']),
 /* compteurs : ce qui a été ajouté de chaque côté s'additionne */
 SOMME=new Set(['lect.log.*','lect.mlog.*','lect.book.at','qfree.n','qfree.ok']),
 /* textes libres : les deux sont gardés, à la suite */
 TEXTE=new Set(['spi.notes.*','sleep.log.*.dump','spi.grat.*.#']),
 /* listes sans identifiant unique : ce qui désigne un élément */
 CLE={'food.cooked':x=>x.d+x.id,'food.list':x=>x.t,'lect.done':x=>[x.t,x.a,x.d].join('|'),'sport.log':x=>x.q?'q'+x.d:0};
const cleDe=(x,p)=>CLE[p]&&CLE[p](x)||(obj(x)&&x.id!==undefined?'i'+x.id:0);
function liste(b,l,r,p){const B=Array.isArray(b)?b:null,tout=[...(B||[]),...l,...r];
 if(!tout.some(x=>x&&typeof x==='object')){
  if(p==='spi.grat.*'||p==='days.*._me'||l.length===r.length&&tout.every(x=>typeof x==='boolean'))return Array.from({length:Math.max(l.length,r.length)},(_,i)=>mix(B?B[i]:undefined,l[i],r[i],p+'.#'));
  if([B||[],l,r].some(a=>new Set(a).size<a.length))return l;
  return [...l.filter(x=>r.includes(x)||!B||!B.includes(x)),...r.filter(x=>!l.includes(x)&&!(B&&B.includes(x)))]}
 /* rangé par clé ; un élément sans clé (repas, séance…) est compté ; le même noté pareil sur les deux appareils ne compte qu'une fois */
 const par=a=>{const m=new Map();for(const x of a){const k=cleDe(x,p)||'='+tri(x);m.has(k)?m.get(k).push(x):m.set(k,[x])}return m};
 const mb=B&&par(B),ml=par(l),mr=par(r);
 if([mb,ml,mr].some(m=>m&&[...m].some(([k,v])=>k[0]!=='='&&v.length>1)))return l;
 const out=[],neuf=[];let deux=l.length>0;
 for(const k of new Set([...ml.keys(),...mr.keys()])){const x=ml.get(k)||[],y=mr.get(k)||[],z=mb?mb.get(k)||[]:null;
  if(k[0]==='='){const n=!z||x.length>z.length&&y.length>z.length?Math.max(x.length,y.length):Math.max(0,x.length+y.length-z.length);for(let i=0;i<n;i++)(i<x.length?out:neuf).push(x[0]||y[0])}
  else{const v=mix(z?z[0]:undefined,x[0],y[0],p+'.#');if(v!==undefined)(x.length?out:neuf).push(v)}}
 /* une tâche qui se répète est recopiée au jour suivant par chaque appareil, avec un identifiant à lui */
 const sans=x=>tri({...x,id:0,at:0}),vus=new Set(out.filter(x=>x&&x.rp).map(sans)),plus=neuf.filter(x=>!(x&&x.rp&&vus.has(sans(x))));
 const f=[...out,...plus];return plus.length&&out.length&&f.every(x=>x&&JR.test(x.d))&&!f.some(x=>x.h)?f.map((x,i)=>[x,i]).sort((a,c)=>a[0].d<c[0].d?-1:a[0].d>c[0].d?1:a[1]-c[1]).map(x=>x[0]):f}
let connu=false;
function mix(b,l,r,p){if(p==='')connu=b!==undefined;const J=x=>x===undefined?'':tri(x),jl=J(l),jr=J(r);if(jl===jr)return l;
 if(b!==undefined){const jb=J(b);if(jl===jb)return r;if(jr===jb)return l}
 if(l===undefined||r===undefined)return l===undefined?r:l; /* supprimé d'un côté, modifié de l'autre : on garde */
 if(p==='lect.book'&&(!l||!r))return b?null:l||r; /* fini d'un côté */
 const vide=x=>x===null||x===''||x===0||x===false||Array.isArray(x)&&!x.length;
 if(BLOC.has(p))return b===undefined&&vide(l)?r:l;
 if(p==='cfg'||p==='wcfg'||p==='mcfg')return String(r&&(r.d||r.m))>String(l&&(l.d||l.m))?r:l;
 if(p==='quiz.*')return r.done&&!l.done||!l.done&&(r.a||[]).length>(l.a||[]).length?r:l;
 if(p==='snap.*')return (r.s||0)>(l.s||0)?r:l;
 if(p==='soc'&&l&&r&&l.key!==r.key)return (r.at||'9')<(l.at||'9')?r:l; /* deux profils Amis : le plus ancien */
 if(p==='lect.book'&&(l.t!==r.t||l.a!==r.a))return l;
 if(Array.isArray(l)&&Array.isArray(r))return liste(b,l,r,p);
 if(obj(l)&&obj(r)){const o={},c=obj(b)?b:undefined;for(const k of new Set([...Object.keys(l),...Object.keys(r)])){const v=mix(c&&c[k],l[k],r[k],(p?p+'.':'')+(JR.test(k)?'*':k));if(v!==undefined)o[k]=v}
  if(p==='lect.book'&&o.at>o.p)o.at=o.p;return o}
 if(typeof l==='number'&&typeof r==='number'){if(SOMME.has(p)){const z=b||0;return connu&&l>z&&r>z?l+r-z:Math.max(l,r)}if(p.startsWith('use.'))return Math.max(l,r)}
 if(p==='start')return l&&(!r||l<r)?l:r;
 if(typeof l==='boolean'&&typeof r==='boolean')return true;
 if(TEXTE.has(p)&&l&&r)return l.includes(r)?l:r.includes(l)?r:l+(p==='spi.grat.*.#'?' · ':'\n')+r;
 return b===undefined&&vide(l)?r:l}

/* lire une version du compte et la réunir avec celle d'ici. '' = fait, 'attends' = la personne est en train de faire quelque chose */
async function recevoir(r){const ici=P.st(),m=S.m,x=await coller(r,1),L=lus._e||[],ac=lus;
 if(S.m!==m||P.st()!==ici)return 'non';if(doigt||!P.libre()){du=true;return 'attends'}
 /* données d'une autre version de l'appli : plus récente, on attend que cette page se mette à jour ; plus ancienne, on demande */
 const mg=o=>Object.keys(o).filter(k=>/^mig\d+$/.test(k));if(mg(x).some(k=>!(k in ici)))return 'attends';
 if(mg(ici).some(k=>!(k in x))){S.cf={nom:r.nom,at:r.at,g:1};keep();return 'conflit'}
 let b;try{b=JSON.parse(S.e&&L.includes(S.e)&&lire(VK)||lire(BK))||undefined}catch(e){}
 if(b&&S.fu)for(const k of PRIV)delete b[k];
 const o=mix(b,ici,x,'');for(const k of ['notif','a2hs','bkAt'])if(k in ici)o[k]=ici[k];
 const neuf=tri(nu(o))!==tri(nu(ici));
 if(neuf){const j=new Date().toDateString();if(S.av!==j){S.av=j;range('primus-test-v2-avant',JSON.stringify(ici))}
  P.sync(o,Object.keys(o.snap||{}).filter(d=>b?!(b.snap&&b.snap[d]):Date.now()-new Date(d)<8*864e5))}
 range(BK,JSON.stringify(x));range(VK,null);S.r=r.rev;S.at=r.at;S.l=L;delete S.e;delete S.fu;delete S.cf;delete S.h;keep();
 const A=a=>tri({...a,_e:0});if(!S.nc&&A(ac)===A(S.ac)&&tri(nu(P.st()))===tri(nu(x))){const h=await print();if(S.r===r.rev){S.h=h;keep()}}
 if(neuf&&Date.now()-dit1>600000){dit1=Date.now();P.toast('À jour avec ton autre appareil')}
 return ''}
let dit1=0,lu=0,du=false,doigt=false,vieux=false,file=Promise.resolve(),nf=0;
async function tirer(){busy=true;try{lu=Date.now();const r=await rpc('sauv_get',{ancienne:false});err='';
  if(!r){delete S.r;delete S.h;delete S.e;range(BK,null);keep();return ''}
  if(r.rev===S.r&&!S.fu){delete S.e;keep();return ''}
  if(r.kid&&r.kid!==S.i&&!S.v){S.out=1;keep();return 'out'}
  return await recevoir(r)}catch(e){err=KO;return e.out?'out':'err'}finally{busy=false}}
/* un tour complet. lis = regarder d'abord ce qu'il y a en ligne */
async function tour(lis,o){if(!S.m||S.out||S.w||pend||vieux||!P.st().onb)return 'non';if(navigator.onLine===false)return 'net';
 if(S.cf){if(!S.r||S.cf.g&&!lis)return 'conflit';delete S.cf}
 if(lis&&!P.libre()){du=true;lis=0}
 for(let i=0;i<4;i++){if(lis||S.e){const t=await tirer();if(t)return t}
  const r=await push(o);if(r!=='conflit')return r;lis=1}
 return 'err'}
const sync=(lis,o)=>{nf++;return file=file.then(()=>tour(lis,o)).catch(()=>'err').finally(()=>{nf--})};
let tt=0;
async function auto(lis){if(!S.m)return;if(nf)return touche();const a=S.at,r=await sync(lis);if(r==='err'){clearTimeout(tt);tt=setTimeout(auto,15000)}if(r==='conflit'||r==='out'||S.at!==a&&document.querySelector('[data-keep=setBk]'))P.maj()}
const touche=()=>{if(!S.m)return;clearTimeout(tt);tt=setTimeout(auto,Math.max(3000,last+10000-Date.now()))};
/* mettre une sauvegarde sur cet appareil. Une ancienne version est renvoyée ensuite comme version du jour. */
function put(x){S.r=x.rev;S.at=x.at;range(BK,JSON.stringify(x.o));range(VK,null);delete S.e;delete S.fu;delete S.h;delete S.cf;delete S.w;keep();fermer();P.load(x.o)}

/* juste après une connexion : ouvrir la clé, puis regarder ce qu'il y a en ligne */
async function entrer(j,pw){const chg=S.m&&j.user&&j.user.email!==S.m;if(chg)unlink();
 S.w=1;delete S.att;ses(j);
 const r=await rpc('sauv_get',{ancienne:false});
 if(!r&&F.sa&&F.sa.m===S.m){accord('sante',F.sa.sante);accord('spi',F.sa.spi)}
 if(!r||!r.kid){const n=await cle(pw);S.k=n.k;S.i=n.i;S.nc=n.c;delete S.v;keep();if(r)return choisir({...r,o:await coller(r)});
  delete S.w;delete S.r;delete S.h;delete S.e;range(BK,null);keep();if(!P.st().onb)return dit('Ton compte est prêt','Il reste ton prénom et tes piliers à choisir. Ce que tu as accepté de garder en ligne se change dans Réglages > Mon compte.');
  const o=await push({now:1});if(o!=='ok')return dit('Ton compte est prêt',o==='pleine'?'Mais il n’y a plus de place en ligne pour le moment. Primus réessaiera.':'Tes données partiront dès que le réseau le permet.');
  return dit('C’est fait','Tes données sont à l’abri. Sur un autre appareil, connecte-toi avec le même e-mail et le même mot de passe. Sur ordinateur, ouvre '+SITE+'.'+(oui('sante')&&oui('spi')?'':`<br><br>Gardé seulement sur cet appareil, comme tu l’as choisi : ${[oui('sante')?'':'Sport, Sommeil, Cuisine, cycle',oui('spi')?'':'Spiritualité'].filter(Boolean).join(' et ')}. Pour changer d’avis : Réglages > Mon compte.`))}
 const clos=S.v;
 let k=null;try{k=await unwrap(r.cle,pw)}catch(e){}
 if(k){S.k=b64(k);S.i=r.kid;delete S.v;delete S.n}
 else if((S.k&&S.i===r.kid)||(k=await sortir(r.kid))){if(k){S.k=k;S.i=r.kid}delete S.v;delete S.n;await rpc('sauv_cle',{kid:S.i,cle:await wrap(un64(S.k),pw)})} /* mot de passe changé, clé encore ici */
 else{delete S.k;delete S.i;S.v=1;S.n=await cle(pw)}
 if(clos&&!S.v)S.fu=1;keep();ranger();return choisir(S.r&&P.st().onb?r:{...r,o:await coller(r)})}
/* appareil vide : on remplit. Déjà relié à ce compte (S.r) : tout se réunit tout seul. Sinon, première fois ici avec d'autres données : on demande. */
async function choisir(x){if(!P.st().onb)return put(x);if(S.r){delete S.w;keep();fermer();await sync(1);P.maj(1);P.toast('Te revoilà en ligne');return}
 pend=x;delete S.w;S.cf={nom:x.nom,at:x.at};keep();voir('choix')}

/* ---------- écrans de connexion (par-dessus l'appli) ---------- */
let el=null,F={m:'',pw:''};
const mail=()=>`<label class="lab">E-mail<input id="cpM" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="120" value="${P.esc(F.m)}"></label>`;
const pass=(l,n)=>`<label class="lab">${l}<input id="cpP" type="password" autocomplete="${n?'new':'current'}-password" required minlength="${n?8:1}" maxlength="72"></label>`;
const chif=()=>`<label class="lab">Code reçu par e-mail<input id="cpC" inputmode="numeric" autocomplete="one-time-code" required maxlength="12" style="letter-spacing:.2em"></label>`;
const lien=(a,t)=>`<button type="button" class="btn ghost wide" data-cp="${a}" style="margin-top:8px">${t}</button>`;
const coche=(id,t,q)=>`<label class="row sm" style="gap:10px;justify-content:flex-start;align-items:flex-start;margin:12px 0"><input id="${id}" type="checkbox"${q?' required':''} style="width:22px;min-height:22px;flex:none"> <span>${t}</span></label>`;
/* un compte a déjà été ouvert sur cet appareil */
const connue=()=>!!(S.m||S.deja);
/* pour qui a choisi « déjà un compte » par erreur : l'e-mail tapé est gardé */
const creer=lien('new','Je n’ai pas encore de compte : le créer');
const SITE='dariuskargar-ops.github.io/primus',passe=`<button type="button" class="btn ghost wide" data-cp="passe" style="margin-top:8px">Continuer sans compte aujourd’hui</button>`;
const INFO=`<details class="nmore" style="margin-top:8px"><summary class="sm">Ce qui est gardé en ligne</summary><p class="mute sm">Ton e-mail et tes données Primus, en Europe (Francfort). Argent, Spiritualité et cycle sont verrouillés avant de partir : personne ne peut les lire, même pas Darius. Le reste (lecture, organisation, notes du jour…) sert seulement à te le rendre. Tes données de santé (sport, sommeil, cuisine avec poids et calories, cycle) et ta Spiritualité partent seulement si tu l’acceptes, et tu peux changer d’avis ici. Tout est effacé après 12 mois sans utiliser Primus, ou quand tu supprimes ton compte.</p></details>`;
const point=(t,x)=>`<li style="margin:0 0 14px"><b>${t}</b><br><span class="mute">${x}</span></li>`;
const E={
 mur:()=>S.deja?['Reconnecte-toi','Tu t’es déconnecté·e. Ta progression reste sur cet appareil.','','',`<button type="button" class="btn wide" data-cp="in">Me connecter</button>${lien('new','Créer un autre compte')}`]:[P.st().onb?'Crée ton compte avec ton e-mail':'Bienvenue sur Primus',P.st().onb?'<b style="color:var(--ink)">Même si tu utilises déjà Primus, tu n’as pas encore de compte.</b> C’est nouveau : tout le monde doit en créer un, une seule fois. Tu ne perds rien, ta progression reste là.':'Une note sur 100, chaque jour, sur ce qui compte pour toi : sport, argent, sommeil, lecture… Tu vois si tu avances.',P.st().onb?`<ul style="margin:0;padding:0;list-style:none">${point('Ta progression te suit','Nouveau téléphone, ou téléphone perdu : tu te connectes et tu retrouves ta progression.')}${point('Ça marche aussi sur ordinateur',`Ouvre ${SITE} sur ton Mac ou ton PC, avec le même compte.`)}${point('Il te faut juste ton adresse e-mail','Choisis un mot de passe. Tu reçois un code par e-mail, tu l’écris ici, et c’est fini.')}</ul>`:`<ol style="margin:0;padding:0 0 0 22px">${point('Crée ton compte','Ton e-mail et un mot de passe. Il garde ta progression si tu changes de téléphone.')}${point('Choisis tes piliers','Les sujets que tu veux tenir chaque jour. 3 suffisent.')}${point('Gagne tes premiers points','Une première action facile, tout de suite.')}</ol>`,'',`<button type="button" class="btn wide" data-cp="new">Créer mon compte avec mon e-mail</button>${lien('in','J’ai déjà créé mon compte')}${INFO}`],
 new:()=>['Crée ton compte','Change de téléphone ou passe sur ordinateur&nbsp;: tu retrouves tout.',mail()+pass('Mot de passe (8 caractères minimum)',1)+coche('cpA','J’accepte que Primus garde mes données en ligne, y compris Argent, qui est verrouillé.',1)+coche('cpH','<b>Facultatif.</b> J’accepte aussi pour mes données de santé : sport, sommeil, cuisine (poids, calories) et cycle, qui est verrouillé. Sans cette case, tu ne les retrouveras pas en changeant de téléphone.')+coche('cpS','<b>Facultatif.</b> J’accepte aussi pour Spiritualité, qui est verrouillé. Sans cette case, tu ne le retrouveras pas en changeant de téléphone.'),'Créer mon compte',lien('in','J’ai déjà créé mon compte')+INFO],
 in:()=>['Connecte-toi',connue()?'':'Seulement si tu as déjà créé ton compte avec ton e-mail et reçu un code. <b style="color:var(--ink)">Utiliser Primus avant ne suffit pas : dans ce cas, crée ton compte.</b>',mail()+pass('Mot de passe'),'Me connecter',(connue()?S.m?'':lien('new','Créer un compte'):creer)+lien('oubli','Mot de passe oublié')],
 code:()=>['Vérifie tes e-mails',`Un code part à ${P.esc(F.m)}. Regarde aussi dans les indésirables.`,chif()+(F.pw?'':pass('Ton mot de passe (8 caractères minimum)',1)),'Valider',lien('aide','Je n’ai rien reçu')],
 aide:()=>['Tu n’as rien reçu ?',`Le code part à <b style="overflow-wrap:anywhere">${P.esc(F.m)}</b>. Il peut mettre quelques minutes. Regarde dans les indésirables, et vérifie que l’adresse est bonne.`,'','',lien('renvoi','Renvoyer un code')+lien('new','Changer d’adresse')+lien('code','J’ai mon code')+(ferme()?passe:'')],
 oubli:()=>['Mot de passe oublié','Tu reçois un code pour en choisir un nouveau.',mail(),'Recevoir un code',lien('in','Retour')],
 reset:()=>['Choisis un nouveau mot de passe',`Si un compte existe avec ${P.esc(F.m)}, un code vient de partir. Regarde aussi dans les indésirables.`,chif()+pass('Nouveau mot de passe (8 caractères minimum)',1),'Enregistrer',lien('oubli','Renvoyer un code')+(connue()?'':`<p class="mute sm" style="margin:16px 0 0">Aucun code reçu ? Tu n’as sans doute pas encore de compte.</p>${creer}`)],
 choix:()=>['Quelles données garder ?',`Ton compte contient une sauvegarde (${P.esc(pend.nom||'autre appareil')}, ${quand(pend.at)}). Cet appareil a aussi les siennes.`,'','',`<button type="button" class="btn wide" data-cp="la">Celles de mon compte</button>${lien('ici','Celles de cet appareil')}<p class="mute sm" style="margin-top:12px">Si tu as commencé sur l’ancien téléphone, choisis « mon compte ».</p>`],
 dit:()=>[F.t,F.x,'','',`<button type="button" class="btn wide" data-cp="x" style="margin-top:8px">Continuer</button>`]};
/* le mur : sans compte, l'appli reste fermée. Personne ne doit rester coincé dehors : sans réseau il ne s'affiche pas,
   et si le service est en panne ou si l'e-mail n'arrive pas, on peut continuer 24 h sans compte. */
const ferme=()=>!!P.oblige&&!S.m&&!(S.pl>Date.now());
const panne=e=>!e.txt&&(!e.status||e.status>=500||e.status===429||e.code==='email_address_not_authorized'||e.code==='signup_disabled');
function mur(){if(!ferme()||el||navigator.onLine===false)return;if(S.att){F.m=S.att.m;F.sa=S.att.sa;voir('code')}else voir('mur')}
function voir(w,msg,bon){F.w=w;if(!el){el=document.createElement('div');el.id='compte';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.style.cssText='position:fixed;inset:0;z-index:65;background:var(--bg);overflow-y:auto;display:flex';document.body.append(el);
  el.addEventListener('submit',e=>{e.preventDefault();envoi()});el.addEventListener('click',e=>{const b=e.target.closest('[data-cp]');if(b&&!F.on)clic(b.dataset.cp)})}
 const [t,x,ch,ok,bas]=E[w]();
 el.innerHTML=`<div style="width:100%;max-width:440px;margin:${innerWidth>=900?'auto':'0 auto'};padding:calc(env(safe-area-inset-top) + 24px) 22px 40px">${w==='choix'||w==='dit'||ferme()?w==='mur'?'<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><use href="#logo"/></svg>':'<div style="height:40px"></div>':`<div style="display:flex;justify-content:flex-end"><button type="button" class="ib" data-cp="x" aria-label="Fermer">✕</button></div>`}<h1 id="cpT" style="margin:12px 0 8px">${t}</h1>${x?`<p class="mute">${x}</p>`:''}<form style="margin-top:16px">${ch}<p id="cpE" role="alert" class="sm" style="color:var(--${bon?'good':'bad'});min-height:20px;margin:8px 0">${msg||''}</p>${ok?`<button class="btn wide" type="submit">${ok}</button>`:''}</form><div id="cpB"></div>${bas}${ferme()&&(w==='new'||w==='in')?lien('mur','Retour'):''}</div>`;
 el.setAttribute('aria-labelledby','cpT');el.scrollTop=0}
function fermer(){if(el)el.remove();el=null;F={m:F.m,pw:'',sa:F.sa}}
const dit=(t,x)=>{F.t=t;F.x=x;voir('dit');P.maj(1)};
const val=i=>{const x=el&&el.querySelector('#'+i);return x?x.value:''};
/* après une erreur : une porte de sortie, si l'écran n'en a pas déjà une */
function sortie(p){if(!el.querySelector('[data-cp=x],[data-cp=passe]')&&(p||!ferme()))el.querySelector('#cpB').innerHTML=ferme()?passe:lien('x','Fermer')}
async function faire(f){if(F.on)return;if(navigator.onLine===false){el.querySelector('#cpE').textContent=NET;sortie(1);return}
 F.on=1;const b=el.querySelector('[type=submit]'),t=b&&b.textContent;if(b){b.disabled=true;b.textContent='Un instant…'}el.querySelector('#cpE').textContent='';
 try{await f()}catch(e){if(S.w){/* connexion faite mais données pas lues : on n'envoie rien, il suffit de se reconnecter */S.out=1;delete S.w;keep()}
  const z=el&&el.querySelector('#cpE');if(z)z.textContent=F.w==='in'&&!connue()&&e.code==='invalid_credentials'?'Pas de compte avec cet e-mail, ou mauvais mot de passe. Si tu n’as jamais reçu de code par e-mail de Primus, tu n’as pas encore de compte : crée-le juste en dessous.':why(e);if(z)sortie(panne(e))}
 F.on=0;if(b&&b.isConnected){b.disabled=false;b.textContent=t}}
function envoi(){const w=F.w;if(el.querySelector('#cpM'))F.m=val('cpM').trim().toLowerCase();if(el.querySelector('#cpP'))F.pw=val('cpP');const c=val('cpC').replace(/\s/g,'');
 faire(async()=>{
 if(w==='new'){F.sa={m:F.m,sante:el.querySelector('#cpH').checked,spi:el.querySelector('#cpS').checked};const j=await auth('signup',{email:F.m,password:F.pw});if(j.access_token)return entrer(j,F.pw);
  if(j.identities&&!j.identities.length)return voir('in',MSG.user_already_exists);S.att={m:F.m,sa:F.sa};keep();return voir('code')}
 if(w==='in'){let j;try{j=await auth('token?grant_type=password',{email:F.m,password:F.pw})}catch(e){if(e.code!=='email_not_confirmed')throw e;await auth('resend',{type:'signup',email:F.m});S.att={m:F.m,sa:F.sa&&F.sa.m===F.m?F.sa:0};keep();return voir('code')}return entrer(j,F.pw)}
 if(w==='oubli'){await auth('recover',{email:F.m});return voir('reset')}
 if(w==='code'||w==='reset'){/* inscription refaite avant le code : Supabase garde le premier mot de passe, on enregistre donc celui d'ici.
   le code ne sert qu'une fois : si le mot de passe est refusé ensuite, on garde la connexion ouverte */
  if(!F.j||F.jm!==F.m){F.j=await auth('verify',{type:w==='code'?'signup':'recovery',email:F.m,token:c});F.jm=F.m}
  try{await auth('user',{password:F.pw},F.j.access_token,'PUT')}catch(e){if(e.code!=='same_password')throw e}
  const j=F.j;F.j=null;return entrer(j,F.pw)}})}
function clic(a){if(a==='x'){fermer();P.maj(1)}
 else if(a==='passe'){S.pl=Date.now()+864e5;keep();fermer();P.maj(1);P.toast('D’accord. On te le redemande demain.')}
 else if(a==='renvoi')faire(async()=>{await auth('resend',{type:'signup',email:F.m});voir('code','Un nouveau code est parti.',1)});
 else if(a==='la'){const x=pend;pend=null;put(x)}
 else if(a==='ici')faire(async()=>{const r=await push({now:1,force:1});if(r!=='ok')throw dire(KO);pend=null;dit('C’est fait','Ton compte garde maintenant les données de cet appareil.')});
 else{const m=val('cpM');if(m)F.m=m.trim();voir(a)}}

/* ---------- Réglages > Compte, et accueil ---------- */
const btn=(a,t,c,m)=>`<button class="btn ${c||''}" data-act="${a}"${m?` style="margin-top:${m}px"`:''}>${t}</button>`;
const conflit=()=>`<h3 style="margin-top:8px">Deux versions de tes données</h3><p class="mute sm">Une version plus récente vient d’un autre appareil (${P.esc(S.cf.nom||'inconnu')}, ${quand(S.cf.at)}). Laquelle veux-tu garder ?</p><div class="acts" style="margin-top:10px">${btn('sauvLa','Garder l’autre','sm')}${btn('sauvIci','Garder celle d’ici','sm ghost')}</div>`;
const dehors=()=>`<h3 style="margin-top:8px">Reconnecte-toi</h3><p class="mute sm">Tes données restent sur cet appareil, mais elles ne sont plus sauvegardées en ligne.</p>${btn('sauvIn','Me reconnecter','wide',10)}`;
const ligne=(g,a,t,x)=>`<div class="row" style="margin-top:12px;gap:10px"><p class="sm" style="margin:0"><b>${t}</b><br><span class="mute">${oui(g)?'Sauvegardé en ligne.':'Seulement ici : perdu si tu changes de téléphone.'} ${x}</span></p>${btn(a,oui(g)?arm===a?'Sûr ?':'Retirer':'Sauvegarder aussi','sm ghost')}</div>`;
function box(){
 if(!S.m)return `<p class="mute sm" style="margin-top:8px">Change de téléphone ou passe sur ordinateur&nbsp;: tu retrouves tout.</p>${btn('sauvNew','Créer mon compte','wide',10)}${btn('sauvIn','J’ai déjà créé mon compte','wide ghost',8)}${INFO}`;
 const tete=`<p class="sm" style="margin-top:8px;overflow-wrap:anywhere"><b>${P.esc(S.m)}</b></p>`;
 if(S.out)return tete+dehors();if(S.cf)return tete+conflit();
 if(pend)return `${tete}<p class="sm" style="margin-top:8px">Version d’avant : ${quand(pend.at)}. Elle remplacera ce qu’il y a sur cet appareil.</p><div class="acts" style="margin-top:10px">${btn('sauvPend','Remplacer','sm')}${btn('sauvNon','Annuler','sm ghost')}</div>`;
 return `${tete}<p class="sm">${S.at?'✓ Sauvegardé '+quand(S.at)+'.':'Sauvegarde en attente du réseau.'} Tes appareils connectés se mettent à jour tout seuls.</p>${err?'<p class="mute sm">Le dernier envoi n’a pas marché. Primus réessaie tout seul.</p>':''}
${S.v?`<h3 style="margin-top:14px">Argent, Spiritualité et cycle sont fermés</h3><p class="mute sm">Ton mot de passe a changé. Sur l’appareil où ils sont encore : Autres options, puis « Mon mot de passe a changé ». Ensuite, touche « Rouvrir » ici. Tu n’as plus cet appareil ? Repars de zéro pour ces trois sujets.</p><div class="acts" style="margin-top:8px">${btn('sauvIn','Rouvrir','sm')}${btn('sauvZero',arm==='zero'?'Sûr ? Les anciens seront perdus':'Repartir de zéro','sm ghost')}</div>`:''}
${ligne('sante','sauvSante','Données de santé','Sport, sommeil, cuisine et cycle.')}${ligne('spi','sauvSpi','Spiritualité','Personne ne peut le lire.')}
<details class="nmore" style="margin-top:8px"><summary class="sm">Autres options</summary><div class="acts" style="margin-top:8px">${btn('sauvNow','Sauvegarder maintenant','sm ghost')}${btn('sauvOld','Revenir à la version d’avant','sm ghost')}</div><div class="acts" style="margin-top:8px">${btn('sauvMdp','Changer de mot de passe','sm ghost')}${btn('sauvIn','Mon mot de passe a changé','sm ghost')}</div>${btn('sauvBye','Me déconnecter','sm ghost wide',8)}</details>${INFO}${btn('sauvDel',arm==='del'?'Sûr ? Tout sera effacé en ligne pour toujours':'Supprimer mon compte','danger wide sm',12)}<p class="mute sm" style="margin-top:6px">Efface ton e-mail, ton mot de passe et ta sauvegarde en ligne. Tes données restent sur cet appareil${P.oblige?', mais Primus te redemandera un compte pour continuer':''}.${P.st().soc&&P.st().soc.key?' Ton profil Amis se supprime à part, dans l’onglet Amis.':''}</p>`}
/* sur l'accueil : seulement s'il y a quelque chose à faire */
const home=()=>S.m&&!S.w&&(S.out||S.cf)?`<section class="card" style="border-color:var(--acc)">${S.out?dehors():conflit()}</section>`:'';
const offer=()=>S.m?'':`<section class="card"><h3>Mets tes données à l’abri</h3><p class="mute sm">Avec un compte, tu retrouves tout si tu changes de téléphone.</p><div class="acts" style="margin-top:10px">${btn('sauvNew','Créer mon compte','sm')}${btn('bkLater','Plus tard','ghost sm')}</div></section>`;

document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-act^=sauv]');if(!b||b.disabled)return;const a=b.dataset.act;
 if(!['sauvDel','sauvZero','sauvSante','sauvSpi'].includes(a))arm=false;
 const net=q=>{if(navigator.onLine===false){P.toast(NET);return false}if(busy&&!q){P.toast('Un instant, un envoi est en cours');return false}return true};
 switch(a){
 case 'sauvNew':voir('new');break;
 case 'sauvIn':F.m=S.m||F.m;voir('in');break;
 case 'sauvMdp':F.m=S.m;voir('oubli');break;
 case 'sauvNow':{if(!net(1))break;b.disabled=true;const r=await sync(1);P.maj(1);P.toast(r==='ok'?'Sauvegardé':r==='conflit'?'Choisis d’abord quelle version garder':r==='out'?'Reconnecte-toi d’abord':KO);break}
 case 'sauvLa':case 'sauvOld':{if(!net())break;b.disabled=true;busy=true;try{const r=await rpc('sauv_get',{ancienne:a==='sauvOld'});
   if(!r)P.toast(a==='sauvOld'?'Pas encore de version d’avant':'Il n’y a plus de sauvegarde en ligne');
   else if(a==='sauvLa'&&!S.v&&r.kid!==S.i){S.out=1;keep()}
   else{const x={...r,o:await coller(r,1)};if(a==='sauvLa')put(x);else pend=x}}catch(er){P.toast(why(er))}busy=false;P.maj(1);break}
 case 'sauvIci':{if(!net())break;b.disabled=true;try{/* un accord a pu être retiré sur l'autre appareil */const o=await rpc('sauv_get',{ancienne:false});if(o)adopter(JSON.parse(o.d).accords)}catch(er){P.toast(why(er));P.maj(1);break}const r=await push({now:1,force:1});P.maj(1);P.toast(r==='ok'?'C’est fait : la version d’ici est gardée':r==='out'?'Reconnecte-toi d’abord':KO);break}
 case 'sauvSante':case 'sauvSpi':{const g=a==='sauvSpi'?'spi':'sante',ok=!oui(g);if(!ok&&arm!==a){arm=a;P.maj(1);break}arm=false;if(!net(1))break;b.disabled=true;accord(g,ok);const r=await sync(0,{now:1});P.maj(1);
  P.toast(r==='ok'?ok?'C’est sauvegardé en ligne':S.v?'Effacé en ligne. Ce qui est verrouillé y reste, illisible, jusqu’à « Repartir de zéro »':'C’est effacé en ligne':r==='conflit'?'Choisis d’abord quelle version garder':'C’est noté : ce sera fait dès que le réseau le permet');break}
 case 'sauvPend':{const x=pend;pend=null;if(x)put(x);break}
 case 'sauvNon':pend=null;P.maj(1);break;
 case 'sauvZero':{if(arm!=='zero'){arm='zero';P.maj(1);break}arm=false;if(!net()||!S.n)break;b.disabled=true;const n=S.n;S.k=n.k;S.i=n.i;S.nc=n.c;S.ou=Date.now();const r=await sync(0,{now:1});if(r==='ok'){delete S.v;delete S.n;keep();P.toast('C’est reparti : ces trois sujets sont de nouveau sauvegardés')}else{delete S.k;delete S.i;delete S.nc;keep();if(r!=='conflit')P.toast(KO)}P.maj(1);break}
 case 'sauvBye':{if(!net(1))break;b.disabled=true;const r=await sync(0);if(r==='err'||r==='pleine'){P.toast('Dernière sauvegarde impossible. Réessaie dans un moment.');P.maj(1);break}
  try{await auth('logout?scope=local',{},await token())}catch(er){}unlink();S.deja=1;keep();P.maj(1);P.toast('Tu n’es plus connecté·e. Tes données restent ici.');mur();break}
 case 'sauvDel':{if(arm!=='del'){arm='del';P.maj(1);break}arm=false;if(!net())break;b.disabled=true;busy=true;try{await rpc('compte_suppr',{});if(window.COFFRE&&S.i)Promise.resolve(window.COFFRE.del(S.i)).catch(()=>{});unlink();P.toast('Ton compte est supprimé');mur()}catch(er){P.toast(er.out?'Reconnecte-toi d’abord':KO)}busy=false;P.maj(1);break}}});

window.SAUV={box,home,offer,touche,on:()=>!!S.m,unlink:()=>{unlink();setTimeout(mur,300)},login:()=>voir('in')};
if(S.w){S.w=0;S.out=1;keep()} /* connexion interrompue avant la fin : on redemande, sans rien envoyer */
/* chaque minute tant que quelqu'un se sert de Primus : on lit le compte. Sinon on ne fait qu'envoyer ce qui attend. */
let vu=Date.now();setInterval(()=>{if(!document.hidden){auto(Date.now()-vu<300000);mur()}},60000);
setInterval(()=>{if(du&&!document.hidden&&!doigt&&P.libre()){du=false;auto(1)}},3000);
/* Primus ouvert dans deux onglets : celui qu'on retrouve se recharge, pour ne pas écraser ce que l'autre a noté */
window.addEventListener('storage',e=>{if(e.key==='primus-test-v2'&&!document.hasFocus())vieux=true});
const retour=()=>{if(document.hidden)return;if(vieux){if(P.libre())location.reload();return}vu=Date.now();auto(vu-lu>5000);mur()};
document.addEventListener('visibilitychange',()=>{if(document.hidden)auto();else retour()});
window.addEventListener('focus',retour);window.addEventListener('online',retour);
for(const t of ['pointerdown','pointermove','keydown'])document.addEventListener(t,()=>{const v=vu;vu=Date.now();if(vu-v>60000&&vu-lu>20000)auto(1)},{passive:true,capture:true});
document.addEventListener('pointerdown',()=>{doigt=true},true);for(const t of ['pointerup','pointercancel'])document.addEventListener(t,()=>{doigt=false},true);
setTimeout(()=>auto(1),1500);
P.maj();mur();
})();
