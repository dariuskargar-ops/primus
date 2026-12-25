/* Lire des livres entiers dans Primus (onglet Lecture).
   Chargé seulement quand l'onglet Lecture s'ouvre (voir lLire() dans index.html). Un livre se télécharge quand on l'ouvre.
   Tout vit dans des « shadow roots » : ces styles ne touchent pas l'appli, et l'appli ne touche pas au texte des livres.
   window.LIRE = le pont avec l'appli : { lect(), save(), render(), day(), son(id, détail), toast(msg), pause(), shelf(), finish(), retirer(livre), wake() }
   Données, dans st.lect.lire : pos = où on en est dans chaque livre (en signes), fs/ton/font = réglages, r/ms = reste de page et de minute. */
(()=>{'use strict';
const A=window.LIRE,CAT=window.LIVRES_CAT,ART=window.LIVRES_ART;
const V=1; /* à augmenter si le texte d'un livre change : les téléphones le retéléchargent */
const SPP=1500; /* 1 500 signes = une page de livre de poche */
const VMAX=50;  /* anti-triche : au plus 50 signes par seconde (2 fois une lecture normale) comptent */
/* les envies de lecture */
const G=[['amour','Amour'],['theatre','Théâtre'],['frisson','Frissons'],['polar','Crimes et enquêtes'],['aventure','Aventure'],['sf','Science-fiction'],['roman','Grands romans'],['rire','Rire'],['idees','Réfléchir'],['court','Vite lus']];
const COURT=180*SPP,dans=(b,g)=>g==='court'?b.n<=COURT:b.g===g;

const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
const IC={x:'M18 6 6 18M6 6l12 12',toc:'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',loupe:'m21 21-4.300-4.300M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0z',fl:'m9 18 6-6-6-6',ret:'m15 18-6-6 6-6'};
const ic=n=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n]}"/></svg>`;
const by=s=>CAT.find(b=>b.s===s),pages=n=>Math.max(1,Math.round(n/SPP)),dur=m=>m<60?m+' min':Math.round(m/60)+' h';
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const R=()=>{const L=A.lect(),r=L.lire||(L.lire={});r.pos=r.pos||{};r.fs=r.fs||19;r.ton=r.ton||'papier';r.font=r.font||'Literata';return r};
const cover=b=>{const [bg,ink,art]=ART[b.s];return `<span class="cv" style="--cb:${bg};--ci:${ink}"><svg viewBox="0 0 120 180" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${art}</svg><p><b class="${b.t.length>34?'xl':b.t.length>21||/\S{11}/.test(b.t)?'l':''}">${esc(b.t)}</b><i>${esc(b.a)}</i></p></span>`};
const encours=()=>{const b=A.lect().book;return b&&b.s?by(b.s):null};
const ou=b=>{const p=R().pos[b.s];return p?`Page ${Math.min(pages(b.n),Math.floor(p/SPP)+1)} sur ${pages(b.n)}`:''};
const vign=b=>`<button class="vg" data-fiche="${b.s}" aria-label="${esc(b.t)}, ${esc(b.a)}">${cover(b)}<span class="m">${R().pos[b.s]?Math.max(1,Math.round(100*R().pos[b.s]/b.n))+' % lu':dur(pages(b.n))}</span></button>`;

const CSS=`:host{all:initial;display:block;font:16px/1.5 Inter,system-ui,sans-serif;color:var(--ink);--sat:env(safe-area-inset-top,0px);--sab:env(safe-area-inset-bottom,0px);-webkit-text-size-adjust:100%}
*{box-sizing:border-box;min-width:0;-webkit-tap-highlight-color:transparent}
button,input{font:inherit;color:inherit}button{background:none;border:0;padding:0;margin:0;cursor:pointer;text-align:inherit;touch-action:manipulation;-webkit-user-select:none;user-select:none}
:focus-visible{outline:2px solid var(--acc);outline-offset:3px}
h2,h3,p,dl,dd{margin:0}h2,h3{font-family:Archivo,sans-serif;font-weight:800;letter-spacing:-.02em;line-height:1.08}
.m{color:var(--mute)}.s{font-size:14px}[hidden]{display:none!important}
.btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:50px;padding:0 22px;border-radius:14px;background:var(--acc2);color:var(--btxt,#fff);font-weight:600;text-align:center}
.btn.g{background:var(--card);color:var(--ink);box-shadow:0 0 0 1px var(--line) inset}
svg.i{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.ib{width:44px;height:44px;display:grid;place-items:center;border-radius:12px}
.cv{text-align:left;position:relative;display:block;aspect-ratio:2/3;border-radius:3px 7px 7px 3px;overflow:hidden;container-type:inline-size;box-shadow:0 1px 0 rgba(255,255,255,.18) inset,0 10px 24px rgba(0,0,0,.45);color:var(--ci,#fff);background:var(--cb,#222)}
.cv svg{position:absolute;inset:0;width:100%;height:100%}
.cv p{position:absolute;left:9%;right:7%;top:6%;margin:0}.cv b{display:block;font:800 16px/1 Archivo,sans-serif;font-size:13.5cqw;line-height:1;font-family:Archivo,sans-serif;letter-spacing:-.03em;text-wrap:balance;overflow-wrap:break-word}
.cv b.l{font-size:11cqw}.cv b.xl{font-size:9cqw}
.cv i{display:block;margin-top:3.5%;font:600 8px/1.2 Inter,sans-serif;font-size:6.3cqw}
.cv::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(255,255,255,.16),rgba(0,0,0,.22) 3%,rgba(255,255,255,.07) 5.5%,transparent 10%)}
.row{display:flex;gap:14px;overflow-x:auto;padding:4px 0 10px;scrollbar-width:none;overscroll-behavior-x:contain}.row::-webkit-scrollbar,.chips::-webkit-scrollbar{display:none}
.vg{display:block}.row .vg{flex:0 0 112px}.vg .m{display:block;margin-top:8px;font-size:13px}
.chips{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding:3px 0}
.chips button{flex:none;min-height:44px;padding:0 15px;border-radius:12px;background:var(--card);box-shadow:0 0 0 1px var(--line) inset;color:var(--mute);font-size:14.5px;font-weight:500}.chips .on{background:var(--acc2);color:var(--btxt,#fff);font-weight:600}`;

