/* Fortress of Embers: third-person dark-fantasy mode (three.js r128).
   v2: easier touch controls, 5 themed levels with portals, 5 demon types + a boss per level, and a new power every level. */
(function(){
const T=THREE,$=id=>document.getElementById(id);
const rand=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t,ease=t=>t*t*(3-2*t),easeOut=t=>1-(1-t)*(1-t);
const adiff=(a,b)=>{let d=b-a;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return d};
const fwd=a=>[-Math.sin(a),-Math.cos(a)];            // heading -> forward direction (characters face -z)
const heading=(dx,dz)=>Math.atan2(-dx,-dz);
const TOUCH=(window.matchMedia&&matchMedia('(pointer:coarse)').matches)||'ontouchstart' in window;
const buzz=ms=>{try{navigator.vibrate&&navigator.vibrate(ms)}catch(e){}};

/* ---------- renderer, scene, lights ---------- */
const ren=new T.WebGLRenderer({antialias:true});ren.setPixelRatio(Math.min(devicePixelRatio||1,2));ren.shadowMap.enabled=true;ren.shadowMap.type=T.PCFSoftShadowMap;
ren.toneMapping=T.ACESFilmicToneMapping;ren.toneMappingExposure=1.15;ren.outputEncoding=T.sRGBEncoding;document.body.prepend(ren.domElement);
const scene=new T.Scene();scene.background=new T.Color(0x0b0809);scene.fog=new T.FogExp2(0x0b0809,.03);
const cam=new T.PerspectiveCamera(58,1,.1,140);
const resize=()=>{ren.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()};addEventListener('resize',resize);resize();
const hemi=new T.HemisphereLight(0x8393b8,0x2a1d14,.75);scene.add(hemi);
const moon=new T.DirectionalLight(0xa9bce6,.8);moon.castShadow=true;moon.shadow.mapSize.set(1024,1024);
const sc=moon.shadow.camera;sc.left=sc.bottom=-24;sc.right=sc.top=24;sc.near=1;sc.far=110;scene.add(moon,moon.target);

/* ---------- the five places (colours, layout, props) ---------- */
const THEMES=[
 {name:'FORTRESS OF EMBERS',sub:'The husks are burning. Survive.',boss:'The Ember Warden',bg:0x0b0809,fog:.03,hemi:[0x8393b8,0x2a1d14],moon:0xa9bce6,hue:30,sat:6,lum:26,fireHue:null,fire:0xff8a3a,ember:0xffb060,prop:'crate',stairs:true,center:'none',
  pillars:()=>[[-16,-4],[16,-4],[-16,14],[16,14],[-8,26],[8,26]],braz:[[-9,8],[9,8],[-9,-8],[9,-8]]},
 {name:'ASHEN CATACOMBS',sub:'The dead do not rest here.',boss:'The Ashen Lord',bg:0x060b09,fog:.036,hemi:[0x6fa088,0x14201a],moon:0x8fd0b0,hue:150,sat:9,lum:24,fireHue:135,fire:0x5cff8a,ember:0x8cffb0,prop:'coffin',center:'altar',
  pillars:()=>{const a=[];for(let i=0;i<8;i++){const r=i/8*Math.PI*2;a.push([Math.cos(r)*17,8+Math.sin(r)*17])}return a},braz:[[9,8],[-9,8],[4.5,15.8],[-4.5,15.8],[4.5,0.2],[-4.5,0.2]]},
 {name:'CRIMSON ABYSS',sub:'Even the stone bleeds.',boss:'The Crimson Tyrant',bg:0x120405,fog:.036,hemi:[0xb86a6a,0x2a0c0c],moon:0xff9a8a,hue:2,sat:26,lum:20,fireHue:8,fire:0xff3a2a,ember:0xff6a40,prop:'spike',center:'mono',
  propSpec:{color:0x1a0808,emissive:0x701010,emissiveIntensity:.55,roughness:.5},
  pillars:()=>[[-20,-8],[0,-8],[20,-8],[-20,12],[20,12],[-20,30],[20,30],[0,30]],braz:[[-10,-6],[10,-6],[-10,20],[10,20]]},
 {name:'FROSTBOUND CITADEL',sub:'The cold hunts for you.',boss:'The Frost Sovereign',bg:0x080c14,fog:.026,hemi:[0x9ac0f0,0x1a2433],moon:0xbfe0ff,hue:210,sat:14,lum:34,fireHue:195,fire:0x6ad0ff,ember:0xaee6ff,prop:'ice',center:'crystal',
  propSpec:{color:0x9fdcff,emissive:0x1a6aa0,emissiveIntensity:.6,roughness:.15,transparent:true,opacity:.85},
  pillars:()=>[[-12,-4],[12,-4],[-12,20],[12,20],[-26,8],[26,8]],braz:[[-6,6],[6,6],[0,-12],[0,26]]},
 {name:'THRONE OF THE VOID',sub:'Nothing is left to lose.',boss:'The Void King',bg:0x0a0612,fog:.034,hemi:[0xa08ae0,0x1a1030],moon:0xc8b0ff,hue:270,sat:16,lum:26,fireHue:280,fire:0xb070ff,ember:0xd0a0ff,prop:'void',center:'gate',
  propSpec:{color:0x2a1a50,emissive:0x6a2aff,emissiveIntensity:.7,roughness:.4},
  pillars:()=>{const a=[];let tries=0;while(a.length<7&&tries++<200){const x=rand(-30,30),z=rand(-14,32);if(Math.hypot(x,z-22)<7||Math.hypot(x,z-6)<6||a.some(p=>Math.hypot(p[0]-x,p[1]-z)<10))continue;a.push([x,z])}return a},braz:[[-14,6],[14,6],[0,-10]]}
];

/* ---------- textures & materials (all drawn in code) ---------- */
let TH=THEMES[0];
function tex(w,draw,rx,ry){const c=document.createElement('canvas');c.width=c.height=w;draw(c.getContext('2d'),w);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=4;t.encoding=T.sRGBEncoding;return t}
const speck=(g,w,n)=>{for(let i=0;i<n;i++){g.fillStyle='rgba(0,0,0,'+Math.random()*.28+')';g.fillRect(Math.random()*w,Math.random()*w,2,2)}};
const bricks=(g,w)=>{g.fillStyle='hsl('+TH.hue+',20%,7%)';g.fillRect(0,0,w,w);for(let r=0;r<8;r++)for(let c=-1;c<4;c++){g.fillStyle='hsl('+TH.hue+','+(TH.sat+Math.random()*6)+'%,'+(TH.lum+Math.random()*13)+'%)';g.fillRect(c*64+(r%2)*32+2,r*32+2,60,28)}speck(g,w,700)};
const flags=(g,w)=>{g.fillStyle='hsl('+TH.hue+',20%,6%)';g.fillRect(0,0,w,w);for(let r=0;r<4;r++)for(let c=0;c<4;c++){g.fillStyle='hsl('+TH.hue+','+Math.max(3,TH.sat-2)+'%,'+(TH.lum-4+Math.random()*12)+'%)';g.fillRect(c*64+2,r*64+2,60,60)}speck(g,w,900);g.strokeStyle='rgba(0,0,0,.4)';for(let i=0;i<6;i++){g.beginPath();g.moveTo(Math.random()*w,Math.random()*w);g.lineTo(Math.random()*w,Math.random()*w);g.stroke()}};
const planks=(g,w)=>{for(let i=0;i<8;i++){g.fillStyle='hsl(26,'+(30+Math.random()*10)+'%,'+(20+Math.random()*9)+'%)';g.fillRect(i*32,0,30,w);g.fillStyle='rgba(0,0,0,.4)';g.fillRect(i*32+30,0,2,w);for(let k=0;k<14;k++){g.fillStyle='rgba(0,0,0,.14)';g.fillRect(i*32+Math.random()*28,Math.random()*w,1,10+Math.random()*40)}}};
const std=(map,r)=>new T.MeshStandardMaterial({map,roughness:r||.95,metalness:0});
let brickTex=null,woodTex=null;
const stone=(rx,ry)=>{const t=brickTex.clone();t.needsUpdate=true;t.repeat.set(rx,ry);return std(t)};
const wood=(rx,ry)=>{const t=woodTex.clone();t.needsUpdate=true;t.repeat.set(rx,ry);return std(t)};
const plain=(c,r,m)=>new T.MeshStandardMaterial({color:c,roughness:r==null?.6:r,metalness:m||0});
function glowTex(stops){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,2,32,32,32);stops.forEach(s=>r.addColorStop(s[0],s[1]));g.fillStyle=r;g.fillRect(0,0,64,64);return new T.CanvasTexture(c)}
const fireTex=h=>glowTex([[0,'hsla('+h+',100%,92%,1)'],[.25,'hsla('+h+',100%,62%,.9)'],[.6,'hsla('+h+',90%,42%,.35)'],[1,'hsla('+h+',80%,25%,0)']]);
const flameTex0=glowTex([[0,'rgba(255,245,200,1)'],[.25,'rgba(255,170,60,.9)'],[.6,'rgba(220,70,20,.35)'],[1,'rgba(120,20,0,0)']]);
const dotTex=glowTex([[0,'rgba(255,230,160,1)'],[.5,'rgba(255,120,30,.6)'],[1,'rgba(255,60,0,0)']]);
const softTex=glowTex([[0,'rgba(255,255,255,1)'],[.3,'rgba(255,255,255,.7)'],[.65,'rgba(255,255,255,.2)'],[1,'rgba(255,255,255,0)']]);
const spriteMat=map=>new T.SpriteMaterial({map,blending:T.AdditiveBlending,transparent:true,depthWrite:false});
const flameMat0=spriteMat(flameTex0),softMat=spriteMat(softTex);
let flameMat=flameMat0;

/* ---------- the arena (rebuilt for every level) ---------- */
let env=null,groundY=()=>0;
const colliders=[];                         // circles that block walking
const flames=[],lights=[],sources=[];       // flickering fire
function box(w,h,d,mat,x,y,z,sh){const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=sh!==false;env.add(m);return m}
function cyl(r0,r1,h,mat,x,y,z){const m=new T.Mesh(new T.CylinderGeometry(r0,r1,h,12),mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;env.add(m);return m}
function cone(r,h,mat,x,y,z){const m=new T.Mesh(new T.ConeGeometry(r,h,7),mat);m.position.set(x,y,z);m.castShadow=true;env.add(m);return m}
function fire(x,y,z,size,light){const s=new T.Sprite(flameMat);s.position.set(x,y,z);s.scale.set(size,size*1.5,1);env.add(s);flames.push({s,size,p:rand(0,6)});sources.push({x,y,z});
  if(light){const L=new T.PointLight(TH.fire,2.6,22,1.5);L.position.set(x,y+.4,z);env.add(L);lights.push({L,p:rand(0,6)})}}
function clearEnv(){if(!env)return;scene.remove(env);
  env.traverse(o=>{if(o.isMesh){o.geometry.dispose();const m=o.material;if(m){if(m.map)m.map.dispose();m.dispose()}}});
  if(flameMat!==flameMat0){if(flameMat.map)flameMat.map.dispose();flameMat.dispose()}
  env=null;colliders.length=flames.length=lights.length=sources.length=0;portal=null}

function buildArena(L){
  clearEnv();TH=THEMES[(L-1)%THEMES.length];env=new T.Group();scene.add(env);
  scene.background.setHex(TH.bg);scene.fog.color.setHex(TH.bg);scene.fog.density=TH.fog;
  hemi.color.setHex(TH.hemi[0]);hemi.groundColor.setHex(TH.hemi[1]);moon.color.setHex(TH.moon);emberMat.color.setHex(TH.ember);
  flameMat=TH.fireHue==null?flameMat0:spriteMat(fireTex(TH.fireHue));
  brickTex=tex(256,bricks,1,1);woodTex=tex(256,planks,1,1);groundY=()=>0;
  const floor=new T.Mesh(new T.PlaneGeometry(80,80),std(tex(256,flags,20,20)));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;env.add(floor);
  [[0,-40,80,2],[0,40,80,2],[-40,0,2,80],[40,0,2,80]].forEach(a=>box(a[2],14,a[3],stone(a[2]/4,3.5),a[0],7,a[1]));
  box(9,7,1,plain(0x030203),0,3.5,-38.7);                              // dark gate
  for(let i=-30;i<=30;i+=15){[[i,-38.6],[i,38.6]].forEach(p=>box(1.8,9,1.4,stone(.5,2),p[0],4.5,p[1]));[[-38.6,i],[38.6,i]].forEach(p=>box(1.4,9,1.8,stone(.5,2),p[0],4.5,p[1]))}
  [[-15,-37.4],[15,-37.4],[-30,37.4],[30,37.4],[-37.4,0],[37.4,-15],[37.4,15],[-37.4,25]].forEach((p,i)=>{box(.2,.6,.2,plain(0x2a2018),p[0],3.2,p[1]);fire(p[0],3.8,p[1],1.6,i<3)});
  // level 1 only: wooden stairway + deck
  if(TH.stairs){
    const WOOD=wood(2,1),DECK={x0:-12,x1:12,z0:-38,z1:-22,y:3},ST={x0:-4,x1:4,z0:-22,z1:-14};
    for(let i=0;i<16;i++)box(8,(i+1)*.1875,.5,WOOD,0,(i+1)*.1875/2,-14-(i+.5)*.5);
    box(24,.5,16,wood(6,3),0,2.75,-30);
    [-4.3,4.3].forEach(x=>{const r=box(.12,.12,8.54,WOOD,x,2.2,-18);r.rotation.x=Math.atan(3/8);for(let i=0;i<=8;i++)box(.14,1.1,.14,WOOD,x,i*.375+.55,-14-i)});
    for(let x=-12;x<=12;x+=2){if(Math.abs(x)>4.3)box(.14,1.1,.14,WOOD,x,3.55,-22)}box(7.4,.12,.12,WOOD,-8.3,4.1,-22);box(7.4,.12,.12,WOOD,8.3,4.1,-22);
    [-12,12].forEach(x=>{box(.12,.12,16,WOOD,x,4.1,-30);for(let z=-38;z<=-22;z+=2)box(.14,1.1,.14,WOOD,x,3.55,z)});
    fire(-11,4.1,-23,1.4,false);fire(11,4.1,-23,1.4,false);
    groundY=(x,z)=>(x>ST.x0&&x<ST.x1&&z<=ST.z1&&z>=ST.z0)?3*((-14-z)/8):(x>DECK.x0&&x<DECK.x1&&z<ST.z0&&z>DECK.z0)?3:0}
  // pillars
  TH.pillars().forEach(p=>{cyl(.85,1,11,stone(1,3),p[0],5.5,p[1]);cyl(1.2,1.2,.5,stone(1,.3),p[0],11,p[1]);colliders.push({x:p[0],z:p[1],r:1.1})});
  // centre piece
  const C=TH.center;
  if(C==='altar'){box(4,.9,3,stone(1,.4),0,.45,6);box(2.6,.5,2,stone(1,.3),0,1.15,6);fire(0,2.1,6,2.4,true);colliders.push({x:0,z:6,r:2.3})}
  else if(C==='mono'){box(2.6,.5,2.6,stone(1,.3),0,.25,6);box(2.2,10,2.2,plain(0x120608,.3,.6),0,5.4,6);fire(0,10.8,6,3,true);colliders.push({x:0,z:6,r:1.8})}
  else if(C==='crystal'){const im=new T.MeshStandardMaterial(TH.propSpec);cone(1.6,7,im,0,3.5,6);cone(.9,4.5,im,1.5,2.2,6.8).rotation.z=-.25;cone(.8,3.8,im,-1.4,1.9,5.4).rotation.z=.25;fire(0,1.4,6,1.8,true);colliders.push({x:0,z:6,r:2.3})}
  else if(C==='gate'){const rg=new T.Mesh(new T.TorusGeometry(2.4,.28,10,36),new T.MeshStandardMaterial({color:0x2a1a50,emissive:0x8a3aff,emissiveIntensity:1,roughness:.4}));rg.position.set(0,3,6);env.add(rg);
    const dk=new T.Mesh(new T.CircleGeometry(2.2,32),new T.MeshBasicMaterial({color:0x2a0a60,transparent:true,opacity:.55,side:T.DoubleSide}));dk.position.set(0,3,6);env.add(dk);
    box(1,.6,1,stone(1,.3),-2.4,.3,6);box(1,.6,1,stone(1,.3),2.4,.3,6);fire(0,3,6,2.6,true);colliders.push({x:-2.4,z:6,r:.8},{x:2.4,z:6,r:.8})}
  // props
  const pm=TH.propSpec?new T.MeshStandardMaterial(TH.propSpec):null;
  for(let i=0;i<14;i++){const x=rand(-34,34),z=rand(-10,34);if(Math.hypot(x,z-8)<7||Math.hypot(x,z-22)<4||colliders.some(c=>Math.hypot(c.x-x,c.z-z)<c.r+1.5))continue;
    const K=TH.prop;
    if(K==='crate'){if(i%2){box(1.4,1.4,1.4,wood(1,1),x,.7,z).rotation.y=rand(0,3);colliders.push({x,z,r:.95})}else{cyl(.5,.55,1.1,wood(1,1),x,.55,z);colliders.push({x,z,r:.6})}}
    else if(K==='coffin'){box(1.1,.7,2.3,stone(.5,.5),x,.35,z).rotation.y=rand(0,3);colliders.push({x,z,r:1})}
    else{const n=K==='spike'?1:3;for(let k=0;k<n;k++){const h=rand(1.2,2.8)*(K==='spike'?1.4:1);const c=cone(rand(.25,.5),h,pm,x+(n>1?rand(-.5,.5):0),h/2,z+(n>1?rand(-.5,.5):0));c.rotation.z=rand(-.15,.15)}colliders.push({x,z,r:.7})}}
  // braziers
  TH.braz.forEach((p,i)=>{cyl(.45,.3,.5,plain(0x241a14,.5,.5),p[0],.9,p[1]);cyl(.1,.1,.7,plain(0x241a14),p[0],.35,p[1]);fire(p[0],1.4,p[1],2.2,i<2);colliders.push({x:p[0],z:p[1],r:.6})});
}

// drifting embers
const EN=420,epos=new Float32Array(EN*3),evel=[],egeo=new T.BufferGeometry();
for(let i=0;i<EN;i++){evel.push({vx:rand(-.3,.3),vy:rand(.8,2.2),vz:rand(-.3,.3),l:rand(0,3)});epos[i*3+1]=-50}
egeo.setAttribute('position',new T.BufferAttribute(epos,3));
const emberMat=new T.PointsMaterial({size:.16,map:dotTex,blending:T.AdditiveBlending,transparent:true,depthWrite:false,color:0xffb060});
scene.add(new T.Points(egeo,emberMat));
function emberStep(dt){const src=sources.concat(foes.filter(e=>!e.dead).map(e=>({x:e.pos.x,y:e.pos.y+1,z:e.pos.z})));if(!src.length)return;
  for(let i=0;i<EN;i++){const v=evel[i];v.l-=dt;if(v.l<=0){const s=src[(Math.random()*src.length)|0];epos[i*3]=s.x+rand(-.4,.4);epos[i*3+1]=s.y;epos[i*3+2]=s.z+rand(-.4,.4);v.l=rand(1.2,3.2)}
   epos[i*3]+=(v.vx+Math.sin(v.l*3+i)*.3)*dt;epos[i*3+1]+=v.vy*dt;epos[i*3+2]+=v.vz*dt}egeo.attributes.position.needsUpdate=true}

/* ---------- articulated characters ---------- */
const limb=(len,r0,r1,mat)=>{const m=new T.Mesh(new T.CylinderGeometry(r0,r1,len,8),mat);m.position.y=-len/2;m.castShadow=true;return m};
const part=(g,mat,x,y,z)=>{const m=new T.Mesh(g,mat);m.position.set(x,y,z);m.castShadow=true;return m};
function makeRig(c){
  const R={},root=new T.Group(),body=new T.Group();root.add(body);R.root=root;R.body=body;
  const hips=new T.Group();hips.position.y=.95;body.add(hips);R.hips=hips;hips.add(part(new T.BoxGeometry(.4,.2,.26),c.armor,0,0,0));
  [[1,'r'],[-1,'l']].forEach(([s,n])=>{
    const th=new T.Group();th.position.set(s*.12,-.08,0);hips.add(th);th.add(limb(.46,.09,.07,c.armor));
    const sh=new T.Group();sh.position.y=-.46;th.add(sh);sh.add(limb(.46,.07,.06,c.armor));sh.add(part(new T.BoxGeometry(.13,.07,.28),c.trim,0,-.47,-.05));R[n+'T']=th;R[n+'S']=sh});
  const tor=new T.Group();tor.position.y=.12;hips.add(tor);R.tor=tor;
  tor.add(part(new T.BoxGeometry(.46,.52,.28),c.armor,0,.3,0));tor.add(part(new T.BoxGeometry(.48,.07,.3),c.trim,0,.04,0));
  const head=new T.Group();head.position.y=.68;tor.add(head);R.head=head;
  head.add(part(new T.SphereGeometry(.12,10,8),c.skin,0,0,0));
  if(c.demon){[-1,1].forEach(s=>{const h=part(new T.ConeGeometry(.04,.22*(c.horn||1),6),plain(0x120808),s*.09,.12,-.02);h.rotation.z=-s*.5;head.add(h);head.add(part(new T.BoxGeometry(.05,.025,.02),new T.MeshBasicMaterial({color:c.eye||0xffc060}),s*.05,.02,-.115))})}
  else{head.add(part(new T.CylinderGeometry(.135,.145,.2,10),c.armor,0,.03,0));head.add(part(new T.BoxGeometry(.2,.03,.05),plain(0x050505),0,.03,-.13));if(c.eye)head.add(part(new T.BoxGeometry(.14,.025,.02),new T.MeshBasicMaterial({color:c.eye}),0,.03,-.152));R.plumeMat=new T.MeshStandardMaterial({color:c.plume||0x8a1d1d,roughness:.8});const pl=part(new T.ConeGeometry(.04,.3,6),R.plumeMat,0,.28,.04);pl.rotation.x=.5;head.add(pl)}
  [[1,'r'],[-1,'l']].forEach(([s,n])=>{
    tor.add(part(new T.SphereGeometry(.11,8,6),c.trim,s*.3,.52,0));
    const sh=new T.Group();sh.position.set(s*.3,.5,0);tor.add(sh);sh.add(limb(.32,.07,.06,c.armor));
    const el=new T.Group();el.position.y=-.32;sh.add(el);el.add(limb(.3,.06,.05,c.armor));
    const hand=new T.Group();hand.position.y=-.3;el.add(hand);hand.add(part(new T.SphereGeometry(.06,6,6),c.skin,0,0,0));R[n+'A']=sh;R[n+'F']=el;R[n+'H']=hand});
  if(c.sword){const g=new T.Group();g.add(part(new T.BoxGeometry(.05,.05,.06),plain(0x3a2a1a),0,0,0));g.add(part(new T.BoxGeometry(.22,.04,.05),c.trim,0,-.05,0));
    const bm=new T.MeshStandardMaterial({color:0xcfd8e6,roughness:.25,metalness:.9,emissive:0x2a4a7a,emissiveIntensity:.6});
    g.add(part(new T.BoxGeometry(.06,1.05,.018),bm,0,-.6,0));g.rotation.x=-1.4;if(c.swordS)g.scale.set(c.swordS,c.swordS,c.swordS);R.rH.add(g);R.sword=g;R.bladeMat=bm}
  if(c.shield){const sg=new T.Group();sg.add(part(new T.BoxGeometry(.56,.7,.07),plain(c.shield,.35,.8),0,-.05,-.13));sg.add(part(new T.BoxGeometry(.1,.62,.09),c.trim,0,-.05,-.14));sg.add(part(new T.BoxGeometry(.46,.1,.09),c.trim,0,.05,-.14));R.lH.add(sg)}
  if(c.cape){const cp=new T.Group();cp.position.set(0,.55,.15);tor.add(cp);R.capeMat=new T.MeshStandardMaterial({color:c.capeCol||0x7a1818,roughness:.9,side:T.DoubleSide});const pm=new T.Mesh(new T.PlaneGeometry(.5,.95,1,3),R.capeMat);pm.position.y=-.475;pm.castShadow=true;cp.add(pm);R.cape=cp}
  if(c.flames){R.fl=[];[[0,.45,0,2.5],[0,.95,0,1.7],[.35,.1,0,1.3],[-.35,.1,0,1.3]].forEach(a=>{const fm=(c.flameCol!=null?softMat:flameMat0).clone();fm.color.setHex(c.flameCol!=null?c.flameCol:0xff8a40);const s=new T.Sprite(fm);s.position.set(a[0],a[1],a[2]);s.scale.set(a[3],a[3]*1.4,1);tor.add(s);R.fl.push(s)})}
  root.scale.setScalar(c.scale||1);scene.add(root);return R}
const newState=()=>({prep:0,sp:0,ph:Math.random()*6,at:null,roll:null,hit:0,dead:0,face:0,combo:0});
// pose targets are eased toward each frame so every blend between idle / run / swing looks fluid
const damp=(o,x,y,z,k)=>{o.rotation.x+=(x-o.rotation.x)*k;o.rotation.y+=(y-o.rotation.y)*k;o.rotation.z+=(z-o.rotation.z)*k};
const KEYS=[[0,0,0,0,0,0,0,0],[2.7,.2,.9,.3,.55,-.15,-.5,.35],[.3,0,.25,0,.15,-.5,.9,-.6]];       // overhead: rest, wind-up, strike
const SIDE=[[1.1,.2,.8,.5,-.2,0,-.3,.3],[1.2,1.6,.5,.3,-.75,-.05,-.4,.4],[1.0,-.9,.3,.2,.95,-.2,.7,-.5]]; // side slash
function pose(R,S,dt,t){
  if(R.beast)return poseBeast(R,S,dt,t);
  const k=Math.min(1,dt*16),sp=S.sp,gait=sp>.04;S.ph+=dt*(5+sp*7)*(gait?1:0);const p=S.ph,sn=Math.sin(p),cs=Math.cos(p);
  let rAx=0,rAz=.05,rF=.25+sp*.5,lAx=0,lFx=.25+sp*.5,tY=0,tX=-.18*sp,rT=sn*sp*.95,lT=-sn*sp*.95,rS=-(.1+Math.max(0,cs)*1.1)*sp,lS=-(.1+Math.max(0,-cs)*1.1)*sp,hipY=.95-Math.abs(sn)*.06*sp,bodyX=0,hx=0;
  rAx=-sn*.8*sp;lAx=sn*.8*sp;tY=-sn*.2*sp;
  if(!gait){const b=Math.sin(t*2+S.ph)*.02;tX=b;rAx=.05+b;lAx=.05-b;rF=.3;lFx=.3}
  let kf=k;
  if(S.at){const a=S.at,u=a.t/a.dur,K=a.kind===1?SIDE:KEYS;let A,B,w;
    if(u<.4){A=K[0];B=K[1];w=ease(u/.4)}else if(u<.62){A=K[1];B=K[2];w=easeOut((u-.4)/.22)}else{A=K[2];B=K[0];w=ease((u-.62)/.38)}
    const m=i=>lerp(A[i],B[i],w);rAx=m(0);rAz=m(1);rF=m(2);lAx=m(3);tY=m(4);tX=m(5);rT=m(6);lT=m(7);rS=-.5;lS=-.4;kf=Math.min(1,dt*30);bodyX=-.05*(u>.4&&u<.62?1:0)}
  if(S.prep){const u=S.prep;rAx=lerp(rAx,2.6,u);lAx=lerp(lAx,2.4,u);rF=.5;lFx=.5;tX=.25*u}                                                       // enemy wind-up: both arms overhead
  if(S.hit>0){tX=.5;rAx=.8;lAx=.8;hx=.35;kf=Math.min(1,dt*30)}
  if(S.lean)bodyX=S.lean;
  R.hips.position.y=hipY;
  damp(R.rT,rT,0,-.04,kf);damp(R.lT,lT,0,.04,kf);damp(R.rS,rS,0,0,kf);damp(R.lS,lS,0,0,kf);
  damp(R.tor,tX,tY,0,kf);damp(R.rA,rAx,0,rAz,kf);damp(R.lA,lAx,0,-.05,kf);damp(R.rF,rF,0,0,kf);damp(R.lF,lFx,0,0,kf);damp(R.head,hx-tX*.5,-tY*.5,0,k);
  if(R.cape){R.cape.rotation.x+=(-(.12+sp*.7+(S.at?.4:0)+Math.sin(t*3)*.05)-R.cape.rotation.x)*.2}
  // roll / death overrides
  if(S.roll){const u=S.roll.t/S.roll.dur;const th=-u*Math.PI*2;R.body.rotation.x=th;R.body.position.set(0,.95-.95*Math.cos(th)-.35,-.95*Math.sin(th));R.rT.rotation.x=1.6;R.lT.rotation.x=1.6;R.rS.rotation.x=-2;R.lS.rotation.x=-2;R.tor.rotation.x=-.9;R.rA.rotation.x=1.4;R.lA.rotation.x=1.4}
  else if(S.dead>0){const u=Math.min(1,S.dead/.9);R.body.rotation.x=lerp(0,1.5,easeOut(u));R.body.position.y=lerp(0,.12,u);R.rA.rotation.z=lerp(R.rA.rotation.z,1.2,u*.2);R.lA.rotation.z=-1}
  else{R.body.rotation.x+=(bodyX-R.body.rotation.x)*.3;R.body.position.y+=(0-R.body.position.y)*.3;R.body.position.z+=(0-R.body.position.z)*.3}
  if(R.fl)R.fl.forEach((s,i)=>{const f=1+Math.sin(t*14+i*2)*.12;s.scale.set(s.scale.x,s.scale.x*1.4*f,1);s.material.opacity=S.dead>0?Math.max(0,1-S.dead/1.4):1})}

/* ---------- powers: one new power at the end of each level ---------- */
const POWERS=[
 {id:'bolt',icon:'⚡',name:'Storm Edge',desc:'Every swing crackles with lightning that zaps the nearest demon. Tap Power to call down a thunderstorm'},
 {id:'fly',icon:'🦅',name:'Wings',desc:'Tap Fly to take to the air. Demons cannot touch you up there, but you cannot swing your sword'},
 {id:'swift',icon:'💨',name:'Wind Step',desc:'You move, roll and strike faster, and every swing sends out a slash of wind'},
 {id:'fire',icon:'🔥',name:'Flame Blade',desc:'Your swings blaze with fire and burn what they cut. Tap Power to hurl a wave of fire'},
 {id:'drain',icon:'🩸',name:'Soul Drinker',desc:'Every kill heals you'},
 {id:'quake',icon:'🌋',name:'Earthbreaker',desc:'Heavy strikes shatter the ground'}];
let powers=new Set();
/* the power you have EQUIPPED (tap an icon at the top-left, or press 1-6 / R). Only the equipped power's sword effect and Power-button move are active. */
const SELK='fortress-power-v1',BESTK='fortress-best-v1';
let eqp=(()=>{try{return localStorage.getItem(SELK)}catch(e){return null}})();
const act=id=>eqp===id&&powers.has(id);
const bestRec=(()=>{try{return JSON.parse(localStorage.getItem(BESTK))||{}}catch(e){return{}}})();
const SHORT={bolt:'Storm',fly:'Wings',swift:'Gale',fire:'Flame',drain:'Blood',quake:'Quake'};

/* ---------- player ---------- */
const SAVE='fortress-save-v1';
const loadSave=()=>{try{return JSON.parse(localStorage.getItem(SAVE))||{}}catch(e){return{}}};
const writeSave=n=>{try{localStorage.setItem(SAVE,JSON.stringify({level:n,souls:P.souls}))}catch(e){}};
const DESIGNS=[
 {id:'knight',name:'Ember Knight',armor:0x2c3038,trim:0xb08a45,skin:0xcaa88a,cape:0x7a1818,plume:0x8a1d1d,blade:0x2a4a7a,bladeCol:0xcfd8e6,scale:1.05,mt:.85},
 {id:'shadow',name:'Shadow Blade',armor:0x15151c,trim:0x7a4ac8,skin:0xb08f7a,cape:0x2a1048,plume:0x7a4ac8,blade:0x6a2aff,bladeCol:0xb8a8e8,scale:1.0,mt:.8},
 {id:'paladin',name:'Golden Paladin',armor:0xcfc8b4,trim:0xe0b840,skin:0xd8b494,cape:0x1c3f8a,plume:0xf0e0a0,blade:0x8a7a20,bladeCol:0xf4ecc8,scale:1.08,mt:.45},
 {id:'ranger',name:'Forest Warden',armor:0x2d4a2d,trim:0x9ac46a,skin:0xb89070,cape:0x2c5a2c,plume:0x9ac46a,blade:0x2a7a3a,bladeCol:0xd0e8d0,scale:1.0,mt:.6},
 {id:'frost',name:'Frost Guard',armor:0x9fb4cc,trim:0xe8f4ff,skin:0xe0c8b8,cape:0x2a6aa0,plume:0xbfe0ff,blade:0x3aa0ff,bladeCol:0xe8f8ff,scale:1.04,mt:.5},
 {id:'crimson',name:'Blood Reaver',armor:0x3a0e10,trim:0xc0302a,skin:0x9a7a6a,cape:0x180404,plume:0xff3a2a,blade:0xa01818,bladeCol:0xd8b0b0,scale:1.12,mt:.75}];
let DES=DESIGNS[0];
const hm={armor:plain(DES.armor,.35,.85),trim:plain(DES.trim,.4,.8),skin:plain(DES.skin,.8)};
const hero=makeRig({armor:hm.armor,trim:hm.trim,skin:hm.skin,sword:true,cape:true,scale:DES.scale,capeCol:DES.cape,plume:DES.plume});
/* saved settings + difficulty table */
const SETK='fortress-settings-v1';
const DEFSET={autosave:'on',diff:'normal',char:'knight',hand:'right',bstyle:'ring',jmode:'fixed',bsize:1,bop:1,pos:{}};
const settings=(()=>{let s={};try{s=JSON.parse(localStorage.getItem(SETK))||{}}catch(e){}const o=Object.assign({},DEFSET,s);if(!o.pos||typeof o.pos!=='object')o.pos={};return o})();
const DIFF={easy:{hp:.7,dmg:.55,spd:.88,cnt:.7,souls:.8},normal:{hp:1,dmg:1,spd:1,cnt:1,souls:1},hard:{hp:1.45,dmg:1.5,spd:1.12,cnt:1.3,souls:1.3}};
const df=()=>DIFF[settings.diff]||DIFF.normal;
const P={pos:new T.Vector3(0,0,22),vel:new T.Vector3(),hp:100,max:100,st:100,souls:0,S:newState(),stT:0,lock:null,wantAtk:0,dead:false,iframe:0,fly:false,fh:0,mp:100,cdPow:0,spd:1,atk:1,dmgMul:1,stRegen:24};
P.S.face=0;P.boost=0;hero.root.position.copy(P.pos);
// sword effects for the fire / lightning powers
hero.fxFire=[0,1,2].map(i=>{const s=new T.Sprite(softMat.clone());s.material.color.setHex(0xff6a1a);s.position.set(0,-.35-i*.3,0);s.scale.set(.5,.7,1);s.visible=false;hero.sword.add(s);return s});
hero.fxBolt=[0,1,2].map(()=>{const s=new T.Sprite(softMat.clone());s.material.color.setHex(0xaad4ff);s.scale.set(.32,.32,1);s.visible=false;hero.sword.add(s);return s});
hero.swLight=new T.PointLight(0xff7020,0,7,2);hero.swLight.position.set(0,-.6,0);hero.sword.add(hero.swLight);
// wings (only visible while flying)
hero.wings=new T.Group();hero.wings.position.set(0,.5,.17);hero.wings.visible=false;hero.tor.add(hero.wings);
const wingMat=new T.MeshBasicMaterial({color:0xcfe8ff,transparent:true,opacity:.8,side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false});
hero.wingP=[1,-1].map(sd=>{const pv=new T.Group();pv.position.set(sd*.1,0,0);for(let i=0;i<5;i++){const len=1.25-i*.17,g=new T.PlaneGeometry(.17,len);g.translate(0,len/2,0);const m=new T.Mesh(g,wingMat);m.rotation.z=-sd*(.25+i*.3);pv.add(m)}hero.wings.add(pv);return pv});
function swordFx(t){const f=act('fire'),b=act('bolt');
  hero.fxFire.forEach((s,i)=>{s.visible=f;if(f){const k=1+Math.sin(t*18+i*2)*.2;s.scale.set(.5*k,.75*k,1)}});
  hero.fxBolt.forEach(s=>{s.visible=b&&Math.random()<.5;if(s.visible)s.position.set(rand(-.08,.08),-.2-Math.random()*.9,0)});
  let col=DES.blade,ei=.6;
  if(f&&!b){col=0xff5a10;ei=1.3}else if(b&&!f){col=0x6aaaff;ei=1.5+Math.random()*.8}else if(f&&b){col=Math.random()<.5?0xff5a10:0x6aaaff;ei=1.5}
  hero.bladeMat.emissive.setHex(col);hero.bladeMat.emissiveIntensity=ei;hero.swLight.color.setHex(col);hero.swLight.intensity=(f||b)?1.3:0}
function renderPowers(){const el=$('powers');el.innerHTML='';
  POWERS.forEach(p=>{if(!powers.has(p.id))return;const d=document.createElement('div');d.className='pw'+(eqp===p.id?' sel':'');d.textContent=p.icon;d.title=p.name;d.dataset.id=p.id;el.appendChild(d)});
  const pn=$('pwname');if(pn){const p=POWERS.find(x=>x.id===eqp&&powers.has(x.id));pn.textContent=p?p.icon+' '+p.name+' equipped':(powers.size?'Tap a power above to equip it':'')}}
const ownedList=()=>POWERS.filter(p=>powers.has(p.id)).map(p=>p.id);
function equip(id){if(P.dead||transitioning)return;if(id&&!powers.has(id))return;eqp=(eqp===id?'':id);try{localStorage.setItem(SELK,eqp)}catch(e){}
  if(P.fly&&eqp!=='fly')setFly(false);applyStats();buzz(10);const p=POWERS.find(x=>x.id===eqp);banner('',p?p.icon+' '+p.name+' equipped':'Sword only',1300)}
function equipNth(i){const l=ownedList();if(l[i])equip(l[i])}
function cyclePower(){const l=ownedList();if(!l.length)return;const i=l.indexOf(eqp);equip(l[(i+1)%l.length])}
function updPowerBtn(){const p=POWERS.find(x=>x.id===eqp&&powers.has(x.id));$('bP').innerHTML=(p?p.icon:'✨')+'<br><small>'+(p?SHORT[p.id]:'Power')+'</small>'}
function applyStats(){const sw=act('swift');P.spd=(sw?1.3:1)*(P.boost>0?1.5:1);P.atk=sw?.82:1;P.stRegen=sw?33:24;P.dmgMul=1+(level>POWERS.length?(level-POWERS.length)*.08:0);
  const mx=100+(level-1)*10;if(mx!==P.max){P.hp+=mx-P.max;P.max=mx}renderPowers();
  $('bP').style.display=(eqp&&powers.has(eqp)&&eqp!=='fly')?'flex':'none';$('bF').style.display=act('fly')?'flex':'none';$('mp').style.display=powers.size?'block':'none';updPowerBtn()}

/* ---------- enemies ---------- */
const TYPES={
 husk:  {hp:70, spd:3.5,dmg:12,rng:1.9,scale:1,   souls:60,  wind:.55,rec:.7, em:0xff4a10,col:0x2a0e06},
 imp:   {hp:42, spd:6.2,dmg:10,rng:1.7,scale:.82, souls:50,  wind:.3, rec:.5, em:0xff2a50,col:0x2a0610,flameCol:0xff3060,eye:0xffffff,lunge:true},
 brute: {hp:170,spd:2.3,dmg:24,rng:2.5,scale:1.5, souls:200, wind:.85,rec:1.1,em:0xff4a10,col:0x2a0e06,horn:1.5},
 caster:{hp:55, spd:2.6,dmg:14,rng:0,  scale:1,   souls:120, wind:.65,rec:.8, em:0x6a30ff,col:0x10082a,flameCol:0x9a60ff,eye:0xd0a0ff,ranged:true,keep:11},
 boss:  {hp:420,spd:2.6,dmg:30,rng:3.6,scale:2.6, souls:1500,wind:.8, rec:1.0, em:0xff1a00,col:0x180606,flameCol:0xff3a10,eye:0xffffff,horn:2,ranged:true,aoe:5.4}
};
const foes=[],shots=[],fxs=[];
let level=1,wave=0,waves=3,waveWait=1.5,levelClear=false,transitioning=false,portal=null,shake=0;
/* ---------- boss kinds: the boss at the end of every level can be a demon, a knight, a wolf, a dragon or a dinosaur ---------- */
const BOSSKINDS={
 demon:{name:null,sc:2.6,hp:1,spd:1,dmg:1,rng:3.6,aoe:5.4,ranged:true},
 knight:{name:'The Black Knight',sc:2.3,hp:1.15,spd:1.2,dmg:1.15,rng:3.5,aoe:4.2,ranged:false,lunge:true,col:0x20242c,em:0xff2a1a,flameCol:0xff3030},
 wolf:{name:'Fenrir, the Storm Wolf',beast:1,sc:1.6,hp:.95,spd:2.3,dmg:.95,rng:3.4,aoe:4,ranged:false,lunge:true,rad:.8,col:0x2a2a34,em:0xff3a20,flameCol:0xff5030},
 dragon:{name:'Emberwing, the Black Dragon',beast:1,sc:1.45,hp:1.5,spd:.85,dmg:1.05,rng:5.2,aoe:6,ranged:true,mouth:2.3,rad:1.3,wind:1,col:0x7a1810,em:0xff5a10,flameCol:0xff6a20},
 dino:{name:'Tyrant Rex',beast:1,sc:1.55,hp:1.65,spd:1.05,dmg:1.3,rng:4.6,aoe:7.2,ranged:false,rad:1.5,col:0x2e5028,em:0x40a030,flameCol:0xffd040}};
let lastBoss='';
function pickBoss(){const pool=level<=1?['demon','knight']:Object.keys(BOSSKINDS).filter(k=>k!==lastBoss);const k=pool[(Math.random()*pool.length)|0];lastBoss=k;return k}
function bossDef(kind){const K=BOSSKINDS[kind]||BOSSKINDS.demon,B=TYPES.boss,grand=level>0&&level%5===0;      // every 5th level has an ELDER boss: bigger, tougher, worth double souls
  const D=Object.assign({},B,{kind,beast:!!K.beast,scale:K.sc*(grand?1.25:1),hp:Math.round(B.hp*K.hp*(grand?1.35:1)),spd:B.spd*K.spd,dmg:Math.round(B.dmg*K.dmg*(grand?1.15:1)),rng:K.rng,aoe:K.aoe,ranged:!!K.ranged,lunge:!!K.lunge,
    wind:K.wind||B.wind,mouth:K.mouth,rad:K.rad||0,souls:B.souls*(grand?2:1),bossName:K.name||TH.boss,grand});
  if(K.col!=null){D.col=K.col;D.em=K.em;D.flameCol=K.flameCol}return D}
function dressKnight(R){                                   // turns the slim human rig into a heavy black-and-gold knight
  const ST=new T.MeshStandardMaterial({color:0x15171d,roughness:.3,metalness:.85}),GD=new T.MeshStandardMaterial({color:0xc9a040,roughness:.35,metalness:.9}),tor=R.tor,add=(g,geo,m,x,y,z)=>{const q=part(geo,m,x,y,z);g.add(q);return q};
  add(tor,new T.BoxGeometry(.66,.62,.42),ST,0,.32,0);add(tor,new T.BoxGeometry(.08,.6,.44),GD,0,.32,0);add(tor,new T.BoxGeometry(.7,.06,.44),GD,0,.05,0);add(tor,new T.CylinderGeometry(.2,.26,.14,10),ST,0,.64,0);
  [1,-1].forEach(s=>{const pd=add(tor,new T.SphereGeometry(.2,12,8),ST,s*.4,.55,0);pd.scale.set(1.15,.8,1.25);const rm=add(tor,new T.TorusGeometry(.2,.03,6,14),GD,s*.4,.52,0);rm.rotation.x=Math.PI/2;
    add(R[s>0?'rA':'lA'],new T.CylinderGeometry(.1,.09,.3,8),ST,0,-.17,0);add(R[s>0?'rF':'lF'],new T.CylinderGeometry(.095,.08,.3,8),ST,0,-.16,0);add(R[s>0?'rF':'lF'],new T.CylinderGeometry(.11,.11,.05,8),GD,0,-.02,0);
    add(R[s>0?'rT':'lT'],new T.CylinderGeometry(.13,.1,.44,8),ST,0,-.24,0);add(R[s>0?'rS':'lS'],new T.CylinderGeometry(.1,.085,.44,8),ST,0,-.24,0);add(R[s>0?'rS':'lS'],new T.CylinderGeometry(.115,.115,.05,8),GD,0,0,0);
    const ts=add(R.hips,new T.BoxGeometry(.2,.3,.06),ST,s*.17,-.2,-.15);ts.rotation.x=-.2});
  add(R.hips,new T.BoxGeometry(.5,.07,.3),GD,0,.03,0);add(R.hips,new T.BoxGeometry(.12,.12,.04),GD,0,0,-.16);
  const hd=R.head;[1,-1].forEach(s=>{const hn=add(hd,new T.ConeGeometry(.045,.42,6),ST,s*.12,.22,.02);hn.rotation.z=-s*.75;hn.rotation.x=-.2;add(hd,new T.BoxGeometry(.04,.3,.04),GD,s*.115,.04,-.12)});
  add(hd,new T.BoxGeometry(.04,.22,.3),GD,0,.2,.02);add(hd,new T.BoxGeometry(.18,.16,.05),ST,0,-.04,-.14);
  if(R.cape)R.cape.scale.set(1.5,1.3,1)}
function makeBeast(kind){
  const R={beast:kind,legs:[],tail:[],wings:[]},root=new T.Group(),body=new T.Group();root.add(body);R.root=root;R.body=body;
  const M=(c,o)=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:.8},o||{}));
  const SPH=new T.SphereGeometry(1,10,7);                    // one shared rounded shape, stretched into every body part
  const K=plain(0x141010,.9),TT=plain(0xf0ead8,.4),CL=plain(0x2a2420,.5);
  const ell=(g,rx,ry,rz,m,x,y,z)=>{const q=part(SPH,m,x,y,z);q.scale.set(rx,ry,rz);g.add(q);return q};
  const cn=(g,r,h,m,x,y,z,rx,rz)=>{const q=part(new T.ConeGeometry(r,h,6),m,x,y,z);q.rotation.x=rx||0;q.rotation.z=rz||0;g.add(q);return q};
  const cd=(g,r,h,m,p,dir)=>{const d=new T.Vector3(dir[0],dir[1],dir[2]).normalize(),q=part(new T.ConeGeometry(r,h,6),m,p[0]+d.x*h/2,p[1]+d.y*h/2,p[2]+d.z*h/2);q.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d);g.add(q);return q};
  const bone=(g,a,b,r0,r1,m)=>{const A=new T.Vector3(a[0],a[1],a[2]),B=new T.Vector3(b[0],b[1],b[2]),d=B.clone().sub(A),len=d.length(),q=part(new T.CylinderGeometry(r1,r0,len,6),m,0,0,0);q.position.copy(A.clone().add(B).multiplyScalar(.5));q.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());g.add(q);return q};
  const tri=(g,a,b,c,m)=>{const geo=new T.BufferGeometry().setFromPoints([new T.Vector3(a[0],a[1],a[2]),new T.Vector3(b[0],b[1],b[2]),new T.Vector3(c[0],c[1],c[2])]);geo.computeVertexNormals();const q=new T.Mesh(geo,m);q.castShadow=true;g.add(q);return q};
  const leg=(g,x,y,z,len,r0,r1,ph,amp,A,o)=>{o=o||{};const h=new T.Group();h.position.set(x,y,z);g.add(h);
    if(o.thigh)ell(h,o.thigh[0],o.thigh[1],o.thigh[2],A,0,-o.thigh[1]*.45,0);
    h.add(limb(len,r0,r1,A));const kn=new T.Group();kn.position.y=-len;h.add(kn);kn.add(limb(len*.9,r1,r1*.65,A));
    const fl=o.foot||[r1*1.7,r1*.7,r1*3];ell(kn,fl[0],fl[1],fl[2],K,0,-len*.9,-fl[2]*.35);
    for(let i=-1;i<=1;i++)cn(kn,.05*(o.claw||1),.22*(o.claw||1),CL,i*fl[0]*.6,-len*.9,-fl[2]*1.25,-Math.PI/2);
    R.legs.push({g:h,phase:ph,amp,kn})};
  const chainTail=(g,x,y,z,n,r0,len,m,shrink,spk)=>{let p=g,r=r0;for(let i=0;i<n;i++){const s=new T.Group();s.position.set(i?0:x,i?0:y,i?len:z);p.add(s);ell(s,r,r*.9,len*.62,m,0,0,len*.4);if(spk)cn(s,r*.32,r*.9,spk,0,r*.95,len*.3,-.25);R.tail.push(s);p=s;r*=shrink}return p};
  if(kind==='wolf'){            // silver storm wolf: lean hunter, thick white ruff, electric-blue eyes and spine spikes, long fangs
    const FUR=M(0x8d95a6),DK=M(0x3a4052),WH=M(0xdde5f0),BL=M(0x2a9cff,{emissive:0x2a9cff,emissiveIntensity:.9}),EY=new T.MeshBasicMaterial({color:0x6adfff});
    ell(body,.5,.52,1.15,FUR,0,1.32,.15);ell(body,.44,.32,1.0,DK,0,1.52,.12);ell(body,.6,.66,.6,FUR,0,1.38,-.7);ell(body,.44,.3,.95,WH,0,1.02,.1);
    for(let i=0;i<16;i++){const a=i/16*Math.PI*2;cd(body,.12,.55,i%2?WH:FUR,[Math.cos(a)*.5,1.55+Math.sin(a)*.5,-1.0],[Math.cos(a)*.7,Math.sin(a)*.7,-.35])}
    for(let i=0;i<8;i++)cd(body,.07,.34,BL,[0,1.68,-.7+i*.26],[0,1,-.3]);
    ell(body,.38,.42,.6,FUR,0,1.64,-1.1);
    const hd=new T.Group();hd.position.set(0,1.8,-1.55);body.add(hd);R.head=hd;
    ell(hd,.34,.31,.42,FUR,0,0,0);ell(hd,.2,.16,.46,FUR,0,-.07,-.55);ell(hd,.08,.07,.06,K,0,.0,-.98);ell(hd,.24,.08,.12,DK,0,.17,-.25);
    [-1,1].forEach(s=>{cd(hd,.11,.42,FUR,[s*.2,.24,.1],[s*.15,1,.1]);cd(hd,.05,.2,BL,[s*.23,.6,.12],[s*.15,1,.1]);const e=part(new T.BoxGeometry(.1,.055,.04),EY,s*.16,.1,-.36);e.rotation.z=s*.35;hd.add(e);cd(hd,.032,.2,TT,[s*.1,-.2,-.8],[0,-1,0]);cd(hd,.028,.15,TT,[s*.14,-.2,-.62],[0,-1,0])});
    const jw=new T.Group();jw.position.set(0,-.15,-.25);hd.add(jw);R.jaw=jw;ell(jw,.15,.055,.38,WH,0,0,-.26);[-1,1].forEach(s=>cd(jw,.028,.16,TT,[s*.08,.04,-.56],[0,1,0]));
    [[-.32,-.72,0],[.32,-.72,Math.PI],[-.34,.8,Math.PI],[.34,.8,0]].forEach((l,i)=>leg(body,l[0],1.22,l[1],.58,.15,.1,l[2],.9,FUR,{thigh:i>1?[.28,.44,.34]:null,foot:[.15,.08,.26],claw:.9}));
    chainTail(body,0,1.4,1.2,6,.24,.36,FUR,.87,BL);R.tail.forEach(g=>{g.rotation.x=.32});R.headBase=.04;
  }else if(kind==='dragon'){    // black dragon: charcoal scales, glowing red spikes and wing bones, huge swept-back horns, bat wings
    const SC=M(0x22232b,{roughness:.55,metalness:.15}),BE=M(0x7a3d2a),RD=M(0xff2a1a,{emissive:0xff2a1a,emissiveIntensity:.9}),HN=M(0x121216),MB=M(0x3a0c12,{side:T.DoubleSide,emissive:0x2a0508,emissiveIntensity:.5}),EY=new T.MeshBasicMaterial({color:0xff4020});
    ell(body,1.0,.85,1.7,SC,0,1.85,.2);ell(body,.95,.95,.9,SC,0,1.9,-.75);ell(body,.78,.5,1.55,BE,0,1.45,.2);
    for(let i=0;i<10;i++){const z=-1.3+i*.3;cn(body,.12-i*.006,.5-i*.025,RD,0,2.72-i*.015,z,-.15)}
    [[0,2.3,-1.3,.52],[0,2.62,-1.75,.46],[0,3.0,-2.1,.42],[0,3.4,-2.35,.38],[0,3.75,-2.55,.35],[0,4.0,-2.9,.32]].forEach(n=>ell(body,n[3],n[3],n[3]*1.2,SC,n[0],n[1],n[2]));
    for(let i=0;i<5;i++)cn(body,.08,.3,RD,0,2.85+i*.3,-1.75-i*.25,-.5);
    const hd=new T.Group();hd.position.set(0,4.05,-3.25);body.add(hd);R.head=hd;
    ell(hd,.4,.34,.55,SC,0,0,0);ell(hd,.24,.19,.6,SC,0,-.1,-.7);ell(hd,.3,.1,.2,HN,0,.24,-.3);ell(hd,.05,.04,.04,K,.1,-.02,-1.22);ell(hd,.05,.04,.04,K,-.1,-.02,-1.22);
    [-1,1].forEach(s=>{bone(hd,[s*.22,.26,.2],[s*.78,.72,1.25],.1,.012,HN);bone(hd,[s*.3,.12,.2],[s*.7,-.1,.9],.07,.012,HN);cn(hd,.05,.3,RD,s*.4,.0,.25,-1.1,-s*.9);
      const e=part(new T.BoxGeometry(.1,.06,.05),EY,s*.24,.12,-.36);e.rotation.z=s*.3;hd.add(e);for(let k=0;k<5;k++)cn(hd,.03,.15,TT,s*.12,-.2,-.5-k*.14,Math.PI)});
    const jw=new T.Group();jw.position.set(0,-.2,-.32);hd.add(jw);R.jaw=jw;ell(jw,.2,.08,.64,SC,0,0,-.3);for(let k=0;k<5;k++)[-1,1].forEach(s=>cn(jw,.03,.14,TT,s*.12,.09,-.15-k*.14));
    const gl=new T.Sprite(softMat.clone());gl.material.color.setHex(0xff7a20);gl.position.set(0,-.1,-1.2);gl.scale.set(.01,.01,1);hd.add(gl);R.glow=gl;
    [1,-1].forEach(s=>{const w=new T.Group();w.position.set(s*.85,2.55,-.4);body.add(w);w.userData.s=s;const k=.72;
      const P=(x,y,z)=>[s*x*k,y*k,z*k],sh=P(0,0,0),el=P(1.5,1.2,.2),wr=P(3.0,.7,0),tips=[P(5.0,1.7,-1.0),P(5.8,.4,.2),P(5.0,-1.0,1.6),P(3.6,-1.7,2.5)],bd=P(.15,-.9,2.4);
      bone(w,sh,el,.14,.1,SC);bone(w,el,wr,.1,.07,SC);tips.forEach(t=>bone(w,wr,t,.07,.015,RD));
      tri(w,wr,tips[0],tips[1],MB);tri(w,wr,tips[1],tips[2],MB);tri(w,wr,tips[2],tips[3],MB);tri(w,wr,tips[3],bd,MB);tri(w,el,wr,bd,MB);tri(w,sh,el,bd,MB);
      cn(w,.07,.28,RD,wr[0],wr[1]+.08,wr[2],0,-s*.5);R.wings.push(w)});
    [[-.75,-.55,.55],[.75,-.55,.55],[-.85,1.0,1.0],[.85,1.0,1.0]].forEach((l,i)=>leg(body,l[0],1.55,l[1],.62,l[2]*.38,.17,i%3===0?0:Math.PI,.7,SC,{thigh:i>1?[.5,.7,.55]:[.32,.5,.34],foot:[.26,.12,.42],claw:1.5}));
    chainTail(body,0,1.7,1.65,9,.52,.56,SC,.86,RD);R.tail.forEach((g,i)=>{g.rotation.x=.05});
    const sp=new T.Group();sp.position.set(0,0,.5);R.tail[R.tail.length-1].add(sp);tri(sp,[0,.5,0],[0,-.5,0],[0,0,1.0],RD);tri(sp,[.45,0,0],[-.45,0,0],[0,0,1.0],RD);R.headBase=.18;
  }else{                        // tyrant rex: olive-green back, orange belly, huge head full of teeth, thick legs, tiny arms
    const BK=M(0x5b8a2e),MD=M(0x7aa23a),BE=M(0xd8903c),DK=M(0x2e4a1e),EY=new T.MeshBasicMaterial({color:0xffd040});
    const tor=new T.Group();tor.position.set(0,2.05,0);body.add(tor);R.torso=tor;
    ell(tor,.95,.85,1.5,BK,0,0,.1);ell(tor,.8,.45,1.3,BE,0,-.5,.05);ell(tor,.62,.68,.7,BK,0,.35,-1.1);
    for(let i=0;i<7;i++){const q=ell(tor,.5-.03*i,.1,.14,DK,0,.78-i*.018,-.8+i*.35);q.rotation.z=0}
    for(let i=0;i<8;i++)cn(tor,.07,.2,DK,0,.85-i*.02,-1.0+i*.3,-.1);
    ell(tor,.72,.8,.8,BK,0,.4,-1.25);const hd=new T.Group();hd.position.set(0,.7,-1.85);hd.scale.setScalar(1.35);tor.add(hd);R.head=hd;
    ell(hd,.58,.5,.78,BK,0,0,0);ell(hd,.46,.3,.7,MD,0,-.1,-.82);ell(hd,.5,.12,.3,DK,0,.34,-.35);ell(hd,.06,.05,.05,K,.18,.05,-1.5);ell(hd,.06,.05,.05,K,-.18,.05,-1.5);
    [-1,1].forEach(s=>{const e=part(new T.BoxGeometry(.12,.08,.05),EY,s*.42,.2,-.45);hd.add(e);cn(hd,.07,.22,DK,s*.4,.38,-.2,0,-s*.2);for(let k=0;k<6;k++)cn(hd,.05,.2+(k===2?.08:0),TT,s*.32,-.28,-.35-k*.2,Math.PI)});
    const jw=new T.Group();jw.position.set(0,-.3,-.35);hd.add(jw);R.jaw=jw;ell(jw,.38,.14,.85,BE,0,0,-.45);for(let k=0;k<6;k++)[-1,1].forEach(s=>cn(jw,.04,.17,TT,s*.28,.12,-.2-k*.2));
    [-1,1].forEach(s=>{const ar=new T.Group();ar.position.set(s*.62,-.15,-1.0);tor.add(ar);ar.add(limb(.45,.09,.06,BK));for(let i=-1;i<=1;i+=2)cn(ar,.025,.16,CL,i*.03,-.5,-.04,-.6);ar.rotation.x=-.5});
    [-1,1].forEach((s,i)=>leg(body,s*.75,1.9,.3,.95,.3,.2,i?Math.PI:0,.55,BK,{thigh:[.55,.8,.55],foot:[.3,.12,.5],claw:1.6}));
    chainTail(tor,0,0,1.0,7,.6,.7,BK,.84,DK);R.tail.forEach(g=>{g.rotation.x=-.06});R.headBase=0;
  }
  root.traverse(o=>{if(o.isMesh){o.geometry.computeBoundingSphere();if(o.geometry.boundingSphere.radius*Math.max(o.scale.x,o.scale.y,o.scale.z)<.28)o.castShadow=false}});   // tiny parts (teeth, claws, spikes) skip shadows: faster on phones
  scene.add(root);return R}
