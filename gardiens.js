/* Primus · les Gardiens en 3D (three.js r160, MIT). Chargé seulement quand on ouvre « Les Gardiens ».
   Aucune donnée n'est lue ni envoyée ici : ce fichier ne fait que dessiner le personnage. */
import * as THREE from './three.module.min.js';
import {RoomEnvironment} from './RoomEnvironment.js';
const PM=o=>new THREE.MeshPhysicalMaterial(o);
const V=(x,y,z)=>new THREE.Vector3(x,y,z),UP=V(0,1,0),DS=THREE.DoubleSide;
const SKINS=[
 {kind:'onyx',glow:0xcfe0ff,lights:[0x9fb2ff,0xffffff],
  suit:PM({color:0x2a2b31,roughness:.55,clearcoat:.2}),
  coat:PM({color:0x131317,roughness:.35,clearcoat:.7,clearcoatRoughness:.25,sheen:.4,sheenColor:new THREE.Color(0x8090b0)}),
  trim:PM({color:0xd9dde6,metalness:1,roughness:.22}),
  head:PM({color:0x1b1b22,roughness:.05,metalness:.3,clearcoat:1,flatShading:true,envMapIntensity:2.6})},
 {kind:'nacre',glow:0xffa8d6,lights:[0xffc9e6,0xbff2ff],
  suit:PM({color:0x8a7468,roughness:.5,clearcoat:.3}),
  coat:PM({color:0xf1e9e4,roughness:.3,clearcoat:.8,iridescence:.6,iridescenceIOR:1.6,iridescenceThicknessRange:[250,800],sheen:.7,sheenColor:new THREE.Color(0xffd8ea)}),
  trim:PM({color:0xe7b49a,metalness:1,roughness:.2}),
  head:PM({color:0xf3e8ea,roughness:.08,clearcoat:1,iridescence:1,iridescenceIOR:1.9,iridescenceThicknessRange:[300,1000],flatShading:true})},
 {kind:'prisme',glow:0x9ff6ff,lights:[0xb26bff,0xffc857,0x5fe0ff,0xff5fa8],prism:true,
  suit:PM({color:0x15102a,roughness:.4,clearcoat:.6}),
  coat:PM({color:0x1a0b3a,roughness:.28,clearcoat:1,clearcoatRoughness:.08,iridescence:.45,iridescenceIOR:1.7,iridescenceThicknessRange:[500,1100],sheen:.35,sheenColor:new THREE.Color(0x9a6bff)}),
  trim:PM({color:0xffcf6b,metalness:1,roughness:.16}),
  head:PM({color:0xa58cff,metalness:1,roughness:.04,iridescence:1,iridescenceIOR:2.2,iridescenceThicknessRange:[300,1400],flatShading:true,envMapIntensity:4})}
];
function limbGeo(L,r1,r2){const p=[];for(let i=0;i<=8;i++){const t=-Math.PI/2+i/8*Math.PI/2;p.push(new THREE.Vector2(Math.cos(t)*r1,Math.sin(t)*r1))}
 for(let i=0;i<=8;i++){const t=i/8*Math.PI/2;p.push(new THREE.Vector2(Math.cos(t)*r2,L+Math.sin(t)*r2))}p[0].x=0;p[p.length-1].x=0;return new THREE.LatheGeometry(p,40)}