/* ---------- dans l'onglet Lecture : le livre en cours, ou les livres selon l'envie ---------- */
let envie='amour',defil=0;
class Livres extends HTMLElement{
  connectedCallback(){if(this.shadowRoot)return;const r=this.attachShadow({mode:'open'}),b=encours();
    r.innerHTML=`<style>${CSS}
.hero{position:relative;padding:26px 20px 22px;margin-bottom:22px;border-radius:22px;display:grid;justify-items:center;text-align:center;overflow:hidden;background:var(--card)}
.hero::before{content:"";position:absolute;inset:0;background:var(--hb);opacity:.55;clip-path:polygon(0 0,100% 0,100% 50%,50% 74%,0 50%)}
.hero>*{position:relative}.hero .cv{width:min(46vw,180px)}.hero p.m{margin:16px 0 14px}
h2{font-size:26px}.sub{margin:4px 0 12px}.chips{margin-bottom:12px}.bas{margin:8px 0 26px}</style>
${b?`<section class="hero" style="--hb:${ART[b.s][0]}"><button data-lire="${b.s}" aria-label="Reprendre ${esc(b.t)}">${cover(b)}</button><p class="m">${ou(b)||dur(pages(b.n))+' de lecture'}</p><button class="btn" data-lire="${b.s}">Reprendre</button></section>`:''}
<h2>Qu’est-ce que tu veux lire ?</h2><p class="m s sub">100 livres entiers, gratuits, à lire ici.</p>
<div class="chips" role="group" aria-label="Envie">${G.map(([k,n])=>`<button data-g="${k}" class="${k===envie?'on':''}" aria-pressed="${k===envie}">${n}</button>`).join('')}</div>
<div class="row"></div><div class="bas"><button class="btn g" data-tous>Voir les 100 livres</button></div>`;
    this.liste();const w=r.querySelector('.row');w.scrollLeft=defil;w.onscroll=()=>{defil=w.scrollLeft};
    const c=r.querySelector('.chips'),o=c.querySelector('.on');c.scrollLeft=o.offsetLeft-c.offsetLeft-60;
    r.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;const d=t.dataset;
      if(d.g){envie=d.g;defil=0;A.son('bouton');c.querySelectorAll('button').forEach(x=>{const on=x===t;x.className=on?'on':'';x.setAttribute('aria-pressed',on)});this.liste();w.scrollLeft=0}
      else if(d.lire)ouvrir(d.lire);else if(d.fiche)fiche(by(d.fiche));else if('tous'in d)biblio()})}
  liste(){this.shadowRoot.querySelector('.row').innerHTML=CAT.filter(b=>dans(b,envie)).map(vign).join('')}
}