function poseBeast(R,S,dt,t){
  const sp=S.sp,gait=sp>.04,k=Math.min(1,dt*10);S.ph+=dt*(3+sp*6)*(gait?1:0);const ph=S.ph;
  let bob=Math.abs(Math.sin(ph))*.07*sp+Math.sin(t*1.7)*.012,lunge=0,tilt=0,headX=0,jaw=0,wing=.3+Math.sin(t*1.6)*.08;
  R.legs.forEach(l=>{const a=Math.sin(ph+l.phase)*l.amp*sp;l.g.rotation.x+=(a-l.g.rotation.x)*Math.min(1,dt*14);if(l.kn)l.kn.rotation.x=Math.max(0,-Math.cos(ph+l.phase))*.7*sp});
  if(S.prep){tilt=.22*S.prep;headX=.4*S.prep;jaw=.8*S.prep;wing+=.9*S.prep}                                   // rears back before it strikes
  if(S.at){const a=S.at,u=a.t/a.dur,w=u<.35?0:u<.62?1:Math.max(0,1-(u-.62)/.38);lunge=-.9*w;headX=-.55*w;tilt=-.12*w;jaw=u<.4?.9*(u/.4):Math.max(0,.9*(1-(u-.4)/.3));wing+=.5*w}   // lunges and bites
  if(S.hit>0){tilt+=.15;lunge+=.25}
  R.body.rotation.x+=(tilt-R.body.rotation.x)*k;R.body.position.z+=(lunge-R.body.position.z)*Math.min(1,dt*30);
  if(R.head)R.head.rotation.x+=((headX+(R.headBase||0))-R.head.rotation.x)*k;if(R.jaw)R.jaw.rotation.x=-jaw;
  R.tail.forEach((g,i)=>{g.rotation.y=Math.sin(t*2.2-i*.7)*(.14+sp*.14)});
  R.wings.forEach(w=>{w.rotation.z=w.userData.s*(wing+Math.sin(t*(sp>.2||S.prep?8:3))*(.3+.2*S.prep))});
  if(R.glow){const g=Math.max(S.prep||0,S.at&&S.at.t<.45?.8:0);R.glow.scale.setScalar(.01+g*1.6)}              // the dragon's mouth glows before it breathes fire
  if(S.dead>0){const u=Math.min(1,S.dead/.9);R.body.rotation.z=lerp(0,Math.PI*.46,easeOut(u));R.body.position.y=lerp(bob,-.05,u)}
  else{R.body.rotation.z+=(0-R.body.rotation.z)*k;R.body.position.y=bob}}