const LP=a=>new THREE.SplineCurve(a.map(([x,y])=>new THREE.Vector2(x,y))).getPoints(60);
function gardien(s){
 const g=new THREE.Group(),S=s.suit,C=s.coat,T=s.trim,P=s.kind==='prisme',N=s.kind==='nacre';
 const put=o=>{o.castShadow=true;o.receiveShadow=true;g.add(o);return o};
 const add=(geo,m,x,y,z,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);return put(o)};
 const limb=(a,b,r1,r2,m=S)=>{const d=b.clone().sub(a),o=new THREE.Mesh(limbGeo(d.length(),r1,r2),m);o.position.copy(a);o.quaternion.setFromUnitVectors(UP,d.normalize());return put(o)};
 const shell=(pts,m,sz=.74)=>{const o=new THREE.Mesh(new THREE.LatheGeometry(LP(pts),64),m);o.scale.set(1.18,1,sz);return put(o)};
 const band=(y1,y2,r,m)=>{const o=new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(r,y1),new THREE.Vector2(r+.008,(y1+y2)/2),new THREE.Vector2(r,y2)],64),m);m.side=DS;o.scale.set(1.18,1,.75);return put(o)};
 // base body (under the clothes)
 shell([[0,.84],[.18,.86],[.29,.95],[.31,1.08],[.29,1.22],[.33,1.4],[.4,1.58],[.43,1.7],[.37,1.8],[.22,1.87],[.12,1.91],[0,1.92]],S,.72);
 limb(V(0,1.84,0),V(0,1.98,.01),.115,.1);
 const hp=[[0,-.3],[.11,-.3],[.5,0],[.5,.04],[.34,.22],[0,.22]].map(([x,y])=>new THREE.Vector2(x,y));
 add(new THREE.LatheGeometry(hp,8),s.head,0,2.3,.02,-.06,Math.PI/8,0);
 add(new THREE.CylinderGeometry(.465,.42,.05,8,1,true),new THREE.MeshBasicMaterial({color:s.glow}),0,2.245,.02,-.06,Math.PI/8,0).castShadow=false;
 for(const sx of [-1,1]){
  limb(V(sx*.5,1.62,0),V(sx*.64,1.24,-.03),.12,.09);limb(V(sx*.64,1.24,-.03),V(sx*.6,.94,.16),.09,.075);
  add(new THREE.SphereGeometry(.085,24,16),N?T:S,sx*.59,.86,.19).scale.set(.85,1.25,.95);
  limb(V(sx*.16,1.0,0),V(sx*.19,.56,.03),.165,.115);limb(V(sx*.19,.56,.03),V(sx*.19,.2,0),.115,.09);
  add(new THREE.SphereGeometry(.14,28,18),s.kind==='onyx'?C:T,sx*.19,.12,.07).scale.set(.95,.72,1.45);
  // sleeves + cuffs
  add(new THREE.SphereGeometry(.165,32,20),C,sx*.47,1.68,0).scale.set(1,.85,.95);
  limb(V(sx*.5,1.62,0),V(sx*.64,1.24,-.03),.145,.115,C);limb(V(sx*.64,1.24,-.03),V(sx*.615,1.0,.11),.115,.105,C);
  limb(V(sx*.615,1.0,.11),V(sx*.61,.97,.13),.11,.11,T);
 }
 const em=new THREE.MeshBasicMaterial({color:s.glow});
 if(s.kind==='onyx'){
  // structured bomber, high collar, silver zip, belt
  shell([[0,.98],[.34,.98],[.335,1.08],[.32,1.22],[.36,1.4],[.43,1.58],[.47,1.7],[.41,1.81],[.26,1.88],[.15,1.92],[0,1.93]],C);
  band(.98,1.07,.35,T.clone());
  add(new THREE.LatheGeometry([new THREE.Vector2(.14,1.86),new THREE.Vector2(.155,1.96),new THREE.Vector2(.19,2.06)],48,0,Math.PI*2),Object.assign(C.clone(),{side:DS}),0,0,0);
  add(new THREE.BoxGeometry(.018,.82,.02),T,0,1.47,.305,-.17,0,0);
  add(new THREE.BoxGeometry(.13,.035,.03),T,.19,1.56,.3,0,.45,0);
 } else if(N){
  // long belted coat, lapels, rose-gold buttons
  shell([[0,.48],[.43,.48],[.41,.7],[.35,.95],[.31,1.12],[.32,1.24],[.36,1.4],[.43,1.58],[.47,1.7],[.41,1.81],[.26,1.88],[.15,1.92],[0,1.93]],C);
  band(1.1,1.18,.315,T.clone());
  add(new THREE.BoxGeometry(.11,.07,.04),T,0,1.14,.25);
  for(const sx of [-1,1]){add(new THREE.BoxGeometry(.075,.3,.012),T,sx*.1,1.68,.325,-.38,0,sx*.45);}
  for(const y of [.9,.75])for(const sx of [-1,1])add(new THREE.SphereGeometry(.028,16,12),T,sx*.08,y,.36-(.9-y)*.15);
  add(new THREE.TorusGeometry(.17,.03,12,40,Math.PI),T,0,1.9,.03,Math.PI/2+.25,0,0);
 } else {
  // ceremonial armoured coat, gold trims, pauldrons, cape, orbiting prisms
  shell([[0,.36],[.47,.36],[.44,.6],[.37,.9],[.31,1.12],[.32,1.24],[.37,1.4],[.44,1.58],[.48,1.7],[.42,1.81],[.27,1.88],[.15,1.92],[0,1.93]],C);
  band(.36,.42,.47,T.clone());band(1.1,1.18,.315,T.clone());
  add(new THREE.BoxGeometry(.03,.75,.02),T,0,.75,.42,-.24,0,0);
  for(const sx of [-1,1]){
   const pd=add(new THREE.SphereGeometry(.23,40,20,0,Math.PI*2,0,Math.PI/2),C,sx*.5,1.68,0,0,0,sx*-.35);pd.scale.set(1,.7,1);
   const pr=add(new THREE.TorusGeometry(.225,.018,10,48),T,sx*.5,1.68,0,Math.PI/2,sx*-.35,0);pr.rotation.set(Math.PI/2,sx*.35,0);
  }
  const cape=add(new THREE.CylinderGeometry(.5,.72,1.55,48,1,true,Math.PI*.62,Math.PI*.76),Object.assign(C.clone(),{side:DS,color:new THREE.Color(0x1b0e38)}),0,1.0,-.04);
  add(new THREE.TorusGeometry(.2,.035,12,40),T,0,1.88,0,Math.PI/2+.2,0,0);
  const orb=new THREE.Group();orb.position.set(0,2.35,0);g.add(orb);
  for(let k=0;k<6;k++){const a=k/6*Math.PI*2,o=new THREE.Mesh(new THREE.OctahedronGeometry(.055),k%2?T:s.head);o.position.set(Math.cos(a)*.72,Math.sin(a*2)*.06,Math.sin(a)*.72);o.scale.y=1.6;o.castShadow=true;orb.add(o)}
  const pl=new THREE.PointLight(s.glow,3,1.6);pl.position.set(0,1.5,.7);g.add(pl);
 }
 // chest diamond : the Primus mark, framed, bigger on higher rarities
 const ds=P?.15:N?.11:.095,zf=P?.33:.315;
 const fr=add(new THREE.OctahedronGeometry(ds*1.35,0),T,0,1.47,zf-.02);fr.scale.set(1,1.25,.25);
 const gem=add(new THREE.OctahedronGeometry(ds,0),em,0,1.47,zf+.005);gem.scale.set(1,1.25,.35);gem.castShadow=false;
 return g;
}