/* ---------- l'écran par-dessus l'appli : bibliothèque, fiche, lecteur ---------- */
let H,$;
function hote(){if(H)return;H=document.createElement('div');H.id='lire';H.setAttribute('data-user','');H.style.cssText='position:fixed;inset:0;z-index:45;display:none';document.body.append(H);
const r=H.attachShadow({mode:'open'});r.innerHTML=`<style>${CSS}
:host{color-scheme:dark}
#cadre{position:absolute;inset:0;overflow:hidden}
#bib{position:absolute;inset:0;background:var(--bg);overflow-y:auto;overscroll-behavior:contain}#bib>div{max-width:560px;margin:auto;padding:calc(10px + var(--sat)) 20px calc(40px + var(--sab))}
.top{display:flex;align-items:center;justify-content:space-between;margin:0 -10px 12px 0}.top h2{font-size:28px}
.find{display:flex;align-items:center;gap:10px;background:var(--card);border-radius:14px;padding:0 14px;color:var(--mute);box-shadow:0 0 0 1px var(--line) inset}.find input{flex:1;height:48px;background:none;border:0;outline:0;color:var(--ink);font-size:16px;-webkit-appearance:none}.find:focus-within{outline:2px solid var(--acc)}
#bib .chips{margin:12px -20px 6px;padding:3px 20px}#bib .row{margin:0 -20px;padding:4px 20px 12px}
.ray{content-visibility:auto;contain-intrinsic-size:auto 268px;margin:0 -20px;padding:0 20px}.ray h3{font-size:21px}.ray .tt{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:44px;margin-top:14px}.ray .tt span{display:flex;align-items:center;font-size:14px}
.gr{display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:20px 14px;padding-top:12px}
details{margin-top:26px;border-top:1px solid var(--line);padding-top:14px}summary{cursor:pointer;color:var(--mute);min-height:44px}details p{margin:0 0 10px}
.veil{position:absolute;inset:0;background:rgba(0,0,0,.6);z-index:21}
.sheet{position:absolute;inset:auto 0 0;z-index:22;max-width:560px;margin:auto;background:var(--card);color:var(--ink);border-radius:22px 22px 0 0;padding:22px 20px calc(22px + var(--sab));max-height:86%;overflow:auto;overscroll-behavior:contain;animation:up .28s cubic-bezier(.2,.8,.3,1)}
@keyframes up{from{transform:translateY(60%)}}
.sheet .h{display:grid;grid-template-columns:112px 1fr;gap:18px;align-items:end}.sheet h2{font-size:23px;margin-bottom:6px}
.sheet dl{display:flex;gap:34px;margin:18px 0}.sheet dt{font:800 24px/1.1 Archivo,sans-serif}.sheet dd{font-size:13px;color:var(--mute)}
.sheet .btn{margin-top:14px}
/* lecteur */
#rd{position:absolute;inset:0;overflow:hidden;padding-bottom:var(--sab);z-index:10;background:#0a0a0c;--pb:#f5f3ee;--pi:#1c1b1a;--pm:#76726b;user-select:none;-webkit-user-select:none}
#rd[data-ton=gris]{--pb:#c9cad0;--pi:#17181c;--pm:#565862}#rd[data-ton=nuit]{--pb:#17181d;--pi:#c6c8d2;--pm:#7d8092}
#st{position:absolute;inset:0;overflow:hidden;touch-action:none;cursor:grab}
.pg{position:absolute;inset:0;background:var(--pb);color:var(--pi);overflow:hidden;contain:strict}
.pg::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.2),rgba(0,0,0,.05) 3.5%,transparent 10%);pointer-events:none}
.pg header,.pg footer{position:absolute;left:28px;right:28px;font:500 12.5px/16px Inter,sans-serif;color:var(--pm);display:flex;justify-content:space-between;gap:16px}
.pg header{top:calc(18px + var(--sat))}.pg header span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pg footer{bottom:calc(16px + var(--sab))}
.tx{position:absolute;left:28px;right:28px;top:calc(52px + var(--sat));font-family:var(--rf,Literata),Georgia,serif;font-size:var(--fs);line-height:var(--lh);font-optical-sizing:auto;hyphens:auto;-webkit-hyphens:auto;text-align:justify;orphans:1;widows:1;overflow-wrap:break-word}
.tx p{text-indent:1.3em;orphans:1;widows:1}.tx p.c0,.tx .d+p{text-indent:0}.tx p.cut:not(.v){text-align-last:justify}
.tx p.v{text-indent:0;white-space:pre-line;text-align:left;padding-left:1.3em;font-style:italic}.tx p.d{text-align:center;text-indent:0}
.tx .hd{height:calc(var(--lh)*5);display:flex;flex-direction:column;justify-content:center;break-inside:avoid;text-align:left;hyphens:manual;-webkit-hyphens:manual}
.tx .hd h2{font:600 calc(var(--fs)*1.3)/calc(var(--lh)*.98) var(--rf,Literata),serif;letter-spacing:-.01em;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.tx .hd span{font:500 13px/1.4 Inter,sans-serif;color:var(--pm);margin-bottom:4px}
#ms{visibility:hidden;column-gap:40px;column-fill:auto;right:auto}
#under{z-index:1}#flat{z-index:2}#flap{z-index:3;transform-origin:0 0;will-change:transform,clip-path}#flat,#flap{position:absolute;inset:0}#under{position:absolute;inset:0}
#flap .pg .tx,#flap .pg header,#flap .pg footer{opacity:.07}#flap .pg::before{display:none}
.sh{position:absolute;left:0;top:0;height:300vh;margin-top:-150vh;transform-origin:0 50%;pointer-events:none}
#s1{z-index:1;background:linear-gradient(90deg,rgba(0,0,0,.42),rgba(0,0,0,.14) 35%,transparent)}
#s2{width:34px;background:linear-gradient(90deg,rgba(0,0,0,.3),rgba(0,0,0,.08) 45%,transparent)}
#s3{background:linear-gradient(90deg,rgba(0,0,0,.3),rgba(0,0,0,.1) 7%,rgba(255,255,255,.42) 20%,rgba(255,255,255,.12) 38%,rgba(0,0,0,.03) 70%,rgba(0,0,0,.12))}
[data-ton=nuit] #s3{background:linear-gradient(90deg,rgba(0,0,0,.5),rgba(0,0,0,.2) 7%,rgba(255,255,255,.12) 20%,rgba(255,255,255,.03) 45%,rgba(0,0,0,.2))}
#cover{position:absolute;inset:0;z-index:8;transform-origin:0 50%;backface-visibility:hidden}
#cover .cv{height:100%;width:100%;aspect-ratio:auto;border-radius:0;box-shadow:none}
.bar{position:absolute;left:0;right:0;z-index:9;background:#111216;color:#f2f3f7;--mute:#a9acbd;--acc:#8c97ff;display:flex;align-items:center;gap:4px;transition:transform .22s,visibility .22s;padding:8px}
.bar.t{top:0;padding-top:calc(8px + var(--sat))}.bar.b{bottom:0;padding:12px 20px calc(16px + var(--sab));display:block}
.bar strong{flex:1;text-align:center;font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.off.t{transform:translateY(-101%);visibility:hidden}.off.b{transform:translateY(101%);visibility:hidden}
input[type=range]{width:100%;height:36px;accent-color:var(--acc);margin:0;display:block}
.toc button{display:block;width:100%;padding:13px 0;border-bottom:1px solid var(--line);line-height:1.3}.toc .on{color:var(--acc)}
.opt{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:10px 0}.opt>div{display:flex;gap:8px}
.opt button{min-width:52px;min-height:46px;padding:0 13px;border-radius:12px;background:#2a2b34;text-align:center;font-weight:600;font-size:15px}.opt button{box-shadow:0 0 0 1px var(--line) inset}.opt .on{outline:2px solid var(--acc)}
.fin{display:grid;place-content:center;justify-items:center;text-align:center;height:100%;padding:36px;gap:16px}.fin h2{font-size:34px}.fin .cv{width:130px}
.tx p.w{text-indent:0;text-align:left;font:600 13px/var(--lh) Inter,sans-serif;letter-spacing:.01em;color:var(--pm);break-after:avoid}.tx p.w+p{text-indent:0}
.jeu .tx p.v{font-style:normal}
.tx p.sc{text-indent:0;text-align:center;font-weight:600;padding-top:var(--lh);break-after:avoid;hyphens:manual;-webkit-hyphens:manual}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.sr:focus{width:auto;height:auto;clip-path:none;z-index:20;background:#000;color:#fff;padding:12px;top:0}
@media(min-width:700px){#rd{max-width:480px;margin:auto}#cadre.lit{background:#060607}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}</style>
<div id="cadre"><div id="bib" hidden></div>
<section id="rd" hidden aria-label="Lecteur"><button class="sr" id="bp">Page précédente</button><button class="sr" id="bn">Page suivante</button>
<div id="st"><div id="under"></div><div class="sh" id="s1"></div><div id="flat"></div><div id="flap"></div></div><div class="tx" id="ms" lang="fr" aria-hidden="true"></div>
<div class="bar t off" id="bt"></div><div class="bar b off" id="bb"></div></section><div id="over"></div></div>`;
$=s=>r.querySelector(s);brancher(r)}
const montrer=()=>{hote();H.style.display='block';document.documentElement.style.overflow='hidden'};
/* referme ce qui n'a plus rien à montrer */
function fini(){if(!$('#bib').hidden||!$('#rd').hidden||$('#over').innerHTML)return;H.style.display='none';document.documentElement.style.overflow='';A.render();if(mis){A.toast('« '+mis+' » est en pause.');mis=null}}
const shut=()=>{$('#over').innerHTML='';fini()};
const sheet=h=>{montrer();$('#over').innerHTML=`<div class="veil" data-shut></div><div class="sheet" role="dialog" aria-modal="true">${h}</div>`};
function fiche(b){A.son('ouvre');const p=ou(b);sheet(`<div class="h">${cover(b)}<div><h2>${esc(b.t)}</h2><p class="m">${esc(b.a)}</p>${b.r?`<p class="m s">Traduction : ${esc(b.r)}</p>`:''}${b.o?`<p class="m s">${b.o==='choix'?'Une sélection de contes':'Paru sous le titre « '+esc(b.o)+' »'}</p>`:''}</div></div><p style="margin-top:18px">${esc(b.h)}</p><dl><div><dt>${dur(pages(b.n))}</dt><dd>de lecture</dd></div><div><dt>${pages(b.n)}</dt><dd>pages</dd></div></dl>${p?`<p class="m s">${p}</p>`:''}<button class="btn" data-lire="${b.s}">${p?'Reprendre':'Lire maintenant'}</button>${p||A.shelf().concat(A.lect().book||[]).some(x=>x.s===b.s)?`<button class="btn g" data-oter="${b.s}">Retirer de mes lectures</button>`:''}`)}