function spawn(type,at,kind){
  const isBoss=type==='boss',D=isBoss?bossDef(kind||'demon'):TYPES[type],lm=1+(level-1)*(isBoss?.3:.22),dmm=1+(level-1)*.12,dd=df();
  const dark=plain(D.col,.9),hot=new T.MeshStandardMaterial({color:D.col,emissive:D.em,emissiveIntensity:.55,roughness:.8});
  const sc=D.scale*(isBoss?1:rand(.95,1.1));let rig;
  if(isBoss&&D.kind==='knight'){rig=makeRig({armor:plain(0x22262e,.3,.85),trim:plain(0xa83228,.4,.7),skin:plain(0x3a3a44,.6),sword:true,cape:true,capeCol:0x4a0a0a,plume:0xc02a2a,shield:0x30343c,swordS:1.7,eye:0xff3020,scale:sc});dressKnight(rig)}
  else if(isBoss&&D.beast){rig=makeBeast(D.kind);rig.root.scale.setScalar(sc)}
  else rig=makeRig({armor:hot,trim:dark,skin:hot,demon:true,flames:true,flameCol:D.flameCol,eye:D.eye,horn:D.horn,scale:sc});
  const pos=at?at.clone():new T.Vector3(rand(-28,28),0,rand(-18,2));pushOut(pos,.5);
  const e={rig,S:newState(),pos,hp:Math.round(D.hp*lm*dd.hp),max:Math.round(D.hp*lm*dd.hp),spd:D.spd*(1+Math.min(.3,(level-1)*.04))*dd.spd,dmg:Math.max(1,Math.round(D.dmg*dmm*dd.dmg)),rng:D.rng,type,T:D,sc,
    heavy:type==='brute'||isBoss,boss:isBoss,keep:D.keep||0,st:'idle',tm:0,cd:rand(1,3),dead:false,burn:0,kind:D.kind,bossName:D.bossName,rad:D.rad||0};
  e.S.face=0;rig.root.position.copy(pos);foes.push(e);return e}