const IDX={onyx:0,nacre:1,prisme:2};
let R=null,env=null,scene=null,cam=null,fig=null,raf=0,ang=.35,vel=0,drag=null,last=0,kind='';
function build(k){
 kind=k;const s=SKINS[IDX[k]];
 scene=new THREE.Scene();scene.environment=env;
 fig=gardien(s);scene.add(fig);
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(10,10),new THREE.ShadowMaterial({opacity:.45}));ground.rotation.x=-Math.PI/2;ground.position.y=.06;ground.receiveShadow=true;scene.add(ground);
 const key=new THREE.DirectionalLight(0xffffff,2.6);key.position.set(-2.5,5,3);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.radius=6;
 Object.assign(key.shadow.camera,{left:-4,right:4,top:5,bottom:-3,near:.5,far:20});key.shadow.bias=-.0005;scene.add(key);
 scene.add(new THREE.HemisphereLight(0xdfe6ff,0x101015,.35));
 const rim=new THREE.DirectionalLight(s.lights[0],2.4);rim.position.set(3,3,-3.5);scene.add(rim);
 s.lights.slice(1).forEach((c,i)=>{const p=new THREE.PointLight(c,s.prism?9:4,7);p.position.set(Math.cos(i*2.1+.6)*1.8,2.3+i*.25,Math.sin(i*2.1+.6)*1.8+.6);scene.add(p)});
}
let sw=0,sh=0;function size(){const c=R.domElement,p=c.parentElement;if(!p)return;const w=p.clientWidth||300,h=p.clientHeight||360;if(w===sw&&h===sh)return;sw=w;sh=h;R.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()}
function frame(t){raf=requestAnimationFrame(frame);const dt=Math.min(.05,(t-(last||t))/1000);last=t;
 if(!drag){vel*=.95;ang+=dt*.55+vel}
 if(fig){fig.rotation.y=ang;const o=fig.children.find(x=>x.isGroup);if(o)o.rotation.y=t/1600}
 size();R.render(scene,cam)}
export function mount(el,k,o={}){
 if(!R){
  R=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:!!o.still});
  R.setPixelRatio(Math.min(2,window.devicePixelRatio||1));R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.1;R.outputColorSpace=THREE.SRGBColorSpace;
  R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;
  env=new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(),0.04).texture;
  cam=new THREE.PerspectiveCamera(30,1,.1,50);cam.position.set(0,1.65,7.2);cam.lookAt(0,1.33,0);
  const c=R.domElement;c.style.cssText='width:100%;height:100%;display:block;touch-action:pan-y';
  c.addEventListener('pointerdown',e=>{drag={x:e.clientX,a:ang};vel=0;c.setPointerCapture(e.pointerId)});
  c.addEventListener('pointermove',e=>{if(!drag)return;const na=drag.a+(e.clientX-drag.x)/90;vel=na-ang;ang=na});
  const up=()=>{drag=null};c.addEventListener('pointerup',up);c.addEventListener('pointercancel',up);
 }
 if(R.domElement.parentElement!==el)el.appendChild(R.domElement);
 if(k!==kind)build(k);
 if(o.still){ang=o.angle??.35;fig.rotation.y=ang;size();R.render(scene,cam);return R.domElement.toDataURL('image/png')}
 if(!raf){last=0;raf=requestAnimationFrame(frame)}
}
export function stop(){if(raf)cancelAnimationFrame(raf);raf=0}