/* bibliothèque : un rayon par envie, une recherche */
const flat=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/’/g,"'").replace(/œ/g,'oe');
let filtre='';
function biblio(){A.son('ouvre');montrer();filtre='';const B=$('#bib');B.hidden=false;
B.innerHTML=`<div><div class="top"><h2>100 livres</h2><button class="ib" data-fermebib aria-label="Fermer">${ic('x')}</button></div>
<label class="find">${ic('loupe')}<input id="q" type="search" placeholder="Un titre, un auteur…" aria-label="Chercher un livre" autocomplete="off"></label>
<div class="chips" role="group" aria-label="Envie">${[['','Tous'],...G].map(([k,n])=>`<button data-f="${k}">${n}</button>`).join('')}</div><div id="ray"></div>
<details><summary>D’où viennent ces livres ?</summary><p class="s m">Leurs auteurs et leurs traducteurs sont morts depuis plus de 70 ans : ces textes appartiennent à tout le monde. Primus ne les vend pas.</p><p class="s m">Le texte est entier. Les préfaces et les notes ajoutées par les éditeurs ont été retirées, avec quelques préfaces d’auteur. Les couvertures sont dessinées pour Primus.</p><p class="s m">Ces livres datent parfois de plusieurs siècles : certains mots et certaines idées choquent aujourd’hui.</p></details></div>`;
rayons();B.scrollTop=0}
function rayons(){const q=flat($('#q').value.trim()),D=CAT.filter(b=>R().pos[b.s]);
$('#bib').querySelectorAll('[data-f]').forEach(x=>{const on=x.dataset.f===filtre;x.className=on?'on':'';x.setAttribute('aria-pressed',on)});
const ray=(t,L,k)=>`<section class="ray"><${k?`button data-f="${k}"`:'div'} class="tt"><h3>${t}</h3>${k?`<span class="m">${L.length}${ic('fl')}</span>`:''}</${k?'button':'div'}><div class="row">${L.map(vign).join('')}</div></section>`;
if(q||filtre){const L=CAT.filter(b=>(!filtre||dans(b,filtre))&&(!q||flat(b.t+' '+b.a+' '+(b.o||'')).includes(q)));
 $('#ray').innerHTML=L.length?`<div class="gr">${L.map(vign).join('')}</div>`:'<p class="m" style="padding:20px 0">Rien à ce nom. Essaie un autre titre.</p>'}
else $('#ray').innerHTML=(D.length?ray('Commencés',D):'')+G.map(([k,n])=>ray(n,CAT.filter(b=>dans(b,k)),k)).join('')}