function pickType(w){let acc=0;const r=Math.random(),o=[];
  if(level>=3)o.push(['caster',.14]);if(level>=2)o.push(['imp',.22]);if(w>=2&&(level>=2||w>=3))o.push(['brute',.2]);
  for(const [k,p] of o){acc+=p;if(r<acc)return k}return 'husk'}
function nextWave(){wave++;const last=wave===waves,n=Math.max(2,Math.round((Math.min(15,3+wave*2+(level-1)*2)-(last?2:0))*df().cnt));
  for(let i=0;i<n;i++)spawn(pickType(wave));
  if(last){const bs=spawn('boss',new T.Vector3(0,0,-8),pickBoss());banner(bs.T.grand?'ELDER BOSS':'BOSS',bs.bossName,2800)}else banner('WAVE '+wave,'',1700);
  setWaveText()}
const setWaveText=()=>{$('wave').textContent='Level '+level+' · '+(wave>=waves?'Boss':'Wave '+wave+'/'+waves)};

/* ---------- levels ---------- */
function startLevel(n){
  level=n;powers=new Set(POWERS.slice(0,Math.min(n-1,POWERS.length)).map(p=>p.id));if(eqp===null||(eqp&&!powers.has(eqp)))eqp=ownedList().pop()||'';P.boost=0;applyStats();
  buildArena(n);
  foes.forEach(e=>scene.remove(e.rig.root));foes.length=0;shots.forEach(s=>{scene.remove(s.sp);s.sp.material.dispose()});shots.length=0;
  P.pos.set(0,0,22);P.vel.set(0,0,0);P.lock=null;P.hp=P.max;P.st=100;P.dead=false;P.S.dead=0;P.S.hit=0;P.S.at=null;P.S.roll=null;P.S.face=0;P.iframe=0;yaw=0;P.fly=false;P.fh=0;P.mp=100;setFlyLabel();
  wave=0;waves=3+(n>=4?1:0);levelClear=false;waveWait=2.4;
  const gr=Math.floor((n-1)/THEMES.length);
  banner(TH.name+(gr?' · DEPTH '+(gr+1):''),TH.sub,3400);$('wave').textContent='Level '+n+' · Wave 0/'+waves;$('souls').textContent='Souls '+P.souls;
  autoSave(n);trackBest(n)}
function completeLevel(){
  levelClear=true;const pw=POWERS[level-1];
  if(pw){powers.add(pw.id);eqp=pw.id;try{localStorage.setItem(SELK,eqp)}catch(e){}applyStats()}
  P.hp=P.max;P.st=100;autoSave(level+1);
  banner('LEVEL '+level+' CLEARED',pw?'New power: '+pw.icon+' '+pw.name+' (equipped)<br>'+pw.desc+'<br>Tap the icons at the top-left to switch powers':'Your strength grows… (+8% damage)',5600);
  spawnPortal()}
function spawnPortal(){
  const x=clamp(P.pos.x-Math.sin(yaw)*8,-30,30),z=clamp(P.pos.z-Math.cos(yaw)*8,-30,30),col=0xc07bff,g=new T.Group();
  const ring=new T.Mesh(new T.TorusGeometry(1.5,.16,10,40),new T.MeshBasicMaterial({color:col})),ring2=new T.Mesh(new T.TorusGeometry(1.2,.09,10,40),new T.MeshBasicMaterial({color:0x6df2ff}));
  const disc=new T.Mesh(new T.CircleGeometry(1.4,32),new T.MeshBasicMaterial({color:0x2a0a60,transparent:true,opacity:.6,side:T.DoubleSide}));
  const beam=new T.Mesh(new T.CylinderGeometry(1.2,1.2,26,16,1,true),new T.MeshBasicMaterial({color:col,transparent:true,opacity:.12,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));beam.position.y=10;
  const glow=new T.Sprite(softMat.clone());glow.material.color.setHex(col);glow.scale.set(6,6,1);
  const light=new T.PointLight(col,3,16,1.5);g.add(ring,ring2,disc,glow,light);
  g.position.set(x,groundY(x,z)+1.7,z);g.rotation.y=Math.atan2(P.pos.x-x,P.pos.z-z);
  const bg=new T.Group();bg.position.set(x,groundY(x,z),z);bg.add(beam);beam.position.y=10;
  env.add(g,bg);portal={g,x,z,ring,ring2,light,t:0}}
function goNext(){if(transitioning)return;transitioning=true;buzz(30);$('fade').style.opacity=1;
  setTimeout(()=>{if(!transitioning)return;startLevel(level+1);setTimeout(()=>{$('fade').style.opacity=0;transitioning=false},250)},700)}

/* ---------- input ---------- */
const key={};let yaw=0,pitch=.38,holdAtk=false;let paused=false,editing=false;
const joy={on:false,id:null,x:0,y:0,ox:0,oy:0},look={id:null,x:0,y:0};
let JR=38;   // how far the thumb can push the stick
addEventListener('keydown',e=>{if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();if(!e.repeat){if($('exitDlg').style.display==='flex')closeExit();else if(editing)endEdit();else toggleMenu()}return}
  if(/^(Space|Arrow)/.test(e.code))e.preventDefault();if(paused||editing)return;key[e.code]=1;if(e.code==='Space')roll();if(e.code==='KeyK'||e.code==='KeyL'||e.code==='KeyJ')P.wantAtk=.35;if(e.code==='KeyQ')toggleLock();if(e.code==='KeyE')castPower();if(e.code==='KeyR'&&!e.repeat)cyclePower();
  if(e.code==='KeyF'&&!e.repeat){if(powers.has('fly')&&eqp!=='fly')equip('fly');toggleFly()}const dg=/^Digit([1-6])$/.exec(e.code);if(dg&&!e.repeat)equipNth(+dg[1]-1);if(/^(Space|Arrow)/.test(e.code))e.preventDefault()});
addEventListener('keyup',e=>{key[e.code]=0});
// on-screen buttons. Attack can be HELD to keep swinging. They light up while pressed.
function onBtn(id,down,up){const b=$(id);
  b.addEventListener('pointerdown',e=>{if(editing||paused)return;e.preventDefault();e.stopPropagation();b.classList.add('on');buzz(8);down()});
  ['pointerup','pointercancel','pointerleave'].forEach(n=>b.addEventListener(n,()=>{if(b.classList.contains('on')){b.classList.remove('on');if(up)up()}}))}
onBtn('bA',()=>{holdAtk=true;P.wantAtk=.35},()=>{holdAtk=false});onBtn('bR',roll);onBtn('bL',toggleLock);onBtn('bP',castPower);onBtn('bF',toggleFly);
// the movement stick sits in a fixed spot at the bottom left. Touch it to move; drag anywhere else to turn the camera.
function joyCenter(){const r=$('joy').getBoundingClientRect();if(joy.float&&joy.on)return[joy.cx,joy.cy,r.width/2];return[r.left+r.width/2,r.top+r.height/2,r.width/2]}
function moveStick(e){const c=joyCenter(),dx=e.clientX-c[0],dy=e.clientY-c[1],l=Math.hypot(dx,dy)||1,k=Math.min(1,l/JR),v=k<.12?0:Math.min(1,(k-.12)/.7);
  joy.x=dx/l*v;joy.y=dy/l*v;const m=Math.min(l,JR);$('joy').firstChild.style.transform='translate('+dx/l*m+'px,'+dy/l*m+'px)'}
addEventListener('pointerdown',e=>{if(paused||editing)return;if(e.target.closest&&e.target.closest('.btn,#joy,#tools,#menu,#editbar,#powers,#exitDlg'))return;
  if(e.pointerType!=='mouse'&&!joy.on&&joy.float&&(settings.hand==='left'?e.clientX>innerWidth*.6:e.clientX<innerWidth*.4)){startFloat(e);return}
  if(e.pointerType!=='mouse'&&!joy.on&&!joy.float){const c=joyCenter();if(Math.hypot(e.clientX-c[0],e.clientY-c[1])<c[2]+40){joy.on=true;joy.id=e.pointerId;$('joy').classList.add('on');moveStick(e);return}}
  if(look.id===null){look.id=e.pointerId;look.x=e.clientX;look.y=e.clientY;if(e.pointerType==='mouse'&&e.button===0)P.wantAtk=.35}});
addEventListener('pointermove',e=>{
  if(joy.on&&e.pointerId===joy.id)moveStick(e);
  else if(e.pointerId===look.id){yaw-=(e.clientX-look.x)*.006;pitch=clamp(pitch+(e.clientY-look.y)*.004,.12,.85);look.x=e.clientX;look.y=e.clientY}});
['pointerup','pointercancel'].forEach(n=>addEventListener(n,e=>{
  if(e.pointerId===joy.id){joy.on=false;joy.id=null;joy.x=joy.y=0;$('joy').classList.remove('on');$('joy').firstChild.style.transform=''}
  if(e.pointerId===look.id)look.id=null}));
// stop the phone from zooming, scrolling or opening menus while you play
['gesturestart','gesturechange','gestureend','contextmenu'].forEach(n=>addEventListener(n,e=>e.preventDefault()));
document.addEventListener('touchmove',e=>{if(e.target.closest&&e.target.closest('#menu .panel'))return;e.preventDefault()},{passive:false});
$('exit').addEventListener('click',()=>openExit());
if(TOUCH)$('joy').style.display='block';
if(TOUCH)$('help').textContent='Left stick: move · Right buttons: Attack (hold to keep swinging) / Roll / Lock / Power · Tap the power icons at the top to choose your power · Drag anywhere else to turn the camera';
$('powers').addEventListener('pointerdown',e=>{const d=e.target.closest&&e.target.closest('.pw');if(!d)return;e.preventDefault();e.stopPropagation();if(paused||editing)return;equip(d.dataset.id)});
function toggleLock(){if(P.lock){P.lock=null;return}let best=null,bd=26;foes.forEach(e=>{if(e.dead)return;const d=e.pos.distanceTo(P.pos);if(d<bd){bd=d;best=e}});P.lock=best}

/* ---------- effects ---------- */
function banner(a,b,ms){const m=$('msg');m.innerHTML=a+(b?'<small>'+b+'</small>':'');m.style.opacity=1;clearTimeout(banner.t);if(ms)banner.t=setTimeout(()=>{m.style.opacity=0},ms)}
function dmgText(pos,v,col){const d=document.createElement('div');d.className='dmg';d.textContent=v;if(col)d.style.color=col;document.body.appendChild(d);const v3=pos.clone();v3.y+=2;let t=0;(function f(){t+=.016;v3.y+=.02;const q=v3.clone().project(cam);d.style.left=(q.x*.5+.5)*innerWidth+'px';d.style.top=(-q.y*.5+.5)*innerHeight-t*40+'px';d.style.opacity=1-t/.9;if(t<.9)requestAnimationFrame(f);else d.remove()})()}
function addFx(obj,dur,upd){scene.add(obj);fxs.push({o:obj,t:0,dur,upd})}
function fxStep(dt){for(let i=fxs.length-1;i>=0;i--){const f=fxs[i];f.t+=dt;const u=f.t/f.dur;if(u>=1){scene.remove(f.o);f.o.traverse(c=>{if(c.geometry)c.geometry.dispose();if(c.material)c.material.dispose()});fxs.splice(i,1)}else f.upd(u,f.o)}}
function ring(pos,r,col,dur){const m=new T.Mesh(new T.RingGeometry(.8,1,40),new T.MeshBasicMaterial({color:col,transparent:true,opacity:.8,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending}));
  m.rotation.x=-Math.PI/2;m.position.set(pos.x,pos.y+.12,pos.z);addFx(m,dur||.45,(u,o)=>{o.scale.setScalar(lerp(.3,r,easeOut(u)));o.material.opacity=.8*(1-u)})}