/* ---------- mise en page : on mesure le texte une fois par chapitre, puis on découpe aux vraies fins de ligne ---------- */
let bk,C,cum,W,HH,LH,TW,TH,P={},cur,busy=false,drag=null,hi=0,vu=0,mis=null;
/* débuts de paragraphe : ~ vers ou lettre, @ personnage qui parle, # scène, * séparation ; _italique_ */
const nu=p=>p.replace(/^[~@#]/,''),runs=p=>nu(p).split('_').map((t,i)=>[t,i%2]).filter(x=>x[0]);
const plain=p=>runs(p).map(r=>r[0]).join('');
const CL={'~':'v','@':'w','#':'sc'};
function para(p,a,z,tag=''){if(p==='*')return `<p class="d"${tag}>◆</p>`;const T=plain(p),cut=z!=null&&z<T.length;if(a&&T[a]==='\n')a++;let o=0,h='';for(const [t,i] of runs(p)){const x=Math.max(0,a-o),y=Math.min(t.length,(z??1e9)-o);o+=t.length;if(y>x){const s=esc(t.slice(x,y));h+=i?`<em>${s}</em>`:s}}
if(cut&&/\p{L}/u.test(T[z-1])&&/\p{L}/u.test(T[z]))h+='-';
return `<p class="${a?'c0 ':''}${cut?'cut ':''}${CL[p[0]]||''}"${tag}>${h}</p>`}
const titre=c=>C[c].h||C[c].n;
/* un chapitre très long est coupé en plusieurs parties sans titre : tete = la partie qui porte le titre, bout = la fin du vrai chapitre */
const tete=c=>{while(c&&!titre(c))c--;return c},bout=c=>{for(c++;c<C.length&&!titre(c);c++);return c};
const head=c=>titre(c)?`<div class="hd">${C[c].n&&C[c].h?`<span>${esc(C[c].n)}</span>`:''}<h2>${esc(titre(c))}</h2></div>`:'';
function size(){const r=$('#st').getBoundingClientRect(),o=R(),rd=$('#rd');W=r.width;HH=r.height;LH=Math.round(o.fs*1.58);rd.style.setProperty('--fs',o.fs+'px');rd.style.setProperty('--lh',LH+'px');rd.style.setProperty('--rf',o.font);rd.dataset.ton=o.ton;rd.className=bk.g==='theatre'?'jeu':'';
const top=parseFloat(getComputedStyle($('#ms')).top);TW=Math.floor(W-56);TH=Math.floor((HH-top-46-(parseFloat(getComputedStyle(rd).paddingBottom)||0))/LH)*LH;P={}}
function paginate(c){if(P[c])return P[c];const ms=$('#ms');
ms.style.cssText=`width:${TW}px;height:${TH}px;column-width:${TW}px`;ms.innerHTML=head(c)+C[c].p.map((p,i)=>para(p,0,null,` data-i="${i}"`)).join('');
const x0=ms.getBoundingClientRect().left,step=TW+40,col=r=>Math.floor((r.left-x0+1)/step),g=document.createRange();
const br=[];let last=0;
for(const el of ms.querySelectorAll('p')){const i=+el.dataset.i,rs=el.getClientRects();if(!rs.length)continue;const a=col(rs[0]),z=col(rs[rs.length-1]);
 while(last<a){last++;br.push([i,0])}
 if(z>a){const N=[];let o=0;const w=document.createTreeWalker(el,4);while(w.nextNode()){N.push([w.currentNode,o]);o+=w.currentNode.length}
  const at=k=>{for(;k<o;k++){let j=N.length-1;while(N[j][1]>k)j--;const [n,b]=N[j];g.setStart(n,k-b);g.setEnd(n,k-b+1);const r=g.getClientRects();if(r.length&&r[r.length-1].width)return col(r[r.length-1])}return z};
  while(last<z){last++;let lo=br.length&&br[br.length-1][0]===i?br[br.length-1][1]:0,hi=o;while(lo<hi){const m=lo+hi>>1;at(m)>=last?hi=m:lo=m+1}br.push([i,lo])}}}
ms.innerHTML='';const s=[[0,0],...br],off=[0];C[c].p.forEach((p,i)=>off.push(off[i]+p.length));
return P[c]=s.map((a,k)=>({a,z:s[k+1]||[C[c].p.length,0],pos:cum[c]+off[a[0]]+a[1]}))}
const nxt=r=>r.c>=C.length?null:r.k+1<paginate(r.c).length?{c:r.c,k:r.k+1}:{c:r.c+1,k:0};
const prv=r=>r.k?{c:r.c,k:r.k-1}:r.c?{c:r.c-1,k:paginate(r.c-1).length-1}:null;
const posOf=r=>r.c>=C.length?bk.n:paginate(r.c)[r.k].pos;
function find(pos){let c=C.length-1;while(c&&cum[c]>pos)c--;const g=paginate(c);let k=g.length-1;while(k&&g[k].pos>pos)k--;return{c,k}}
const left=r=>Math.max(1,Math.round((cum[bout(r.c)]-posOf(r))/SPP));
function page(r){if(!r)return '';if(r.c>=C.length)return `<div class="pg"><div class="fin">${cover(bk)}<h2>Livre terminé</h2><p style="color:var(--pm)">Range-le sur ton étagère, et note en une phrase ce que tu en retiens.</p><button class="btn" data-ranger>Ranger ce livre</button></div></div>`;
const g=paginate(r.c)[r.k],p=C[r.c].p;let h=r.k?'':head(r.c);for(let i=g.a[0];i<=g.z[0]&&i<p.length;i++){if(i===g.z[0]&&!g.z[1])break;h+=para(p[i],i===g.a[0]?g.a[1]:0,i===g.z[0]?g.z[1]:null)}
return `<div class="pg"><header><span>${esc(r.k||!titre(r.c)?titre(tete(r.c))||bk.t:bk.t)}</span></header><div class="tx" lang="fr" style="height:${TH}px">${h}</div><footer><span>${Math.floor(g.pos/SPP)+1}</span><span>${dur(left(r))} avant ${bout(r.c)<C.length?'la fin du chapitre':'la fin'}</span></footer></div>`}

/* ---------- la page qui se tourne : pli géométrique, la page suit le doigt ---------- */
const clip=(M,n,sg)=>{const q=[[0,0],[W,0],[W,HH],[0,HH]],f=p=>sg*((p[0]-M[0])*n[0]+(p[1]-M[1])*n[1]),o=[];q.forEach((a,i)=>{const b=q[(i+1)%4],x=f(a),y=f(b);if(x>=0)o.push(a);if(x*y<0){const t=x/(x-y);o.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])}});return o.length>2?`polygon(${o.map(p=>p[0].toFixed(1)+'px '+p[1].toFixed(1)+'px').join()})`:'polygon(0 0,0 0,0 0)'};
/* E : le point du bord que l'on tient ; p : où il est maintenant */
function fold(E,p){for(let i=0;i<4;i++)for(const y of[0,HH]){const m=Math.hypot(E[0],E[1]-y),d=Math.hypot(p[0],p[1]-y);if(d>m)p=[p[0]*m/d,y+(p[1]-y)*m/d]} /* le papier ne s'étire pas et reste cousu à gauche */
const dx=E[0]-p[0],dy=E[1]-p[1],d=Math.hypot(dx,dy);if(d<1){$('#flat').style.clipPath='';$('#flap').style.visibility=$('#s1').style.visibility='hidden';return}
const n=[dx/d,dy/d],M=[(E[0]+p[0])/2,(E[1]+p[1])/2],k=M[0]*n[0]+M[1]*n[1],an=Math.atan2(n[1],n[0]);
$('#flat').style.clipPath=clip(M,n,-1);$('#flap').style.visibility=$('#s1').style.visibility='visible';$('#flap').style.clipPath=clip(M,n,1);
$('#flap').style.transform=`matrix(${1-2*n[0]*n[0]},${-2*n[0]*n[1]},${-2*n[0]*n[1]},${1-2*n[1]*n[1]},${2*k*n[0]},${2*k*n[1]})`;
const T=(x,y,a)=>`translate(${x}px,${y}px) rotate(${a}rad)`;
$('#s1').style.width=Math.min(110,d*.45)+'px';$('#s1').style.transform=T(M[0],M[1],an);
$('#s2').style.transform=T(p[0],p[1],Math.atan2(-2*n[0]*n[1],1-2*n[0]*n[0]));$('#s2').style.opacity=Math.min(1,d/90);
$('#s3').style.width=d/2+'px';$('#s3').style.transform=T(M[0],M[1],an)}
function rest(){const n=nxt(cur);$('#under').innerHTML=page(n);const h=page(cur);$('#flat').innerHTML=h+'<div class="sh" id="s2" style="opacity:0"></div>';$('#flap').innerHTML=h+'<div class="sh" id="s3"></div>';fold([W,HH],[W,HH])}
function load(dir){if(dir>0){rest();return nxt(cur)}const r=prv(cur);if(!r)return null;const h=page(r);$('#under').innerHTML=page(cur);$('#flat').innerHTML=h+'<div class="sh" id="s2"></div>';$('#flap').innerHTML=h+'<div class="sh" id="s3"></div>';return r}
const ease=t=>t<.5?2*t*t:1-(2-2*t)**2/2;
function glide(E,a,b,ms_,lift,done){const t0=performance.now();busy=true;const f=t=>{const u=Math.min(1,Math.max(0,(t-t0)/ms_)),e=ease(u);fold(E,[a[0]+(b[0]-a[0])*e,a[1]+(b[1]-a[1])*e+lift*Math.sin(Math.PI*e)]);u<1?requestAnimationFrame(f):(busy=false,done())};requestAnimationFrame(f)}
/* une page lue compte pour l'objectif du jour ; le livre devient « Mon livre en cours » dès la première page tournée */
function compte(de,a){const L=A.lect(),o=R(),t=Math.min(180,(performance.now()-vu)/1000),neuf=Math.min(a-Math.max(de,hi),3000);if(neuf<=0)return;hi=a;
o.r=(o.r||0)+Math.min(neuf,t*VMAX);o.ms=(o.ms||0)+Math.min(t,neuf/8);const d=A.day(),p=Math.floor(o.r/SPP),m=Math.floor(o.ms/60);
if(p){o.r-=p*SPP;L.log[d]=(L.log[d]||0)+p}if(m){o.ms-=m*60;L.mlog=L.mlog||{};L.mlog[d]=(L.mlog[d]||0)+m}}
function prendre(){const L=A.lect(),b=L.book;if(b&&b.s===bk.s)return;const S=A.shelf(),i=S.findIndex(x=>x.s===bk.s),x=i<0?null:S.splice(i,1)[0];
if(b&&S.length>=8){if(x)S.splice(i,0,x);return}
if(b){mis=b.t;A.pause()}L.book=x||{t:bk.t,a:bk.a,p:pages(bk.n),at:0,s:bk.s}}
function garde(){const o=R(),L=A.lect(),p=posOf(cur),b=L.book;o.pos[bk.s]=p;if(b&&b.s===bk.s)b.at=Math.min(b.p-1,Math.floor(p/SPP));vu=performance.now();A.save()}
function arrive(r){const de=posOf(cur),a=posOf(r);cur=r;if(a>de){prendre();compte(de,a)}garde();rest();bars()}
function turn(dir){if(busy||drag)return;const r=load(dir);if(!r)return;hide();A.son('page');if(calm)return arrive(r);
const E=[W,HH*.86],o=[-W,HH*.86];dir>0?glide(E,E,o,520,-HH*.13,()=>arrive(r)):glide(E,o,E,520,-HH*.13,()=>arrive(r))}
function aller(r){cur=r;hi=posOf(r);garde();rest();bars()}