function boltFx(a,b){const g=new T.Group(),pa=a.clone(),pb=b.clone();pa.y+=1.2;pb.y+=1.2;
  for(let k=0;k<3;k++){const pts=[];for(let i=0;i<=7;i++){const u=i/7,p=pa.clone().lerp(pb,u);if(i>0&&i<7){p.x+=rand(-.45,.45);p.y+=rand(-.45,.45);p.z+=rand(-.45,.45)}pts.push(p)}
    g.add(new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:k?0x9fd0ff:0xffffff,transparent:true})))}
  addFx(g,.2,(u,o)=>{o.children.forEach(c=>{c.material.opacity=1-u})})}
function shoot(from,dir,dmg,col,spd){const sp=new T.Sprite(softMat.clone());sp.material.color.setHex(col);sp.scale.set(1.2,1.2,1);sp.position.copy(from);scene.add(sp);shots.push({sp,vx:dir.x*spd,vz:dir.z*spd,life:4,dmg})}
function updateShots(dt){for(let i=shots.length-1;i>=0;i--){const s=shots[i],p=s.sp.position;p.x+=s.vx*dt;p.z+=s.vz*dt;s.life-=dt;s.sp.scale.setScalar(1.2+Math.sin(clock*20+i)*.15);
  let gone=s.life<=0||Math.abs(p.x)>39||Math.abs(p.z)>39||colliders.some(c=>Math.hypot(p.x-c.x,p.z-c.z)<c.r);
  if(!gone&&!P.dead&&Math.hypot(p.x-P.pos.x,p.z-P.pos.z)<.85){hurtPlayer(s.dmg,p,true);gone=true}
  if(gone){scene.remove(s.sp);s.sp.material.dispose();shots.splice(i,1)}}}

/* ---------- combat ---------- */
function aimAssist(){const S=P.S,f=fwd(S.face);let best=null,bs=1e9;
  foes.forEach(e=>{if(e.dead)return;const dx=e.pos.x-P.pos.x,dz=e.pos.z-P.pos.z,d=Math.hypot(dx,dz);if(d>4.6)return;const dot=(dx*f[0]+dz*f[1])/(d||1);if(d>1.6&&dot<.2)return;const s=d-dot*2;if(s<bs){bs=s;best=e}});
  if(best)S.face=heading(best.pos.x-P.pos.x,best.pos.z-P.pos.z)}           // your swing turns toward the nearest demon in front of you
function startAttack(){const S=P.S;if(P.dead||S.roll||S.hit>0||transitioning||P.fly)return;const chain=S.at&&S.at.t>S.at.dur*.55;if(S.at&&!chain)return;if(P.st<14)return;
  if(!P.lock)aimAssist();
  const kind=S.at?(S.at.kind+1)%3:0;P.st-=kind===2?24:16;P.stT=.7;S.at={t:0,dur:(kind===2?.85:.62)*P.atk,kind:kind===2?0:kind,heavy:kind===2,hits:new Set()}}
function roll(){const S=P.S;if(P.dead||S.roll||S.hit>0||P.st<20||transitioning||P.fly)return;P.st-=20;P.stT=.7;S.at=null;
  const m=moveInput();let d=Math.hypot(m[0],m[1])>.1?m:fwd(S.face);const l=Math.hypot(d[0],d[1])||1;S.roll={t:0,dur:.55,dx:d[0]/l,dz:d[1]/l};P.iframe=.5;S.face=heading(S.roll.dx,S.roll.dz)}
function moveInput(){let f=(key.KeyW||key.ArrowUp?1:0)-(key.KeyS||key.ArrowDown?1:0)-joy.y,r=(key.KeyD||key.ArrowRight?1:0)-(key.KeyA||key.ArrowLeft?1:0)+joy.x;
  const fx=-Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=-Math.sin(yaw);let x=fx*f+rx*r,z=fz*f+rz*r;const l=Math.hypot(x,z);if(l>1){x/=l;z/=l}return[x,z]}
function hurtPlayer(n,from,ranged){if(P.dead||P.iframe>0||transitioning||(P.fly&&!ranged))return;P.hp-=n;P.S.hit=.35;P.S.at=null;dmgText(P.pos,n,'#ff6a5a');shake=Math.max(shake,.25);buzz(40);const d=P.pos.clone().sub(from);d.y=0;d.normalize().multiplyScalar(3.5);P.vel.add(d);
  if(P.hp<=0){P.hp=0;P.dead=true;holdAtk=false;setFly(false);P.S.dead=.001;P.S.roll=null;banner('YOU DIED','Press Space or tap Roll to rise again');buzz([80,40,120])}}
function respawn(){P.hp=P.max;P.st=100;P.mp=100;P.fh=0;P.dead=false;P.S.dead=0;P.S.hit=0;P.pos.set(0,0,22);P.lock=null;banner('',0,10);$('msg').style.opacity=0;
  shots.forEach(s=>{scene.remove(s.sp);s.sp.material.dispose()});shots.length=0;foes.forEach(e=>{if(!e.dead){e.st='idle';e.S.prep=0;e.S.at=null}})}
function pushOut(pos,r){colliders.forEach(c=>{const dx=pos.x-c.x,dz=pos.z-c.z,d=Math.hypot(dx,dz),m=c.r+r;if(d<m&&d>.001){pos.x=c.x+dx/d*m;pos.z=c.z+dz/d*m}});pos.x=clamp(pos.x,-37,37);pos.z=clamp(pos.z,-37,37)}

function killFoe(e){e.dead=true;e.S.dead=.001;P.souls+=Math.round(e.T.souls*df().souls);$('souls').textContent='Souls '+P.souls;if(P.lock===e)P.lock=null;
  if(act('drain')){const h=e.boss?40:10;P.hp=Math.min(P.max,P.hp+h);dmgText(P.pos,'+'+h,'#7aff9a')}}
function hitFoe(e,dm,o){o=o||{};if(e.dead)return;e.hp-=dm;dmgText(e.pos,dm,o.col);e.flash=.12;
  if(o.react!==false){if(e.boss)e.S.hit=.1;else{e.S.hit=.3;e.S.prep=0;e.S.at=null;e.st='stagger';e.tm=e.heavy?.28:.5}}
  if(o.kb&&!e.boss)e.pos.add(o.kb);
  if(e.hp<=0){killFoe(e);return}
  if(e.boss&&!e.p2&&e.hp<e.max*.5){e.p2=true;banner('',(e.bossName||TH.boss)+' calls its minions!',2200);for(let i=0;i<3;i++)spawn(level>=2?'imp':'husk',new T.Vector3(e.pos.x+rand(-6,6),0,e.pos.z+rand(-6,6)))}}
function chain(src,dm){const near=foes.filter(o=>o!==src&&!o.dead&&o.pos.distanceTo(src.pos)<8).sort((a,b)=>a.pos.distanceTo(src.pos)-b.pos.distanceTo(src.pos)).slice(0,2);
  near.forEach(o=>{boltFx(src.pos,o.pos);hitFoe(o,Math.max(1,Math.round(dm*.6)),{col:'#9fd0ff'})})}
function quake(){const f=fwd(P.S.face),c=new T.Vector3(P.pos.x+f[0]*1.8,P.pos.y,P.pos.z+f[1]*1.8);ring(c,5.5,0xffb060,.55);shake=Math.max(shake,.35);buzz(30);
  foes.forEach(e=>{if(e.dead)return;const d=e.pos.clone().sub(c);d.y=0;if(d.length()<5.2){hitFoe(e,Math.round(28*P.dmgMul),{kb:d.normalize().multiplyScalar(2.4)})}})}
function crescent(col,r0,r1,arc){return new T.Mesh(new T.RingGeometry(r0,r1,28,1,Math.PI/2-arc/2,arc),new T.MeshBasicMaterial({color:col,transparent:true,opacity:.9,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending}))}
function puff(pos,col,size,dur,rise){const s=new T.Sprite(softMat.clone());s.material.color.setHex(col);s.position.copy(pos);addFx(s,dur,(u,o)=>{o.scale.setScalar(size*(1-u*.5));o.position.y+=rise*.016;o.material.opacity=1-u})}
// every swing shows the powers you own: wind crescent (+ a wind slash that flies out), fire arc, lightning bolts
function slashFx(){const S=P.S,f=fwd(S.face),W=act('swift'),F=act('fire'),B=act('bolt');if(!W&&!F&&!B)return;
  const cols=[];if(W)cols.push(0xd8f4ff);if(F)cols.push(0xff7a20);if(B)cols.push(0x9fd0ff);
  const side=S.at.kind===1,big=S.at.heavy?1.35:1;
  cols.forEach((c,i)=>{const g=new T.Group(),r=(1.55+i*.3)*big,m=crescent(c,r-.17,r,side?1.9:2.3);g.add(m);
    if(side){m.rotation.x=-Math.PI/2;g.position.set(P.pos.x,P.pos.y+1.1,P.pos.z)}
    else{g.position.set(P.pos.x+f[0]*1.2,P.pos.y+.1,P.pos.z+f[1]*1.2);m.rotation.z=rand(-.3,.3)}
    g.rotation.y=S.face;addFx(g,.3,(u,o)=>{o.scale.setScalar(.75+.55*easeOut(u));o.children[0].material.opacity=.9*(1-u)})});
  if(W){const g=new T.Group(),m=crescent(0xe8f8ff,1,1.2,2.2);m.rotation.x=-Math.PI/2;g.add(m);g.position.set(P.pos.x+f[0]*1.3,P.pos.y+1,P.pos.z+f[1]*1.3);g.rotation.y=S.face;scene.add(g);
    pshots.push({g,dx:f[0],dz:f[1],life:.5,hit:new Set(),spd:14,dmg:Math.round(14*P.dmgMul),burn:false})}
  if(F)for(let i=0;i<6;i++){const a=(i/5-.5)*1.8,c=Math.cos(a),sn=Math.sin(a);puff(new T.Vector3(P.pos.x+(f[0]*c-f[1]*sn)*1.7,P.pos.y+1.1,P.pos.z+(f[0]*sn+f[1]*c)*1.7),i%2?0xff8a20:0xffc060,1.6,.45,2.5)}
  if(B){for(let i=0;i<3;i++){const a=rand(-1,1),d=rand(2.2,3.6),c=Math.cos(a),sn=Math.sin(a);
      boltFx(new T.Vector3(P.pos.x+f[0]*.8,P.pos.y,P.pos.z+f[1]*.8),new T.Vector3(P.pos.x+(f[0]*c-f[1]*sn)*d,P.pos.y+rand(-.3,.5),P.pos.z+(f[0]*sn+f[1]*c)*d))}
    let best=null,bd=7.5;foes.forEach(e=>{if(e.dead)return;const dx=e.pos.x-P.pos.x,dz=e.pos.z-P.pos.z,d=Math.hypot(dx,dz);if(d<bd&&(dx*f[0]+dz*f[1])/(d||1)>0){bd=d;best=e}});
    if(best){boltFx(P.pos,best.pos);hitFoe(best,Math.round(15*P.dmgMul),{col:'#9fd0ff',react:false})}}}
function swordHits(){const S=P.S,f=fwd(S.face);if(!S.at.slashed){S.at.slashed=true;slashFx()}
  foes.forEach(e=>{if(e.dead||S.at.hits.has(e))return;const d=e.pos.clone().sub(P.pos);d.y=0;const dist=d.length();if(dist>2.9+(e.heavy?.4:0)+(e.boss?.9:0)+(e.rad||0))return;
    if(dist>.8&&(d.x*f[0]+d.z*f[1])/dist<.35)return;S.at.hits.add(e);
    let dm=(S.at.heavy?38:22)*rand(.9,1.15)*P.dmgMul;if(act('fire'))dm*=1.25;dm=Math.round(dm);
    hitFoe(e,dm,{kb:d.normalize().multiplyScalar(e.heavy?.4:1.1)});buzz(12);P.mp=Math.min(100,P.mp+4);
    if(!e.dead&&act('fire')){e.burn=3;e.burnDps=Math.round(8*P.dmgMul)}
    if(act('bolt'))chain(e,dm)});
  if(S.at.heavy&&act('quake')&&!S.at.quaked){S.at.quaked=true;quake()}}

/* ---------- active powers: the Power button (fire wave + thunderstorm) and Wings ---------- */
const pshots=[];
function skyBolt(pos){const g=new T.Group(),top=new T.Vector3(pos.x+rand(-.6,.6),17,pos.z+rand(-.6,.6));
  for(let k=0;k<3;k++){const pts=[];for(let i=0;i<=9;i++){const p=top.clone().lerp(pos,i/9);if(i>0&&i<9){p.x+=rand(-.7,.7);p.z+=rand(-.7,.7)}pts.push(p)}
    g.add(new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:k?0x9fd0ff:0xffffff,transparent:true})))}
  const fl=new T.Sprite(softMat.clone());fl.material.color.setHex(0xbfe0ff);fl.scale.set(4,4,1);fl.position.set(pos.x,pos.y+.8,pos.z);g.add(fl);
  addFx(g,.35,(u,o)=>{o.children.forEach(c=>{c.material.opacity=1-u})})}
function thunder(){const c=foes.filter(e=>!e.dead&&e.pos.distanceTo(P.pos)<17).sort((a,b)=>a.pos.distanceTo(P.pos)-b.pos.distanceTo(P.pos)).slice(0,5);
  c.forEach(e=>{skyBolt(e.pos);ring(e.pos,2.6,0x9fd0ff,.4);hitFoe(e,Math.round(42*P.dmgMul),{col:'#9fd0ff'});
    if(!e.dead){if(!e.boss){e.st='stagger';e.tm=1}if(act('fire')){e.burn=3;e.burnDps=Math.round(8*P.dmgMul)}}});
  if(c.length){shake=Math.max(shake,.4);buzz([30,30,50])}return c.length>0}
function fireWave(){const f=fwd(P.S.face),g=new T.Group();
  [0xffd070,0xff8a20,0xff5a10,0xff4a10,0xc83a10].forEach((c,i)=>{const s=new T.Sprite(softMat.clone());s.material.color.setHex(c);const z=2.6-i*.35;s.scale.set(z,z,1);s.position.set(-f[0]*i*.55,0,-f[1]*i*.55);g.add(s)});
  g.position.set(P.pos.x+f[0]*1.2,P.pos.y+P.fh+1.2,P.pos.z+f[1]*1.2);scene.add(g);
  pshots.push({g,dx:f[0],dz:f[1],life:1.05,hit:new Set(),flick:true});ring(P.pos,2,0xff8a30,.35)}