/* ---------- ouvrir, régler, fermer ---------- */
const polices=()=>new Promise(ok=>{if(document.getElementById('lireF'))return ok();const l=document.createElement('link');l.id='lireF';l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;1,7..72,400&display=swap';l.onload=l.onerror=ok;document.head.append(l)}).then(()=>Promise.all(['','italic ','600 '].map(x=>document.fonts.load(x+'19px '+R().font)))).catch(()=>{});
const attends=ms=>new Promise(r=>setTimeout(r,ms));
async function ouvrir(s){const b=by(s);montrer();A.son('couverture');$('#over').innerHTML='';bk=b;C=null;const rd=$('#rd');rd.hidden=false;$('#cadre').classList.add('lit');hide();for(const x of['#under','#flat','#flap'])$(x).innerHTML='';
$('#cover')&&$('#cover').remove();const cv=document.createElement('div');cv.id='cover';cv.innerHTML=cover(b);rd.append(cv);
let j;try{[j]=await Promise.all([fetch('livres/'+s+'.json?v='+V).then(r=>{if(!r.ok)throw 0;return r.json()}),Promise.race([polices(),attends(3000)])])}
catch(e){if(bk!==b)return;quit();sheet('<h2>Le livre ne s’est pas chargé</h2><p class="m">Vérifie ta connexion et réessaie.</p><button class="btn g" data-shut>Fermer</button>');return}
if(bk!==b||rd.hidden)return;C=j;cum=[0];C.forEach((c,i)=>cum.push(cum[i]+c.p.reduce((a,p)=>a+p.length,0)));bk.n=cum[C.length];
const deb=R().pos[s]||0;size();cur=deb>=bk.n?{c:0,k:0}:find(deb);hi=posOf(cur);vu=performance.now();rest();bars();A.wake();
const done=()=>{cv.remove();vu=performance.now();if(!calm&&!deb)peek()};
if(calm)return done();busy=true;rd.style.perspective='1600px';const a=cv.animate([{transform:'rotateY(0)'},{transform:'rotateY(-100deg)'}],{duration:820,delay:180,easing:'cubic-bezier(.5,.05,.3,1)',fill:'both'});a.onfinish=()=>{busy=false;rd.style.perspective='';done()}}
/* première ouverture : le coin se soulève pour montrer le geste */
function peek(){const E=[W,HH],a=[W*.72,HH*.9];glide(E,E,a,420,0,()=>glide(E,a,E,420,0,()=>{}))}
const hide=()=>{$('#bt').classList.add('off');$('#bb').classList.add('off')},toggle=()=>{for(const x of['#bt','#bb'])$(x).classList.toggle('off')};
const where=p=>`Page ${Math.min(pages(bk.n),Math.floor(p/SPP)+1)} sur ${pages(bk.n)} · encore ${dur(Math.max(1,Math.round((bk.n-p)/SPP)))}`;
function bars(){$('#bt').innerHTML=`<button class="ib" data-quit aria-label="Fermer le livre">${ic('x')}</button><strong>${esc(bk.t)}</strong><button class="ib" data-toc aria-label="Chapitres">${ic('toc')}</button><button class="ib" data-aa aria-label="Réglages de lecture" style="font:800 19px Archivo,sans-serif">Aa</button>`;
const p=posOf(cur),n=A.lect().log[A.day()]||0;$('#bb').innerHTML=`<input type="range" id="rg" min="0" max="${bk.n-1}" step="100" value="${p}" aria-label="Avancer dans le livre"><p class="m s" id="rt" style="text-align:center">${where(p)}</p>${n?`<p class="s" style="text-align:center">${n} page${n>1?'s':''} lue${n>1?'s':''} aujourd’hui</p>`:''}`}
function quit(){hide();$('#rd').hidden=true;$('#cadre').classList.remove('lit');$('#over').innerHTML='';C=null;A.wake();A.son('ferme');if(!$('#bib').hidden)rayons();fini()}
function ranger(){prendre();delete R().pos[bk.s];const L=A.lect();$('#bib').hidden=true;quit();if(L.book&&L.book.s===bk.s)A.finish();A.save();A.render();scrollTo(0,0)}
function aa(){const q=R(),o=(k,v,l,s='')=>`<button data-set="${k}" data-v="${v}" class="${q[k]===v?'on':''}" aria-pressed="${q[k]===v}" style="${s}">${l}</button>`;
sheet(`<h2>Réglages de lecture</h2><div class="opt"><span>Taille</span><div><button data-fs="-1" aria-label="Plus petit" style="font-size:15px">A</button><button data-fs="1" aria-label="Plus grand" style="font-size:22px">A</button></div></div><div class="opt"><span>Papier</span><div>${o('ton','papier','Clair','background:#f5f3ee;color:#1c1b1a')}${o('ton','gris','Gris','background:#c9cad0;color:#17181c')}${o('ton','nuit','Nuit','background:#17181d;color:#c6c8d2')}</div></div><div class="opt"><span>Écriture</span><div>${o('font','Literata','Livre','font-family:Literata,serif')}${o('font','Inter','Simple')}</div></div><button class="btn g" data-shut>Fermer</button>`)}
async function redo(){const p=posOf(cur);await Promise.race([document.fonts.load('19px '+R().font),attends(1500)]);size();cur=find(p);rest();A.save()}

function brancher(r){
const S=$('#st');
S.addEventListener('pointerdown',e=>{if(busy||!C||e.target.closest('button'))return;const q=S.getBoundingClientRect();drag={id:e.pointerId,x0:e.clientX-q.left,y0:e.clientY-q.top,l:q.left,t:q.top,t0:e.timeStamp,dir:0};try{S.setPointerCapture(e.pointerId)}catch(x){}});
S.addEventListener('pointermove',e=>{const g=drag;if(!g||e.pointerId!==g.id)return;const x=e.clientX-g.l,y=e.clientY-g.t,dx=x-g.x0;
if(!g.dir){if(Math.abs(dx)<7)return;g.dir=dx<0?1:-1;hide();g.r=load(g.dir);if(!g.r){drag=null;rest();return}g.E=[W,Math.min(HH*.92,Math.max(HH*.08,g.y0))]}
const u=g.dir>0?Math.min(1,Math.max(0,-dx/Math.max(120,g.x0*.92))):1-Math.min(1,Math.max(0,dx/Math.max(120,(W-g.x0)*.92)));
g.u=u;g.p=[W-2*W*u,g.E[1]+(y-g.y0)*.45+(g.E[1]>HH/2?-1:1)*HH*.07*Math.sin(Math.PI*u)];fold(g.E,g.p);
g.v=(x-(g.lx??x))/Math.max(1,e.timeStamp-(g.lt??e.timeStamp-16));g.lx=x;g.lt=e.timeStamp;if(Math.abs(g.v)>.12&&!calm)A.son('froisse',Math.min(1,Math.abs(g.v)/1.6))});
const up=e=>{const g=drag;if(!g||e.pointerId!==g.id)return;drag=null;
if(!g.dir){if(e.type==='pointercancel')return;const x=g.x0/W;if(x>.7)turn(1);else if(x<.3)turn(-1);else toggle();return}
const fwd=g.v<-.25||(g.v<.25&&g.u>.4),go=e.type==='pointercancel'?false:g.dir>0?fwd:!(g.v<-.25||(g.v<.25&&g.u>.6)),end=(g.dir>0)===go?[-W,g.E[1]]:g.E,dist=Math.abs(end[0]-g.p[0])/(2*W);
if(go)A.son('page');glide(g.E,g.p,end,160+360*dist,0,()=>go?arrive(g.r):rest())};
S.addEventListener('pointerup',up);S.addEventListener('pointercancel',up);
r.addEventListener('click',e=>{const t=e.target.closest('button,[data-shut]');if(!t)return;const d=t.dataset;
if(d.lire)ouvrir(d.lire);else if(d.fiche)fiche(by(d.fiche));
else if('f'in d){filtre=d.f;A.son('bouton');rayons();$('#bib').scrollTop=0;const c=$('#bib .chips'),o=c.querySelector('.on');c.scrollLeft=o.offsetLeft-60}
else if('fermebib'in d){$('#bib').hidden=true;A.son('ferme');fini()}
else if(d.oter){if(!('sur'in d)){d.sur='';t.textContent='Sûr ? Ta place et tes phrases seront effacées';A.son('bouton');return}A.retirer(d.oter);A.save();if(!$('#bib').hidden)rayons();A.son('ferme');shut();A.toast('Livre retiré.')}
else if('shut'in d){A.son('ferme');shut()}else if('quit'in d)quit();else if('ranger'in d)ranger();else if('aa'in d){A.son('ouvre');aa()}
else if('toc'in d){A.son('ouvre');const k=tete(cur.c);sheet(`<h2>Chapitres</h2><div class="toc">${C.map((c,i)=>titre(i)||!i?`<button data-ch="${i}" class="${i===k?'on':''}">${c.n&&c.h?`<span class="m s">${esc(c.n)}</span><br>`:''}${esc(titre(i)||'Début')}</button>`:'').join('')}</div>`);const o=$('.toc .on');if(o)o.scrollIntoView({block:'center'})}
else if(d.ch){$('#over').innerHTML='';hide();A.son('page');aller({c:+d.ch,k:0})}
else if(d.fs){const o=R();o.fs=Math.min(27,Math.max(15,o.fs+2*d.fs));A.son('bouton');redo()}
else if(d.set){R()[d.set]=d.v;A.son('bouton');redo().then(aa)}
else if(t.id==='bn')turn(1);else if(t.id==='bp')turn(-1)});
r.addEventListener('input',e=>{if(e.target.id==='q')rayons();if(e.target.id==='rg')$('#rt').textContent=where(+e.target.value)});
r.addEventListener('change',e=>{if(e.target.id==='rg'){A.son('page');aller(find(+e.target.value))}});
document.addEventListener('keydown',e=>{if(H.style.display==='none'||busy)return;const lit=!$('#rd').hidden;if(e.key==='Escape'){if($('.sheet'))shut();else if(lit)quit();else{$('#bib').hidden=true;fini()}}
if(!lit||!C||$('.sheet')||(r.activeElement&&r.activeElement.id==='rg'))return;if(e.key==='ArrowRight'||e.key===' '){e.preventDefault();turn(1)}if(e.key==='ArrowLeft')turn(-1)});
/* le temps passé hors de l'appli ne compte pas comme de la lecture */
document.addEventListener('visibilitychange',()=>{vu=performance.now()});
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{if(!$('#rd').hidden&&C)redo()},150)})}

A.ouvert=()=>!!H&&H.style.display!=='none'&&!$('#rd').hidden;
customElements.define('primus-livres',Livres);
})();