function updatePShots(dt){for(let i=pshots.length-1;i>=0;i--){const s=pshots[i],p=s.g.position;p.x+=s.dx*(s.spd||17)*dt;p.z+=s.dz*(s.spd||17)*dt;s.life-=dt;
  if(s.flick)s.g.children.forEach((c,k)=>{c.scale.setScalar((2.6-k*.35)*(1+Math.sin(clock*25+k*2)*.12))});
  foes.forEach(e=>{if(e.dead||s.hit.has(e))return;if(Math.hypot(e.pos.x-p.x,e.pos.z-p.z)<1.6+(e.boss?1.4:e.heavy?.5:0)+(e.rad||0)){s.hit.add(e);
    hitFoe(e,s.dmg||Math.round(34*P.dmgMul),{kb:new T.Vector3(s.dx,0,s.dz).multiplyScalar(e.heavy?.3:1.5)});if(!e.dead&&s.burn!==false){e.burn=4;e.burnDps=Math.round(10*P.dmgMul)}}});
  const blocked=colliders.some(c=>Math.hypot(p.x-c.x,p.z-c.z)<c.r+.2)||Math.abs(p.x)>39||Math.abs(p.z)>39;
  if(s.life<=0||blocked){if(blocked)ring(new T.Vector3(p.x,p.y-1.1,p.z),2.2,0xff8a30,.3);scene.remove(s.g);s.g.children.forEach(c=>{if(c.isMesh)c.geometry.dispose();c.material.dispose()});pshots.splice(i,1)}}}
const PCOST={bolt:40,fire:40,swift:30,drain:40,quake:35};
function windWave(){const f=fwd(P.S.face),g=new T.Group();
  [0xffffff,0xcfeaff,0x9fd0ff,0x7ab4ff,0x5a8ae0].forEach((c,i)=>{const sp=new T.Sprite(softMat.clone());sp.material.color.setHex(c);const z=2.4-i*.3;sp.scale.set(z,z,1);sp.position.set(-f[0]*i*.5,0,-f[1]*i*.5);g.add(sp)});
  g.position.set(P.pos.x+f[0]*1.2,P.pos.y+P.fh+1.2,P.pos.z+f[1]*1.2);scene.add(g);
  pshots.push({g,dx:f[0],dz:f[1],life:.9,hit:new Set(),flick:true,burn:false,spd:22,dmg:Math.round(26*P.dmgMul)})}
function gale(){P.boost=4;applyStats();ring(P.pos,2.8,0x9fe8ff,.5);windWave();return true}                       // Wind Step: 4 seconds of extra speed + a wind slash
function bloodPulse(){const c=foes.filter(e=>!e.dead&&e.pos.distanceTo(P.pos)<7.5);let got=0;ring(P.pos,7.5,0xff4a5a,.5);   // Soul Drinker: drain every demon around you
  c.forEach(e=>{const dm=Math.round(30*P.dmgMul);hitFoe(e,dm,{col:'#ff7a8a'});got+=dm});
  if(got){const h=Math.min(P.max-P.hp,Math.round(got*.35));P.hp+=h;if(h>0)dmgText(P.pos,'+'+h,'#7aff9a');shake=Math.max(shake,.25)}return c.length>0}
function quakeAll(){const c=P.pos.clone();ring(c,6.5,0xffb060,.6);shake=Math.max(shake,.45);buzz(40);                 // Earthbreaker: a shockwave all around you
  foes.forEach(e=>{if(e.dead)return;const d=e.pos.clone().sub(c);d.y=0;if(d.length()<6.3){hitFoe(e,Math.round(36*P.dmgMul),{kb:d.normalize().multiplyScalar(2.6)})}});return true}
function castPower(){const id=eqp;if(P.dead||transitioning||P.cdPow>0||!id||!powers.has(id))return;
  if(id==='fly'){toggleFly();return}
  if(P.mp<PCOST[id]){dmgText(P.pos,'Power low','#9fb0ff');return}
  let ok=true;if(id==='bolt')ok=thunder();else if(id==='fire')fireWave();else if(id==='swift')ok=gale();else if(id==='drain')ok=bloodPulse();else if(id==='quake')ok=quakeAll();
  if(!ok){dmgText(P.pos,'No target','#9fb0ff');return}
  P.mp-=PCOST[id];P.cdPow=.6;P.S.at={t:0,dur:.38,kind:1,fx:true,hits:new Set()};buzz(25)}
const FLYLBL='🦅<br><small>Fly</small>',LANDLBL='🦅<br><small>Land</small>';
function setFlyLabel(){$('bF').innerHTML=P.fly?LANDLBL:FLYLBL}
function setFly(v){if(P.fly===v)return;P.fly=v;P.S.at=null;P.S.roll=null;if(v){ring(P.pos,2.4,0xcfe8ff,.5);buzz(20)}setFlyLabel()}
function toggleFly(){if(!act('fly')||P.dead||transitioning)return;if(P.fly)setFly(false);else if(P.mp>=15)setFly(true);else dmgText(P.pos,'Power low','#9fb0ff')}

function updatePlayer(dt,t){
  const S=P.S;P.iframe=Math.max(0,P.iframe-dt);P.stT-=dt;if(P.stT<=0)P.st=Math.min(100,P.st+P.stRegen*dt);S.hit=Math.max(0,S.hit-dt);
  if(P.boost>0){P.boost-=dt;if(P.boost<=0)applyStats()}
  P.fh+=((P.fly?4.2:0)-P.fh)*Math.min(1,dt*5);P.cdPow=Math.max(0,P.cdPow-dt);
  if(P.fly){P.mp-=10*dt;if(P.mp<=0){P.mp=0;setFly(false)}}else P.mp=Math.min(100,P.mp+(act('swift')?9:7)*dt);
  if(transitioning){P.vel.set(0,0,0);S.sp=0;pose(hero,S,dt,t);return}
  if(P.dead){S.dead+=dt;if(S.dead>1.2&&(key.Space||P.wantAtk>0)){respawn()}pose(hero,S,dt,t);return}
  if(holdAtk||key.KeyK||key.KeyL)P.wantAtk=.35;
  if(P.wantAtk>0){P.wantAtk-=dt;startAttack();if(S.at&&S.at.t<.02)P.wantAtk=0}
  const m=moveInput(),MAXV=5.4*P.spd*(P.fly?1.35:1);
  if(S.roll){S.roll.t+=dt;P.vel.x=S.roll.dx*8.4*P.spd;P.vel.z=S.roll.dz*8.4*P.spd;if(S.roll.t>=S.roll.dur){S.roll=null}}
  else if(S.at){S.at.t+=dt;const u=S.at.t/S.at.dur;const f=fwd(S.face),push=!S.at.fx&&u>.35&&u<.62?(S.at.heavy?5.5:4):0;P.vel.x=f[0]*push;P.vel.z=f[1]*push;
    if(!S.at.fx&&u>.38&&u<.55)swordHits();if(S.at.t>=S.at.dur)S.at=null}
  else if(S.hit<=0){P.vel.x+=(m[0]*MAXV-P.vel.x)*Math.min(1,dt*10);P.vel.z+=(m[1]*MAXV-P.vel.z)*Math.min(1,dt*10);
    if(P.lock&&!P.lock.dead){const d=P.lock.pos.clone().sub(P.pos);S.face+=adiff(S.face,heading(d.x,d.z))*Math.min(1,dt*12)}
    else if(Math.hypot(m[0],m[1])>.15)S.face+=adiff(S.face,heading(m[0],m[1]))*Math.min(1,dt*12)}
  else{P.vel.multiplyScalar(.9)}
  P.pos.x+=P.vel.x*dt;P.pos.z+=P.vel.z*dt;pushOut(P.pos,.45);
  const gy=groundY(P.pos.x,P.pos.z);P.pos.y+=(gy-P.pos.y)*Math.min(1,dt*(gy>P.pos.y?14:7));
  S.sp=S.roll||S.at?0:Math.min(1,Math.hypot(P.vel.x,P.vel.z)/MAXV);if(P.lock&&P.lock.dead)P.lock=null;
  if(P.fly){S.sp=0;S.lean=-.32*Math.min(1,Math.hypot(P.vel.x,P.vel.z)/MAXV)-.08}else S.lean=0;
  pose(hero,S,dt,t)}

function updateFoes(dt,t){foes.forEach(e=>{const S=e.S,D=e.T;S.hit=Math.max(0,S.hit-dt);
  if(e.burn>0&&!e.dead){e.burn-=dt;e.bt=(e.bt||0)-dt;if(e.bt<=0){e.bt=.5;hitFoe(e,Math.max(1,Math.round(e.burnDps*.5)),{react:false,col:'#ff9a40'})}}
  if(e.dead){S.dead+=dt;pose(e.rig,S,dt,t);if(S.dead>2.6){scene.remove(e.rig.root);e.gone=true}return}
  const d=P.pos.clone().sub(e.pos);d.y=0;const dist=d.length(),dir=dist>.01?d.clone().divideScalar(dist):d;e.tm-=dt;e.cd-=dt;
  const face=()=>{S.face+=adiff(S.face,heading(dir.x,dir.z))*Math.min(1,dt*(e.st==='chase'?7:3))};
  const mv=k=>{e.pos.x+=dir.x*e.spd*k*dt;e.pos.z+=dir.z*e.spd*k*dt};
  if(e.st==='idle'){S.sp*=.9;if(dist<(e.boss?60:24)&&!P.dead)e.st='chase'}
  else if(e.st==='chase'){face();
    if(P.dead){e.st='idle'}
    else if(D.ranged&&e.cd<=0&&dist<28&&dist>(e.boss?5.5:4)){e.st='castwind';e.tm=D.wind}
    else if(e.keep){                                                       // casters keep their distance
      if(dist<e.keep-3){e.pos.x-=dir.x*e.spd*dt*1.1;e.pos.z-=dir.z*e.spd*dt*1.1;S.sp=Math.min(1,S.sp+dt*5)}
      else if(dist>e.keep+2){mv(1);S.sp=Math.min(1,S.sp+dt*5)}else S.sp*=.8}
    else if(dist>e.rng*.85){mv(1);S.sp=Math.min(1,S.sp+dt*5)}
    else{S.sp*=.8;e.st='wind';e.tm=D.wind}}
  else if(e.st==='wind'){face();S.sp*=.8;S.prep=Math.min(1,S.prep+dt/(D.wind*.8));if(e.tm<=0){e.st='strike';e.tm=.45;S.prep=0;S.at={t:0,dur:.45,kind:0};e.hitDone=false}}
  else if(e.st==='strike'){S.at.t+=dt;if(D.lunge&&S.at.t<.2)mv(2.2);                                    // imps lunge at you
    if(!e.hitDone&&S.at.t>.2){e.hitDone=true;
      if(e.boss){ring(e.pos,D.aoe,0xff5a20,.5);shake=Math.max(shake,.5);buzz(30);if(dist<D.aoe)hurtPlayer(e.dmg,e.pos)}   // the archdemon's ground slam
      else if(dist<e.rng+.5)hurtPlayer(e.dmg,e.pos)}
    if(e.tm<=0){S.at=null;e.st='recover';e.tm=D.rec}}
  else if(e.st==='castwind'){face();S.sp*=.8;S.prep=Math.min(1,S.prep+dt/(D.wind*.8));
    if(e.tm<=0){const from=e.pos.clone();from.y+=(D.mouth||1.3)*e.sc;from.x+=dir.x*.8;from.z+=dir.z*.8;const a=Math.atan2(dir.z,dir.x),n=e.boss?(e.kind==='dragon'?(level>=4?7:5):(level>=4?5:3)):1;
      for(let i=0;i<n;i++){const aa=a+(i-(n-1)/2)*.3;shoot(from,{x:Math.cos(aa),z:Math.sin(aa)},Math.round(e.dmg*(e.boss?.6:1)),D.flameCol||0xff6a20,e.boss?8:9.5)}
      S.prep=0;S.at={t:0,dur:.4,kind:0};e.st='cast';e.tm=.4;e.cd=rand(2.4,4)*(e.boss?.8:1)}}
  else if(e.st==='cast'){S.at.t+=dt;if(e.tm<=0){S.at=null;e.st='recover';e.tm=D.rec}}
  else if(e.st==='recover'){S.sp*=.9;if(e.tm<=0)e.st='chase'}
  else if(e.st==='stagger'){if(e.tm<=0)e.st='chase'}
  foes.forEach(o=>{if(o!==e&&!o.dead){const q=e.pos.clone().sub(o.pos);q.y=0;const l=q.length();if(l<1.3&&l>.01){e.pos.addScaledVector(q.divideScalar(l),(1.3-l)*.5)}}});
  pushOut(e.pos,.5);e.pos.y+=(groundY(e.pos.x,e.pos.z)-e.pos.y)*Math.min(1,dt*10);if(e.st==='stagger')S.sp=0;
  pose(e.rig,S,dt,t);if(e.flash>0){e.flash-=dt}});
  for(let i=foes.length-1;i>=0;i--)if(foes[i].gone)foes.splice(i,1)}

/* ---------- camera + loop ---------- */
const cp=new T.Vector3();let last=performance.now(),clock=0;
function frame(now){const dt=Math.min(.05,(now-last)/1000);last=now;if(paused){ren.render(scene,cam);requestAnimationFrame(frame);return}clock+=dt;
  updatePlayer(dt,clock);updateFoes(dt,clock);updateShots(dt);updatePShots(dt);fxStep(dt);swordFx(clock);
  hero.root.position.copy(P.pos);hero.root.position.y+=P.fh+(P.fh>.5?Math.sin(clock*3)*.15:0);hero.root.rotation.y=P.S.face;
  hero.wings.visible=P.fh>.2;if(hero.wings.visible){const fl=Math.sin(clock*(P.fly?9:4))*.5;hero.wingP[0].rotation.y=.35+fl*.6;hero.wingP[1].rotation.y=-.35-fl*.6;hero.wings.scale.setScalar(.45+.55*Math.min(1,P.fh/4))}foes.forEach(e=>{e.rig.root.position.copy(e.pos);e.rig.root.rotation.y=e.S.face});
  // waves -> boss -> level cleared -> portal
  if(!foes.some(e=>!e.dead)&&!P.dead&&!levelClear&&!transitioning){waveWait-=dt;if(waveWait<=0){if(wave>=waves)completeLevel();else nextWave();waveWait=4}}else waveWait=Math.max(waveWait,levelClear?0:3);
  const ph=$('phint');
  if(portal){portal.t+=dt;portal.ring.rotation.z+=dt*1.4;portal.ring2.rotation.z-=dt*2;portal.g.scale.setScalar(1+Math.sin(portal.t*4)*.04);portal.light.intensity=3+Math.sin(portal.t*7)*.8;
    const dx=portal.x-P.pos.x,dz=portal.z-P.pos.z,dd=Math.hypot(dx,dz);
    if(!transitioning&&!P.dead&&dd<2.2)goNext();
    const fx=-Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=-Math.sin(yaw);
    $('parrow').style.transform='rotate('+Math.atan2(dx*rx+dz*rz,dx*fx+dz*fz)+'rad)';$('pdist').textContent='Portal · '+Math.round(dd)+' m';ph.style.display=transitioning?'none':'flex'}
  else ph.style.display='none';
  const tgt=P.pos.clone();tgt.y+=1.6+P.fh*.8;let cy=yaw;
  if(P.lock&&!P.lock.dead){const d=P.lock.pos.clone().sub(P.pos);const want=heading(d.x,d.z);yaw+=adiff(yaw,want)*Math.min(1,dt*4);cy=yaw}
  const D=6.2,hgt=Math.sin(pitch)*D+1.2,hor=Math.cos(pitch)*D;cp.set(tgt.x+Math.sin(cy)*hor,tgt.y+hgt-1.2,tgt.z+Math.cos(cy)*hor);
  cp.x=clamp(cp.x,-38,38);cp.z=clamp(cp.z,-38,38);cp.y=Math.max(cp.y,.8);cam.position.lerp(cp,Math.min(1,dt*9));
  if(shake>.003){cam.position.x+=rand(-1,1)*shake;cam.position.y+=rand(-1,1)*shake*.6;shake*=Math.pow(.02,dt)}
  cam.lookAt(tgt);
  moon.position.set(P.pos.x-18,P.pos.y+38,P.pos.z-8);moon.target.position.copy(P.pos);
  flames.forEach(f=>{const k=1+Math.sin(clock*13+f.p)*.1+Math.sin(clock*7.3+f.p*2)*.08;f.s.scale.set(f.size*k,f.size*1.5*k,1)});
  lights.forEach(l=>{l.L.intensity=2.6+Math.sin(clock*11+l.p)*.5+Math.sin(clock*5.2+l.p)*.4});
  emberStep(dt);
  $('hp').firstChild.style.width=P.hp/P.max*100+'%';$('st').firstChild.style.width=P.st+'%';$('mp').firstChild.style.width=P.mp+'%';$('bP').classList.toggle('dim',P.mp<40);$('bF').classList.toggle('dim',!P.fly&&P.mp<15);
  const boss=foes.find(e=>e.boss&&!e.dead),bb=$('boss');
  if(boss){bb.style.display='block';$('bossname').textContent=boss.bossName||TH.boss;$('bosshp').firstChild.style.width=Math.max(0,boss.hp/boss.max*100)+'%'}else bb.style.display='none';
  const lk=$('lock');if(P.lock&&!P.lock.dead){const q=P.lock.pos.clone();q.y+=2.4*P.lock.sc;q.project(cam);lk.style.display='block';lk.style.left=(q.x*.5+.5)*innerWidth+'px';lk.style.top=(-q.y*.5+.5)*innerHeight+'px'}else lk.style.display='none';
  ren.render(scene,cam);requestAnimationFrame(frame)}

/* ---------- pause menu, settings, restart ---------- */
const W=el=>parseFloat(getComputedStyle(el).width)||0;
const DIFFNOTE={easy:'Fewer, weaker, slower demons. Great for learning the fortress.',normal:'The intended challenge.',hard:'More, tougher and faster demons that hit harder. Souls are worth more.'};
const saveSettings=()=>{try{localStorage.setItem(SETK,JSON.stringify(settings))}catch(e){}};
const bind=(id,fn)=>$(id).addEventListener('click',e=>{fn();e.currentTarget.blur()});
const hx=n=>'#'+n.toString(16).padStart(6,'0');

function releaseInputs(){holdAtk=false;P.wantAtk=0;for(const k in key)key[k]=0;joy.on=false;joy.id=null;joy.x=joy.y=0;look.id=null;
  $('joy').classList.remove('on');$('joy').firstChild.style.transform='';document.querySelectorAll('.btn.on').forEach(b=>b.classList.remove('on'))}
function setPaused(v){paused=v;if(v)releaseInputs()}
function showView(v){$('vMain').style.display=v==='main'?'block':'none';$('vSet').style.display=v==='set'?'block':'none';$('menu').classList.toggle('set',v==='set')}
function openMenu(v){if(editing)return;$('exitDlg').style.display='none';$('menu').style.display='flex';showView(v||'main');if((v||'main')==='main')loadBoard();setPaused(true);$('bPause').textContent='▶'}
function closeMenu(){$('menu').style.display='none';setPaused(false);disarm();$('bPause').textContent='⏸'}
function toggleMenu(){if($('menu').style.display==='flex')closeMenu();else openMenu('main')}

// "tap again to confirm" for the buttons that throw progress away
let armed=null,armT=0;
function disarm(){if(!armed)return;const b=$(armed);b.textContent=b.dataset.l;b.classList.remove('armed');armed=null;clearTimeout(armT)}
function arm(id,fn){if(armed===id){disarm();fn();return}disarm();armed=id;const b=$(id);b.dataset.l=b.textContent;b.textContent='Tap again to confirm';b.classList.add('armed');armT=setTimeout(disarm,2800)}

// restart
function hardClear(){transitioning=false;$('fade').style.opacity=0;pshots.forEach(s=>scene.remove(s.g));pshots.length=0;fxs.forEach(f=>scene.remove(f.o));fxs.length=0;P.cdPow=0;P.S.lean=0}
function restartLevel(){hardClear();startLevel(level)}
function newGame(){try{localStorage.removeItem(SAVE)}catch(e){}hardClear();P.souls=0;startLevel(1)}

// character design
function applyDesign(){DES=DESIGNS.find(d=>d.id===settings.char)||DESIGNS[0];
  hm.armor.color.setHex(DES.armor);hm.armor.metalness=DES.mt;hm.trim.color.setHex(DES.trim);hm.skin.color.setHex(DES.skin);
  hero.capeMat.color.setHex(DES.cape);hero.plumeMat.color.setHex(DES.plume);hero.bladeMat.color.setHex(DES.bladeCol);hero.root.scale.setScalar(DES.scale)}
$('chars').innerHTML=DESIGNS.map(d=>'<div class="chr" data-id="'+d.id+'"><div class="sw"><i style="background:'+hx(d.armor)+'"></i><i style="background:'+hx(d.trim)+'"></i><i style="background:'+hx(d.cape)+'"></i></div>'+d.name+'</div>').join('');
$('chars').addEventListener('click',e=>{const c=e.target.closest('.chr');if(!c)return;settings.char=c.dataset.id;saveSettings();applySettings()});

// control layout (buttons can be dragged anywhere; positions are saved as fractions of the screen)
const MOVABLE=['bA','bR','bL','bP','bF','joy'];
function applyPos(){MOVABLE.forEach(id=>{const el=$(id),p=settings.pos[id];
  if(p&&!(id==='joy'&&settings.jmode==='float')){const w=W(el);el.style.right=el.style.bottom='auto';el.style.left=clamp(p.l*innerWidth-w/2,0,Math.max(0,innerWidth-w))+'px';el.style.top=clamp(p.t*innerHeight-w/2,0,Math.max(0,innerHeight-w))+'px'}
  else{el.style.left=el.style.top=el.style.right=el.style.bottom=''}})}
addEventListener('resize',applyPos);
function startFloat(e){const j=$('joy'),w=W(j);joy.on=true;joy.id=e.pointerId;joy.cx=e.clientX;joy.cy=e.clientY;j.style.right=j.style.bottom='auto';j.style.left=(e.clientX-w/2)+'px';j.style.top=(e.clientY-w/2)+'px';j.classList.add('on');moveStick(e)}
MOVABLE.forEach(id=>{const el=$(id);let d=null;
  el.addEventListener('pointerdown',e=>{if(!editing)return;e.preventDefault();e.stopPropagation();const r=el.getBoundingClientRect();d={id:e.pointerId,ox:e.clientX-(r.left+r.width/2),oy:e.clientY-(r.top+r.height/2)};el.setPointerCapture(e.pointerId)});
  el.addEventListener('pointermove',e=>{if(!d||e.pointerId!==d.id)return;const w=W(el),cx=clamp(e.clientX-d.ox,w/2,innerWidth-w/2),cy=clamp(e.clientY-d.oy,w/2,innerHeight-w/2);
    el.style.right=el.style.bottom='auto';el.style.left=(cx-w/2)+'px';el.style.top=(cy-w/2)+'px';d.cx=cx;d.cy=cy});
  const end=e=>{if(!d||e.pointerId!==d.id)return;if(d.cx!=null){settings.pos[id]={l:d.cx/innerWidth,t:d.cy/innerHeight};saveSettings()}d=null};
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end)});
function startEdit(){editing=true;document.body.classList.add('editing');$('menu').style.display='none';applyPos()}
function endEdit(){editing=false;document.body.classList.remove('editing');$('menu').style.display='flex';showView('set')}

function applySettings(){const b=document.body,r=document.documentElement.style;
  b.classList.toggle('lefty',settings.hand==='left');b.classList.toggle('jfloat',settings.jmode==='float');
  ['ring','solid','glass','square'].forEach(s=>b.classList.toggle('bs-'+s,settings.bstyle===s));
  r.setProperty('--bs',settings.bsize);r.setProperty('--bo',settings.bop);JR=38*settings.bsize;joy.float=settings.jmode==='float';
  applyDesign();applyPos();
  document.querySelectorAll('.seg').forEach(sg=>sg.querySelectorAll('button').forEach(x=>x.classList.toggle('sel',settings[sg.dataset.key]===x.dataset.v)));
  document.querySelectorAll('.chr').forEach(c=>c.classList.toggle('sel',c.dataset.id===DES.id));
  $('diffnote').textContent=DIFFNOTE[settings.diff]||'';$('sSize').value=settings.bsize;$('sOp').value=settings.bop;$('vSize').textContent=Math.round(settings.bsize*100)+'%'}
document.querySelectorAll('.seg').forEach(sg=>sg.addEventListener('click',e=>{const x=e.target.closest('button');if(!x)return;const k=sg.dataset.key;
  settings[k]=x.dataset.v;if(k==='hand')settings.pos={};saveSettings();applySettings();x.blur()}));
$('sSize').addEventListener('input',e=>{settings.bsize=+e.target.value;saveSettings();applySettings()});
$('sOp').addEventListener('input',e=>{settings.bop=+e.target.value;saveSettings();applySettings()});

bind('bPause',toggleMenu);
bind('bSet',()=>{if($('menu').style.display==='flex'&&$('vSet').style.display==='block')closeMenu();else openMenu('set')});
bind('mSave',()=>{writeSave(level);toast('💾 Game saved at Level '+level)});bind('mResume',closeMenu);bind('mRes2',closeMenu);
bind('mSettings',()=>{disarm();showView('set')});bind('mBack',()=>{disarm();showView('main')});
bind('mRestartL',()=>arm('mRestartL',()=>{closeMenu();restartLevel()}));
bind('mNew',()=>arm('mNew',()=>{closeMenu();newGame()}));
bind('mEdit',startEdit);bind('eDone',endEdit);
bind('eReset',()=>{settings.pos={};saveSettings();applyPos()});
bind('mResetC',()=>{Object.assign(settings,{hand:'right',bstyle:'ring',jmode:'fixed',bsize:1,bop:1,pos:{}});saveSettings();applySettings()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!paused&&!editing)openMenu('main')});   // auto-pause when you leave the tab

/* ---------- saving, highest level, leaderboard, leaving the game ---------- */
const snapshot=loadSave();                                   // what the save looked like when you opened the game: "Exit without saving" goes back to this
const API=((location.protocol==='http:'||location.protocol==='https:')?location.origin:'https://loveamon.onrender.com')+'/api';
const autoSave=n=>{if(settings.autosave!=='off')writeSave(n)};
function toast(m){const d=document.createElement('div');d.className='toast';d.textContent=m;document.body.appendChild(d);setTimeout(()=>d.remove(),2200)}
function showBest(){const b=bestRec.level|0;$('best').textContent=b?'🏆 Best: Level '+b:''}
function trackBest(n){if(n>(bestRec.level|0)){bestRec.level=n;bestRec.souls=P.souls;try{localStorage.setItem(BESTK,JSON.stringify(bestRec))}catch(e){}reportScore()}showBest()}
function authHdr(){let t=null;try{t=localStorage.getItem('token')}catch(e){}return t?{Authorization:'Bearer '+t,'Content-Type':'application/json'}:null}
function reportScore(){const h=authHdr();if(!h||typeof fetch!=='function')return;try{fetch(API+'/fortress/score',{method:'PUT',headers:h,body:JSON.stringify({level:bestRec.level|0,souls:Math.max(P.souls,bestRec.souls|0)})}).catch(()=>{})}catch(e){}}
function loadBoard(){const b=$('board');if(!b)return;const h=authHdr();b.textContent=h?'Loading…':'Log in to the app to see the leaderboard.';if(!h||typeof fetch!=='function')return;
  try{fetch(API+'/fortress/top',{headers:h}).then(r=>r.ok?r.json():Promise.reject()).then(d=>{b.textContent='';
    (d.top||[]).forEach((t,i)=>{const r=document.createElement('div');r.className='brow'+(t.me?' me':'');const a=document.createElement('span');a.textContent=(i+1)+'. '+t.name;const c=document.createElement('span');c.textContent='Level '+t.level;r.append(a,c);b.appendChild(r)});
    if(!(d.top||[]).length)b.textContent='No scores yet. Be the first!';
    else if(d.me&&d.me.rank>10){const r=document.createElement('div');r.className='brow me';const a=document.createElement('span');a.textContent='#'+d.me.rank+' You';const c=document.createElement('span');c.textContent='Level '+d.me.level;r.append(a,c);b.appendChild(r)}
  }).catch(()=>{b.textContent='Leaderboard unavailable right now.'})}catch(e){b.textContent='Leaderboard unavailable right now.'}}
function leaveGame(){try{parent.postMessage('fortress-exit','*')}catch(x){}if(parent===window)history.back()}
function openExit(){if(editing)return;disarm();$('menu').style.display='none';$('bPause').textContent='▶';setPaused(true);
  $('exitInfo').innerHTML='You are on <b>Level '+level+'</b> with <b>'+P.souls+'</b> souls.<br>🏆 Highest level you reached: <b>Level '+Math.max(bestRec.level|0,level)+'</b>';$('exitDlg').style.display='flex'}
function closeExit(){$('exitDlg').style.display='none';setPaused(false);$('bPause').textContent='⏸'}
bind('xSave',()=>{writeSave(level);reportScore();leaveGame()});
bind('xNo',()=>{try{if(snapshot&&snapshot.level)localStorage.setItem(SAVE,JSON.stringify(snapshot));else localStorage.removeItem(SAVE)}catch(e){}leaveGame()});   // go back to the save you had when you opened the game
bind('xCancel',closeExit);

/* ---------- go! ---------- */
applySettings();const sv=loadSave();P.souls=sv.souls|0;startLevel(Math.max(1,sv.level|0));showBest();
requestAnimationFrame(t=>{last=t;frame(t)});
window.fortress={P,foes,hero,cam,spawn,scene,get yaw(){return yaw},set yaw(v){yaw=v},key,startAttack,roll,startLevel,completeLevel,nextWave,castPower,toggleFly,get level(){return level},get powers(){return [...powers]},get eqp(){return eqp},hitFoe,killAll(){foes.forEach(e=>{if(!e.dead)hitFoe(e,99999,{react:false})})},equip,cyclePower,equipNth,get best(){return bestRec},openExit,closeExit,pickBoss,get paused(){return paused},
  reset(){newGame()}};
})();
