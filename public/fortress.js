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
const cam=new T.PerspectiveCamera(58,1,.1,320);
const resize=()=>{ren.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.fov=cam.aspect<1?76:58;cam.updateProjectionMatrix()};addEventListener('resize',resize);resize();
const hemi=new T.HemisphereLight(0x8393b8,0x2a1d14,.75);scene.add(hemi);
const moon=new T.DirectionalLight(0xa9bce6,.8);moon.castShadow=true;moon.shadow.mapSize.set(1024,1024);
const sc=moon.shadow.camera;sc.left=sc.bottom=-24;sc.right=sc.top=24;sc.near=1;sc.far=110;scene.add(moon,moon.target);

/* ---------- five parts of Blantyre (time of day, colours, layout) ---------- */
const THEMES=[
 {name:'BLANTYRE CITY CENTRE',sub:'The commercial capital has been overrun. Clear the streets.',boss:'Demon King Soldier',
  bg:0x9cc4e4,fog:.0095,hemi:[0xcfe4ff,0x7a6a50],hi:1.0,moon:0xfff1d6,mi:1.3,ember:0xfff2c0,fire:0xffd28a,fireHue:null,
  ground:'tarmac',night:false,small:false,round:true,trees:9,stalls:3,buses:3,hill:0x4f7a58,
  walls:[0xe8dcc0,0xd8c090,0xa8c4d8,0xe0b0a8,0xf0f0e8,0xa8c8a0,0xc8c0b0]},
 {name:'NDIRANDE HILLSIDE',sub:'Narrow paths and packed houses. Hold the hill.',boss:'Shadow Wolf',
  bg:0xe6c48e,fog:.014,hemi:[0xffe2b0,0x6a4630],hi:.95,moon:0xffc880,mi:1.15,ember:0xffe0a0,fire:0xffc070,fireHue:null,
  ground:'dirt',night:false,small:true,round:false,trees:8,stalls:4,buses:1,hill:0x6a7a48,
  walls:[0xd8a070,0xc8b090,0xb88a68,0xe0d0b0,0x9ab0a0,0xc06a4a,0xd8c8a0]},
 {name:'MANDALA AT DUSK',sub:'Old red brick and long shadows. The church bell tolls.',boss:'Shadow Dragon',
  bg:0xd8805a,fog:.018,hemi:[0xffa878,0x3a2428],hi:.85,moon:0xff9a60,mi:.95,ember:0xffb070,fire:0xff9a50,fireHue:null,
  ground:'tarmac',night:true,small:false,round:false,trees:10,stalls:2,buses:2,hill:0x3a4a48,
  walls:[0xb0603a,0xc07a50,0xa85a38,0xe0c8a0,0xb87a5a]},
 {name:'CHICHIRI MARKET NIGHT',sub:'Lanterns burn between the stalls. Something is hunting the traders.',boss:'Toxic Crocodile',
  bg:0x0e1224,fog:.026,hemi:[0x7a88c0,0x1a1420],hi:.75,moon:0xa9bce6,mi:.8,ember:0xffc070,fire:0xffb060,fireHue:null,
  ground:'dirt',night:true,small:false,round:false,trees:5,stalls:8,buses:2,hill:0x1c2a2c,
  walls:[0xd8c8a8,0xb8a890,0xa0b0c0,0xc8a8a0,0xb0b8a0]},
 {name:'SOCHE MOUNTAIN MIDNIGHT',sub:'Cold mist rolls off the mountain. This is the last stand.',boss:'The Demon King Reborn',
  bg:0x080c18,fog:.03,hemi:[0x6f8ad0,0x141a24],hi:.7,moon:0xbfd0ff,mi:.85,ember:0xaec8ff,fire:0xffc880,fireHue:null,
  ground:'tarmac',night:true,small:false,round:true,trees:12,stalls:1,buses:1,hill:0x16242a,
  walls:[0x8890a0,0xa0a8b0,0x90a0a0,0xa89c98,0x98a0b0]}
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

/* ---------- Blantyre: streets, shopfronts, minibuses, markets ---------- */
const RN=Math.random,pk=a=>a[(RN()*a.length)|0];
const cloudMat=new T.SpriteMaterial({map:softTex,color:0xffffff,opacity:.55,transparent:true,depthWrite:false,fog:false});
const moonMat=new T.SpriteMaterial({map:softTex,color:0xdfe8ff,blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false});
const lampMat=spriteMat(glowTex([[0,'rgba(255,240,200,1)'],[.3,'rgba(255,200,120,.7)'],[1,'rgba(255,160,60,0)']]));
function groundTex(style){return tex(1024,(g,w)=>{
  const k=w/80,X=v=>(v+40)*k;
  const noise=(n,a)=>{for(let i=0;i<n;i++){g.fillStyle='rgba('+(RN()<.5?'0,0,0':'255,255,255')+','+RN()*a+')';g.fillRect(RN()*w,RN()*w,1+RN()*2,1+RN()*2)}};
  if(style==='dirt'){
    g.fillStyle='#7a4630';g.fillRect(0,0,w,w);
    for(let i=0;i<260;i++){g.fillStyle='hsla(15,'+(30+RN()*20)+'%,'+(26+RN()*16)+'%,.35)';g.beginPath();g.arc(RN()*w,RN()*w,8+RN()*40,0,7);g.fill()}
    for(let i=0;i<60;i++){g.fillStyle='rgba(70,105,50,'+(.25+RN()*.3)+')';g.beginPath();g.arc(RN()*w,RN()*w,6+RN()*26,0,7);g.fill()}
    g.fillStyle='#a06a48';g.fillRect(X(-7),0,14*k,w);g.fillRect(0,X(3),w,12*k);
    g.fillStyle='rgba(60,30,20,.35)';[-3,-1.6,1.6,3].forEach(x=>g.fillRect(X(x),0,.35*k,w));[5.5,7,11,12.5].forEach(z=>g.fillRect(0,X(z),w,.3*k));
    noise(4000,.25)}
  else{
    g.fillStyle='#7d786c';g.fillRect(0,0,w,w);
    for(let y=0;y<80;y+=1.6)for(let x=0;x<80;x+=1.6){g.fillStyle='hsl(36,6%,'+(40+RN()*10)+'%)';g.fillRect(x*k+1,y*k+1,1.6*k-2,1.6*k-2)}
    g.fillStyle='#34363a';g.fillRect(X(-8),0,16*k,w);g.fillRect(0,X(3),w,12*k);
    noise(6000,.22);
    g.fillStyle='#bdb8aa';g.fillRect(X(-8.15),0,.3*k,w);g.fillRect(X(7.85),0,.3*k,w);
    g.fillStyle='#e8e2c8';
    for(let z=-40;z<40;z+=4){if(z>1&&z<16)continue;g.fillRect(X(-.08),X(z),.16*k,2*k)}
    for(let x=-40;x<40;x+=4){if(x>-9&&x<9)continue;g.fillRect(X(x),X(8.92),2*k,.16*k)}
    g.fillStyle='#ece8dc';for(let x=-7;x<7;x+=1.3)g.fillRect(X(x),X(-20),.7*k,3.2*k)}
})}
function facadeTex(night){
  const pat=[];for(let i=0;i<8;i++)pat.push(RN()<.55);
  const mk=glow=>tex(256,(g,w)=>{
    g.fillStyle=glow?'#000':'#fff';g.fillRect(0,0,w,w);
    if(!glow){for(let i=0;i<500;i++){g.fillStyle='rgba(0,0,0,'+RN()*.07+')';g.fillRect(RN()*w,RN()*w,3,3)}
      const gr=g.createLinearGradient(0,w,0,w*.7);gr.addColorStop(0,'rgba(40,30,20,.35)');gr.addColorStop(1,'rgba(40,30,20,0)');g.fillStyle=gr;g.fillRect(0,w*.7,w,w*.3)}
    for(let r=0;r<2;r++)for(let c=0;c<4;c++){const x=c*64+14,y=r*128+22,lit=night&&pat[r*4+c];
      if(glow){if(lit){g.fillStyle='#ffcf80';g.fillRect(x,y,36,64)}}
      else{g.fillStyle='#cfcabd';g.fillRect(x-3,y-3,42,70);g.fillStyle=lit?'#e8c070':(night?'#141a24':'#5f7c96');g.fillRect(x,y,36,64);
        if(!lit){g.fillStyle='rgba(255,255,255,.18)';g.fillRect(x,y,36,10)}g.fillStyle='#cfcabd';g.fillRect(x+16,y,3,64)}}
  },1,1);
  return{map:mk(false),glow:night?mk(true):null}}
const ironTex=()=>tex(128,(g,w)=>{for(let i=0;i<16;i++){g.fillStyle='hsl(0,0%,'+(70+(i%2)*14)+'%)';g.fillRect(i*8,0,8,w)}},1,1);
function gableGeo(w,d,hr){const s=new T.Shape();s.moveTo(-w/2,0);s.lineTo(w/2,0);s.lineTo(0,hr);s.lineTo(-w/2,0);const g=new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:false});g.translate(0,0,-d/2);return g}
let FACADES=[],IRON=null;
function facadeMat(w,h,col){const m=pk(FACADES),rx=Math.max(1,Math.round(w/10)),ry=Math.max(1,Math.round(h/7));
  const t=m.map.clone();t.needsUpdate=true;t.repeat.set(rx,ry);const o={map:t,color:col,roughness:.92};
  if(m.glow){const e=m.glow.clone();e.needsUpdate=true;e.repeat.set(rx,ry);o.emissiveMap=e;o.emissive=0xffffff;o.emissiveIntensity=1.1}
  return new T.MeshStandardMaterial(o)}
function makeBuilding(grp,x,z,w,d,h,back){
  const add=(geo,mat,px,py,pz,cast)=>{const m=new T.Mesh(geo,mat);m.position.set(px,py,pz);m.castShadow=!!cast;m.receiveShadow=true;grp.add(m);return m};
  add(new T.BoxGeometry(w,h,d),facadeMat(w,h,pk(TH.walls)),x,h/2,z,!back);
  if(TH.small||RN()<.6){const t=IRON.clone();t.needsUpdate=true;t.repeat.set(.25,.25);
    add(gableGeo(w+.6,d+.6,Math.min(w*.28,2.6)),new T.MeshStandardMaterial({map:t,color:pk([0x8a3a22,0x6a7078,0x3a6a64,0x7a2a22,0x9a9aa0]),roughness:.6,metalness:.3,side:T.DoubleSide}),x,h,z,!back)}
  else{add(new T.BoxGeometry(w+.2,.5,d+.2),plain(0x6a6a68,.9),x,h+.25,z,false);
    if(RN()<.4)add(new T.CylinderGeometry(.8,.8,1.3,10),plain(0x2a4a6a,.6),x+rand(-w/3,w/3),h+1.1,z+rand(-d/3,d/3),false)}
  if(back)return;
  const fz=z+d/2;
  if(!TH.small){add(new T.BoxGeometry(w*.7,.9,.2),plain(pk([0xd8352a,0x2a8a3a,0x2a5ac0,0xe8b020,0xf0f0e8]),.5),x,3.9,fz+.1,false);
    const aw=add(new T.BoxGeometry(w*.8,.1,1.4),plain(pk([0xd8352a,0x2a8a3a,0x2a5ac0,0xe8b020]),.8),x,3.0,fz+.7,false);aw.rotation.x=.25}
  add(new T.BoxGeometry(Math.min(3,w*.4),2.5,.2),plain(pk([0x2a2e34,0x6a7a8a,0x5a3a24]),.7),x+rand(-w*.15,w*.15),1.25,fz+.05,false)}
function spot(r){for(let t=0;t<50;t++){const x=rand(-34,34),z=rand(-34,34);if(Math.hypot(x,z-22)<6||Math.hypot(x,z+8)<5)continue;if(colliders.some(c=>Math.hypot(c.x-x,c.z-z)<c.r+r+1.2))continue;return[x,z]}return null}
function grpAt(x,z,ry){const g=new T.Group();g.position.set(x,0,z);g.rotation.y=ry||0;env.add(g);return g}
function gm(g,geo,mat,x,y,z,cast){const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=cast!==false;m.receiveShadow=true;g.add(m);return m}
function tree(x,z,leaf){const s=rand(.9,1.4),g=grpAt(x,z);
  gm(g,new T.CylinderGeometry(.16*s,.26*s,3.2*s,8),plain(0x5a3c24,1),0,1.6*s,0);
  [[0,3.9,0,1.7],[.9,3.3,.4,1.2],[-.8,3.4,-.5,1.3]].forEach(a=>gm(g,new T.IcosahedronGeometry(a[3]*s,1),leaf,a[0]*s,a[1]*s,a[2]*s));
  colliders.push({x,z,r:.6})}
function lamp(x,z,lit){const g=grpAt(x,z),dark=plain(0x2a2c30,.6,.4);
  gm(g,new T.CylinderGeometry(.07,.1,6,8),dark,0,3,0);gm(g,new T.BoxGeometry(1.1,.1,.1),dark,x>0?-.5:.5,6,0);
  const hx=x>0?-1:1;gm(g,new T.BoxGeometry(.5,.18,.3),plain(0xfff2c0,.5),hx,5.92,0,false);
  if(TH.night){const s=new T.Sprite(lampMat);s.position.set(x+hx,5.7,z);s.scale.set(3.6,3.6,1);env.add(s);sources.push({x:x+hx,y:5.6,z});
    if(lit){const L=new T.PointLight(TH.fire,2.4,20,1.5);L.position.set(x+hx,5.4,z);env.add(L)}}
  colliders.push({x,z,r:.3})}
function minibus(x,z,rot){const g=grpAt(x,z,rot),body=plain(0xf2f2ee,.5,.2),band=plain(pk([0x1a4fa0,0xc8352a,0x2a8a3a,0xe8b020]),.5),glass=new T.MeshStandardMaterial({color:0x1a2530,roughness:.2,metalness:.4,emissive:0x0a1018}),tyre=plain(0x111111,.9);
  gm(g,new T.BoxGeometry(4.4,1.2,1.8),body,0,.95,0);gm(g,new T.BoxGeometry(4.42,.22,1.82),band,0,1.0,0);
  gm(g,new T.BoxGeometry(3.9,.8,1.7),body,-.2,1.95,0);gm(g,new T.BoxGeometry(3.7,.5,1.74),glass,-.2,1.95,0,false);
  [[-1.4,.9],[1.4,.9],[-1.4,-.9],[1.4,-.9]].forEach(a=>{const w=gm(g,new T.CylinderGeometry(.36,.36,.25,12),tyre,a[0],.36,a[1]);w.rotation.x=Math.PI/2});
  const c=Math.cos(rot),s=Math.sin(rot);[-1.5,0,1.5].forEach(o=>colliders.push({x:x+c*o,z:z-s*o,r:1.0}))}
function stall(x,z){const g=grpAt(x,z,rand(0,3)),wd=plain(0x7a5a3a,.9),tarp=plain(pk([0xd8352a,0x2a5ac0,0xe8b020,0x2a8a3a,0xe07a30]),.85);
  gm(g,new T.BoxGeometry(2.2,.12,1.1),wd,0,.9,0);[[-1,-.45],[1,-.45],[-1,.45],[1,.45]].forEach(a=>{gm(g,new T.CylinderGeometry(.05,.05,2.5,6),wd,a[0],1.25,a[1]);});
  gm(g,new T.BoxGeometry(2.2,.5,.1),wd,0,.6,.5);
  const roof=gm(g,new T.BoxGeometry(2.8,.08,1.9),tarp,0,2.5,0);roof.rotation.x=.12;
  for(let i=0;i<9;i++)gm(g,new T.SphereGeometry(.13,8,6),plain(pk([0xc83a2a,0xe8c040,0x5a9a3a,0xe07a30]),.7),-.9+i*.225,1.05,rand(-.3,.3),false);
  colliders.push({x,z,r:1.3})}
function crateProp(x,z){const g=grpAt(x,z),k=RN();
  if(k<.4){gm(g,new T.BoxGeometry(1.2,1.2,1.2),wood(1,1),0,.6,0).rotation.y=rand(0,3);colliders.push({x,z,r:.9})}
  else if(k<.7){gm(g,new T.CylinderGeometry(.5,.55,1.1,10),plain(0x3a5a8a,.6,.3),0,.55,0);colliders.push({x,z,r:.6})}
  else{for(let i=0;i<3;i++)gm(g,new T.CylinderGeometry(.35,.4,.9,8),plain(0xd8c8a0,1),(i-1)*.6,.45,rand(-.1,.1));colliders.push({x,z,r:1})}}

function buildArena(L){
  clearEnv();TH=THEMES[(L-1)%THEMES.length];env=new T.Group();scene.add(env);
  scene.background.setHex(TH.bg);scene.fog.color.setHex(TH.bg);scene.fog.density=TH.fog;
  hemi.color.setHex(TH.hemi[0]);hemi.groundColor.setHex(TH.hemi[1]);hemi.intensity=TH.hi;moon.color.setHex(TH.moon);moon.intensity=TH.mi;emberMat.color.setHex(TH.ember);
  flameMat=TH.fireHue==null?flameMat0:spriteMat(fireTex(TH.fireHue));
  woodTex=tex(256,planks,1,1);groundY=()=>0;FACADES=[0,1,2].map(()=>facadeTex(TH.night));IRON=ironTex();
  // ground: roads, pavement, grass beyond
  const floor=new T.Mesh(new T.PlaneGeometry(80,80),std(groundTex(TH.ground)));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;env.add(floor);
  const outer=new T.Mesh(new T.PlaneGeometry(600,600),plain(TH.ground==='dirt'?0x6a4a30:TH.hill,1));outer.rotation.x=-Math.PI/2;outer.position.y=-.03;env.add(outer);
  // two rows of buildings all the way round (rotating one row 4 times)
  for(let s=0;s<4;s++){const grp=new T.Group();grp.rotation.y=s*Math.PI/2;env.add(grp);
    let x=-48;while(x<48){const w=TH.small?rand(5,8):rand(7,13),d=rand(7,11),h=TH.small?rand(3.2,5):rand(6,13);makeBuilding(grp,x+w/2,-39-d/2,w,d,h,false);x+=w+rand(0,.4)}
    x=-52;while(x<52){const w=rand(8,14),d=rand(8,12),h=TH.small?rand(6,9):rand(12,20);makeBuilding(grp,x+w/2,-52-d/2,w,d,h,true);x+=w+rand(0,.5)}}
  // hills and Soche in the distance, clouds or moon in the sky
  for(let i=0;i<14;i++){const a=i/14*Math.PI*2+rand(-.15,.15),r=rand(95,115),sc=rand(24,40);
    const m=new T.Mesh(new T.SphereGeometry(1,12,8),plain(TH.hill,1));m.scale.set(sc,sc*rand(.5,.8),sc);m.position.set(Math.cos(a)*r,-sc*.2,Math.sin(a)*r);env.add(m)}
  if(TH.night){const mo=new T.Sprite(moonMat);mo.position.set(-50,70,-140);mo.scale.set(22,22,1);env.add(mo)}
  else for(let i=0;i<9;i++){const c=new T.Sprite(cloudMat);c.position.set(rand(-160,160),rand(60,90),-rand(80,150));c.scale.set(rand(50,90),rand(14,24),1);env.add(c)}
  // roundabout monument at the crossroads
  if(TH.round){const g=grpAt(0,9);gm(g,new T.CylinderGeometry(2.5,2.6,.4,20),plain(0x4a6a3a,1),0,.2,0,false);gm(g,new T.CylinderGeometry(.9,1.1,.5,10),plain(0xd8d0c0,.8),0,.65,0);gm(g,new T.BoxGeometry(.8,5,.8),plain(0xe0d8c8,.8),0,3.2,0);
    if(TH.night){const s=new T.Sprite(lampMat);s.position.set(0,6,9);s.scale.set(4,4,1);env.add(s);sources.push({x:0,y:6,z:9})}colliders.push({x:0,z:9,r:2.6})}
  // street lamps along the main road
  [[-9,-24],[9,-24],[-9,-2],[9,-2],[-9,20],[9,20]].forEach((p,i)=>lamp(p[0],p[1],i>=2&&i<=5));
  // parked minibuses, trees, market stalls, crates
  for(let i=0;i<TH.buses;i++){const side=i%2?1:-1,z=-30+i*14+rand(-3,3);minibus(side*10.8,z,Math.PI/2+(side>0?0:Math.PI))}
  const leafs=[0x3f7a3a,0x55882f,0x8a5cc0,0x2f6a45].map(c=>plain(c,.9));
  for(let i=0;i<TH.trees;i++){const p=spot(.8);if(p)tree(p[0],p[1],pk(leafs))}
  for(let i=0;i<TH.stalls;i++){const p=spot(1.4);if(p)stall(p[0],p[1])}
  for(let i=0;i<7;i++){const p=spot(1);if(p)crateProp(p[0],p[1])}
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
  else{head.add(part(new T.CylinderGeometry(.135,.145,.2,10),c.armor,0,.03,0));head.add(part(new T.BoxGeometry(.2,.03,.05),plain(0x050505),0,.03,-.13));R.plumeMat=new T.MeshStandardMaterial({color:c.plume||0x8a1d1d,roughness:.8});const pl=part(new T.ConeGeometry(.04,.3,6),R.plumeMat,0,.28,.04);pl.rotation.x=.5;head.add(pl)}
  [[1,'r'],[-1,'l']].forEach(([s,n])=>{
    tor.add(part(new T.SphereGeometry(.11,8,6),c.trim,s*.3,.52,0));
    const sh=new T.Group();sh.position.set(s*.3,.5,0);tor.add(sh);sh.add(limb(.32,.07,.06,c.armor));
    const el=new T.Group();el.position.y=-.32;sh.add(el);el.add(limb(.3,.06,.05,c.armor));
    const hand=new T.Group();hand.position.y=-.3;el.add(hand);hand.add(part(new T.SphereGeometry(.06,6,6),c.skin,0,0,0));R[n+'A']=sh;R[n+'F']=el;R[n+'H']=hand});
  /* ---------- anime armour/detail pass ----------
     Adds layered silhouettes and readable face details without changing the
     existing rig joints, hit boxes, movement, or combat state machine. */
  const detailRoot=new T.Group();tor.add(detailRoot);R.detailRoot=detailRoot;
  // kept on the rig so a design change can recolour them

  const detailMat=(color,metal=.35,rough=.38,emissive=0)=>new T.MeshStandardMaterial({color,metalness:metal,roughness:rough,emissive,emissiveIntensity:emissive?1.15:0});
  const accent=detailMat(c.demon?0x8d1824:(c.trim&&c.trim.color?c.trim.color.getHex():0xc9a45c),.72,.28,c.demon?0x350008:0x17100a);
  const bright=detailMat(c.eye||0xffd47a,.2,.2,c.eye||0xffd47a);
  const darkPlate=detailMat(c.demon?0x10101b:0x252a36,.62,.3);
  const detailMesh=(parent,geo,mat,x,y,z,rx=0,ry=0,rz=0)=>{const o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.castShadow=o.receiveShadow=true;parent.add(o);return o};
  R.accentMat=accent;R.plateMat=darkPlate;
  // layered chest cuirass, central crest and segmented waist armour
  detailMesh(tor,new T.SphereGeometry(1,18,12),darkPlate,0,.31,-.155,.05,0,0).scale.set(.255,.285,.105);
  detailMesh(tor,new T.BoxGeometry(.22,.31,.045),accent,0,.34,-.255,0,0,0);
  detailMesh(tor,new T.OctahedronGeometry(.075,1),bright,0,.39,-.29,0,0,0);
  for(const side of [-1,1]){
    const pa=detailMesh(tor,new T.SphereGeometry(1,12,9),accent,side*.31,.49,-.015,0,0,side*-.16);pa.scale.set(.17,.12,.22);
    const br=detailMesh(tor,new T.BoxGeometry(.12,.22,.07),darkPlate,side*.18,.015,-.16,0,0,side*-.12);br.position.y=.015;
    detailMesh(hips,new T.BoxGeometry(.16,.24,.31),accent,side*.19,-.07,-.015,0,0,side*-.12);
    detailMesh(R[side>0?'rS':'lS'],new T.SphereGeometry(1,12,9),accent,0,-.13,-.015,0,0,0).scale.set(.105,.19,.12);
    detailMesh(R[side>0?'rF':'lF'],new T.BoxGeometry(.13,.17,.11),darkPlate,0,-.17,-.015,0,0,0);
    detailMesh(R[side>0?'rT':'lT'],new T.BoxGeometry(.16,.2,.12),darkPlate,0,-.19,-.015,0,0,0);
  }
  // expressive anime eyes / visor and distinctive head silhouette
  if(c.demon){
    for(const side of [-1,1]){
      const eye=detailMesh(head,new T.SphereGeometry(1,12,8),bright,side*.052,.005,-.112,0,0,side*-.12);eye.scale.set(.035,.022,.018);
      const brow=detailMesh(head,new T.BoxGeometry(.09,.025,.035),darkPlate,side*.052,.045,-.115,0,0,side*-.18);
      detailMesh(head,new T.ConeGeometry(.035,.13,7),accent,side*.12,-.045,-.08,Math.PI,0,side*.2);
    }
  }else{
    // angular anime helmet brow, cheek guards and crest for the player knight
    detailMesh(head,new T.BoxGeometry(.28,.055,.08),accent,0,.085,-.075,0,0,0);
    for(const side of [-1,1])detailMesh(head,new T.ConeGeometry(.055,.19,7),darkPlate,side*.14,-.055,-.025,0,0,side*-.22);
    const visor=detailMesh(head,new T.BoxGeometry(.19,.035,.025),bright,0,.015,-.135,0,0,0);
    visor.material=bright;
  }
  // articulated-looking knee and boot plates; attached to the existing moving limbs
  for(const side of [-1,1]){
    const leg=R[side>0?'rT':'lT'];
    detailMesh(leg,new T.SphereGeometry(1,12,9),accent,0,-.36,-.015,0,0,0).scale.set(.105,.12,.13);
    const foot=detailMesh(R[side>0?'rS':'lS'],new T.BoxGeometry(.17,.11,.22),darkPlate,0,-.42,-.035,0,0,0);
    foot.position.z=-.035;
  }
  if(c.demon){
    // jagged shoulder fins and spine runes make ordinary enemies distinct at a distance
    for(const side of [-1,1]){
      const spike=detailMesh(tor,new T.ConeGeometry(.075,.28,7),accent,side*.43,.61,0,0,0,side*-.42);
      spike.rotation.z=side*-.55;
    }
    for(let i=0;i<3;i++)detailMesh(tor,new T.ConeGeometry(.045,.16,6),darkPlate,-.12+i*.12,.68,.08,0,0,0);
  }
  if(c.cape&&R.cape){
    // extra narrow cloth strips give the cape a layered anime silhouette
    for(const side of [-1,1])detailMesh(R.cape,new T.PlaneGeometry(.16,.72,2,4),accent,side*.17,-.48,-.012,0,0,side*-.08);
  }
  if(c.sword){const g=new T.Group();g.add(part(new T.BoxGeometry(.05,.05,.06),plain(0x3a2a1a),0,0,0));g.add(part(new T.BoxGeometry(.22,.04,.05),c.trim,0,-.05,0));
    const bm=new T.MeshStandardMaterial({color:0xcfd8e6,roughness:.25,metalness:.9,emissive:0x2a4a7a,emissiveIntensity:.6});
    g.add(part(new T.BoxGeometry(.06,1.05,.018),bm,0,-.6,0));if(c.samurai){g.add(part(new T.BoxGeometry(.045,.22,.045),plain(0x2a1a10),0,.11,0));g.add(part(new T.SphereGeometry(.034,6,5),c.trim,0,.23,0))}g.rotation.x=-1.4;R.rH.add(g);R.sword=g;R.swordDefQ=g.quaternion.clone();R.samurai=!!c.samurai;R.bladeMat=bm}
  if(c.cape){const cp=new T.Group();cp.position.set(0,.55,.15);tor.add(cp);R.capeMat=new T.MeshStandardMaterial({color:c.capeCol||0x7a1818,roughness:.9,side:T.DoubleSide});const pm=new T.Mesh(new T.PlaneGeometry(.5,.95,1,3),R.capeMat);pm.position.y=-.475;pm.castShadow=true;cp.add(pm);R.cape=cp}
  if(c.flames){R.fl=[];[[0,.45,0,2.5],[0,.95,0,1.7],[.35,.1,0,1.3],[-.35,.1,0,1.3]].forEach(a=>{const fm=(c.flameCol!=null?softMat:flameMat0).clone();fm.color.setHex(c.flameCol!=null?c.flameCol:0xff8a40);const s=new T.Sprite(fm);s.position.set(a[0],a[1],a[2]);s.scale.set(a[3],a[3]*1.4,1);tor.add(s);R.fl.push(s)})}
  root.scale.setScalar(c.scale||1);scene.add(root);return R}

/* ---------- signature boss designs ----------
   The regular enemies keep their existing rigs. Each level boss gets a distinct
   silhouette inspired by the four villain concepts: armoured king, frost wolf,
   shadow dragon, and toxic crocodile. */
function addBossVisual(R,kind){
  const g=new T.Group();g.position.y=.05;R.root.add(g);R.creature=g;R.creatureParts={};
  const mat=(c,metal=.15,rough=.55,em=0)=>new T.MeshStandardMaterial({color:c,metalness:metal,roughness:rough,emissive:em,emissiveIntensity:em?0.7:0});
  const dark=mat(0x090b12,.35),steel=mat(0x555d70,.75,.3),red=mat(0x9d101b,.45,.35,0x4b0005),ice=mat(0x8795b5,.55,.3,0x163d9a),cyan=mat(0x31dfff,.25,.25,0x00bfff),black=mat(0x080b16,.2),green=mat(0x416c16,.25,.5,0x244900),lime=mat(0x9cff24,.2,.25,0x55aa00),bone=mat(0xc9c8bd,.05,.8);
  const mesh=(geo,m,x,y,z,rx=0,ry=0,rz=0)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.castShadow=o.receiveShadow=true;g.add(o);return o};
  const sph=(m,x,y,z,sx,sy,sz)=>mesh(new T.SphereGeometry(1,12,9),m,x,y,z,0,0,0).scale.set(sx,sy,sz);
  const cone=(m,x,y,z,r,h,rx=0,rz=0)=>mesh(new T.ConeGeometry(r,h,7),m,x,y,z,rx,0,rz);
  const box=(m,x,y,z,sx,sy,sz)=>{const o=mesh(new T.BoxGeometry(sx,sy,sz),m,x,y,z);return o};
  const cyl=(m,x,y,z,r0,r1,h,rx=0,rz=0)=>mesh(new T.CylinderGeometry(r0,r1,h,9),m,x,y,z,rx,0,rz);
  if(kind==='king'){
    // Broad plated torso, crowned helmet, spiked shoulders and glowing crimson blade.
    sph(dark,0,1.05,0,.43,.58,.27);box(red,0,1.28,-.02,.78,.22,.34);box(steel,0,1.08,-.02,.66,.12,.36);
    sph(dark,0,1.78,-.02,.28,.3,.26);box(red,0,1.9,-.02,.48,.12,.34);
    for(let side of [-1,1]){sph(steel,side*.48,1.42,0,.27,.2,.29);cone(red,side*.55,1.72,0,.13,.42,0,side*.5);cyl(dark,side*.2,.45,0,.13,.11,.55);}
    cyl(steel,0,2.02,0,.25,.2,.12);for(let i=-2;i<=2;i++)cone(red,i*.09,2.25,0,.065,.42);
    // Oversized red-black sword on the right side.
    const blade=box(red,.68,1.08,-.28,.12,1.05,.045);blade.rotation.z=-.28;box(steel,.68,.55,-.28,.34,.07,.09);
    sph(red,0,1.05,.29,.36,.48,.09);
  }else if(kind==='wolf'){
    // Low four-legged frost wolf with layered icy back spikes and a long muzzle.
    sph(steel,0,.78,0,.72,.42,.38);sph(ice,0,1.02,-.2,.48,.34,.35);sph(steel,0,.94,-.48,.38,.3,.34);
    sph(ice,0,1.02,-.78,.32,.22,.38);sph(steel,0,1.0,-1.02,.3,.16,.34);
    for(let i=0;i<7;i++)cone(cyan,-.48+i*.16,1.45,.12,.105,.48,0,(i%2?-.16:.16));
    for(let side of [-1,1]){cone(ice,side*.22,1.3,-.72,.12,.42,side*.25,side*.35);sph(cyan,side*.22,1.12,-.99,.07,.045,.035);
      const leg=cyl(steel,side*.42,.38,-.02,.12,.085,.58);R.creatureParts['leg'+(side>0?'R':'L')]=leg;
      const rear=cyl(ice,side*.42,.38,.43,.12,.085,.58);R.creatureParts['rear'+(side>0?'R':'L')]=rear;}
    sph(steel,0,.76,.62,.19,.17,.65);for(let i=0;i<4;i++)cone(ice,-.15+i*.1,.52,-1.22,.045,.18,Math.PI,0);
  }else if(kind==='dragon'){
    // Winged black dragon with horned head, long tail and articulated membrane wings.
    sph(black,0,.95,.05,.48,.4,.65);sph(black,0,1.12,-.58,.34,.3,.38);sph(red,0,1.03,-.91,.3,.17,.38);
    for(let side of [-1,1]){cone(red,side*.2,1.48,-.52,.11,.42,side*.2,side*.35);sph(red,side*.12,.91,-1.15,.08,.07,.08);
      const wing=new T.Group();wing.position.set(side*.28,1.25,.1);g.add(wing);const membrane=new T.Mesh(new T.PlaneGeometry(.95,1.0),new T.MeshStandardMaterial({color:0x39070e,side:T.DoubleSide,roughness:.8,emissive:0x5c0710,emissiveIntensity:.5}));membrane.position.set(side*.4,.15,.05);membrane.rotation.y=side*.35;wing.add(membrane);
      for(let j=0;j<3;j++){const spar=mesh(new T.CylinderGeometry(.025,.045,.95-j*.18,6),red,side*(.22+j*.2),1.38-j*.08,.08,0,0,-side*.5);wing.add(spar)}R.creatureParts['wing'+(side>0?'R':'L')]=wing;
      const leg=cyl(black,side*.34,.38,.2,.13,.09,.55);R.creatureParts['leg'+(side>0?'R':'L')]=leg;}
    // tail segments and flame-like tail tip
    for(let i=0;i<5;i++)sph(black,0,.78,.65+i*.22,.22-i*.025,.2-i*.02,.25);
    cone(red,0,.8,1.72,.16,.42,Math.PI,0);
    for(let i=0;i<5;i++)cone(red,-.3+i*.15,1.48,.38,.06,.28,0,(i-2)*.18);
  }else if(kind==='croc'){
    // Heavy toxic crocodile with armoured back, broad jaws, tail and neon-green dorsal plates.
    sph(green,0,.68,.1,.62,.43,.72);sph(green,0,.82,-.55,.48,.32,.48);sph(green,0,.62,-1.0,.48,.16,.48);
    sph(bone,0,.48,-.98,.43,.09,.4);sph(green,0,.72,-1.28,.36,.13,.28);
    for(let i=0;i<8;i++){const z=.55-i*.2;cone(lime,0,1.12,z,.12,.35);}
    for(let side of [-1,1]){const leg=cyl(green,side*.43,.32,-.42,.16,.11,.48);R.creatureParts['leg'+(side>0?'R':'L')]=leg;
      const rear=cyl(green,side*.43,.32,.48,.16,.11,.48);R.creatureParts['rear'+(side>0?'R':'L')]=rear;
      for(let i=0;i<3;i++)cone(bone,side*.2+i*.0,.5,-1.35+i*.2,.035,.13,Math.PI,0);}
    for(let i=0;i<5;i++)sph(green,0,.62,.78+i*.22,.18-i*.02,.16-i*.02,.24);
    cone(lime,0,.72,1.85,.12,.3,Math.PI,0);sph(lime, .2,.92,-.83,.055,.04,.035);sph(lime,-.2,.92,-.83,.055,.04,.035);
  }
  // Anime boss finishing details: glowing pupils, layered plates, spikes and markings.
  const bossGlow=kind==='wolf'?cyan:(kind==='croc'?lime:red);
  const bossTrim=kind==='wolf'?ice:(kind==='croc'?bone:steel);
  const eyePair=(z,y,x)=>[-1,1].forEach(side=>{
    const e=mesh(new T.SphereGeometry(.075,14,10),bossGlow,side*x,y,z);e.scale.set(1,.62,.45);
    const pupil=mesh(new T.SphereGeometry(.025,10,8),black,side*x,y,z-.035);pupil.scale.set(1,1,.5);
  });
  if(kind==='king'){
    // layered crown, cheek guards, engraved breastplate and luminous eye slits
    for(let i=-2;i<=2;i++)cone(steel,i*.105,2.27,-.01,.045,.22,0,i*.08);
    eyePair(-.275,1.79,.105);
    box(red,0,1.25,-.205,.28,.32,.045);
    for(let side of [-1,1]){cone(steel,side*.39,1.56,-.02,.09,.3,0,side*.5);sph(red,side*.34,1.13,-.205,.055,.055,.025)}
  }else if(kind==='wolf'){
    eyePair(-1.09,1.14,.22);
    for(let side of [-1,1]){
      for(let i=0;i<4;i++)cone(cyan,side*(.35+i*.045),1.12-i*.13,.15+i*.16,.045,.24,0,side*.45);
      sph(bone,side*.12,.48,-1.28,.035,.035,.12);
    }
    for(let i=0;i<5;i++)sph(ice,-.35+i*.17,1.18,.22,.11,.13,.18);
  }else if(kind==='dragon'){
    eyePair(-.91,1.13,.13);
    for(let side of [-1,1]){
      cone(steel,side*.28,1.48,-.48,.075,.36,side*.15,side*.48);
      for(let i=0;i<4;i++)cone(red,side*(.25+i*.12),1.02,.45+i*.16,.055,.24,0,side*.5);
      const shoulder=sph(steel,side*.39,1.02,.02,.17,.2,.2);
    }
    sph(red,0,1.12,-.93,.11,.07,.04);
  }else if(kind==='croc'){
    eyePair(-.91,.94,.21);
    for(let side of [-1,1]){
      for(let i=0;i<5;i++)cone(bone,side*(.25+i*.035),.55,-1.28+i*.13,.035,.12,Math.PI,side*.12);
      sph(lime,side*.43,.87,-.47,.06,.055,.06);
    }
    for(let i=0;i<6;i++)cone(green,-.42+i*.17,1.08,.5-i*.18,.075,.2,0,0);
  }
  // Hide the humanoid base rig only for animal bosses. The king remains humanoid.
  if(kind!=='king')R.body.visible=false;
  return g;
}
const newState=()=>({prep:0,sp:0,ph:Math.random()*6,at:null,roll:null,hit:0,dead:0,face:0,combo:0});
// pose targets are eased toward each frame so every blend between idle / run / swing looks fluid
const damp=(o,x,y,z,k)=>{o.rotation.x+=(x-o.rotation.x)*k;o.rotation.y+=(y-o.rotation.y)*k;o.rotation.z+=(z-o.rotation.z)*k};
const KEYS=[[0,0,0,0,0,0,0,0],[2.7,.2,.9,.3,.55,-.15,-.5,.35],[.3,0,.25,0,.15,-.5,.9,-.6]];       // overhead: rest, wind-up, strike
const SIDE=[[1.1,.2,.8,.5,-.2,0,-.3,.3],[1.2,1.6,.5,.3,-.75,-.05,-.4,.4],[1.0,-.9,.3,.2,.95,-.2,.7,-.5]]; // side slash
const READY=[.6,-.15,2.3,.6,.3,.08,.3,-.25];
const THRUST=[READY,[1.2,.25,2.4,.5,.7,.05,-.45,.45],[1.5,-.08,1.45,.2,-.35,-.5,1.0,-.75]];   // pull the blade back, then lunge
const DIAG=[READY,[2.3,.85,.7,.5,-.65,-.1,-.4,.35],[.85,-.6,.3,.3,.85,-.45,.8,-.55]];          // cut from high right to low left
const BACK=[READY,SIDE[2],[1.3,1.4,.6,.3,-.25,-.1,-.3,.4]];                                                             // backhand cut returning the other way
const STRIKES={0:KEYS,1:SIDE,2:THRUST,3:DIAG,4:BACK};
/* ---------- samurai swordsmanship ----------
   Every stance and cut is described by where the sword hand goes (in torso space), where the blade points, and how the body is set:
   h = hand, b = blade direction, rl = blade roll, tw = torso twist, ln = lean forward, tl = side tilt,
   hw = hip turn, cr = crouch, ft = front foot forward, sw = stance width.
   Both hands hold the hilt (two small arm solvers), the hips turn, the knees bend and the feet stay on the ground. */
const ZK=['hx','hy','hz','bx','by','bz','rl','tw','ln','tl','hw','cr','ft','sw'];
const Z=(h,b,rl,tw,ln,tl,hw,cr,ft,sw)=>{const v=[h[0],h[1],h[2],b[0],b[1],b[2],rl,tw,ln,tl,hw,cr,ft,sw],o={};ZK.forEach((k,i)=>o[k]=v[i]);return o};
const SZ={
  idle: Z([.06,.0,-.34],[.05,-.6,-1],0,-.08,.05,0,.28,.05,.16,.15),                 // sword low and relaxed (gedan)
  ready:Z([.07,.17,-.40],[-.1,.22,-1],0,-.22,.1,0,.42,.14,.34,.2),                    // blade levelled at the enemy (chudan), knees bent
  guard:Z([.24,.82,-.16],[-.35,.92,-.3],.3,-.32,.05,.08,.38,.2,.24,.22),              // blade raised beside the head (hasso), also the block
  // the five cuts: [wind-up, the cut, follow-through]
  0:[Z([.04,1.0,-.04],[0,1,.45],0,-.1,-.16,0,.3,.08,.2,.18),Z([.05,.34,-.5],[0,-.3,-1],0,.08,.4,0,.22,.38,.78,.3),Z([.05,.14,-.46],[0,-.6,-1],0,.1,.36,0,.22,.34,.7,.3)],      // overhead cut
  1:[Z([.42,.22,-.06],[.95,.05,.5],0,-.85,.06,-.1,.55,.18,.3,.28),Z([-.16,.26,-.46],[-.95,0,-.45],0,.85,.14,.1,.15,.34,.72,.34),Z([-.3,.3,-.28],[-1,.08,-.1],0,.98,.16,.12,.05,.3,.66,.34)],   // sweeping side cut
  2:[Z([.24,.14,.0],[0,.05,-1],0,-.4,.06,0,.5,.3,.3,.2),Z([.07,.3,-.56],[0,.04,-1],0,.28,.34,0,.2,.44,.95,.3),Z([.07,.28,-.5],[0,.04,-1],0,.24,.3,0,.2,.4,.88,.3)],                      // lunging thrust
  3:[Z([.4,.9,-.04],[.5,.85,.45],0,-.62,-.1,-.08,.55,.14,.28,.22),Z([-.12,.1,-.46],[-.55,-.68,-.7],0,.62,.4,.16,.12,.4,.78,.3),Z([-.28,-.04,-.38],[-.6,-.75,-.4],0,.72,.44,.18,.06,.36,.7,.3)],  // diagonal cut, high right to low left
  4:[Z([-.28,.02,-.36],[-.7,-.5,-.65],0,.68,.3,.12,.05,.3,.4,.26),Z([.38,.86,-.22],[.55,.82,-.5],.2,-.62,.02,-.1,.55,.2,.62,.26),Z([.42,1.0,-.02],[.4,1,.2],.2,-.72,-.1,-.12,.6,.12,.44,.2)]}; // rising cut
const _dn=new T.Vector3(0,-1,0),_q1=new T.Quaternion(),_qa=new T.Quaternion(),_qb=new T.Quaternion(),_qc=new T.Quaternion(),_qr=new T.Quaternion(),_m4=new T.Matrix4(),_v=new T.Vector3(),_Z={};
const mixZ=(a,b,w,o)=>{for(let i=0;i<ZK.length;i++){const q=ZK[i];o[q]=a[q]+(b[q]-a[q])*w}return o};
const copyZ=(a,o)=>{for(let i=0;i<ZK.length;i++)o[ZK[i]]=a[ZK[i]];return o};
function arm2(sh,el,sign,target,k){                       // two-bone arm: put the hand where we want it
  const L1=.32,L2=.3,Sp=sh.position,d=target.clone().sub(Sp);let dist=d.length()||.001;const u=d.divideScalar(dist);dist=Math.max(.05,Math.min(dist,L1+L2-.012));
  const a=(L1*L1-L2*L2+dist*dist)/(2*dist),h=Math.sqrt(Math.max(0,L1*L1-a*a)),pole=new T.Vector3(sign*.7,-1,.25).normalize();pole.addScaledVector(u,-pole.dot(u)).normalize();
  const E=Sp.clone().addScaledVector(u,a).addScaledVector(pole,h),hand=Sp.clone().addScaledVector(u,dist);
  _q1.setFromUnitVectors(_dn,E.clone().sub(Sp).normalize());sh.quaternion.slerp(_q1,k);
  const fd=hand.sub(E).normalize().applyQuaternion(_qc.copy(sh.quaternion).invert());_q1.setFromUnitVectors(_dn,fd);el.quaternion.slerp(_q1,k)}
function samuraiPose(R,S,dt,t,walking,k){
  const A=R.sam||(R.sam=Object.assign({},SZ.idle)),Tg=_Z;let ks=Math.min(1,dt*13);
  if(S.at){const a=S.at,u=Math.min(1,a.t/a.dur),K=SZ[a.kind]||SZ[0];
    if(u<.4)mixZ(SZ.ready,K[0],ease(u/.4),Tg);else if(u<.62)mixZ(K[0],K[1],easeOut((u-.4)/.22),Tg);else mixZ(K[1],K[2],ease((u-.62)/.38),Tg);ks=Math.min(1,dt*30)}
  else if(S.guard)copyZ(SZ.guard,Tg);else if(S.ready)copyZ(SZ.ready,Tg);else{copyZ(SZ.idle,Tg);Tg.hy+=Math.sin(t*1.8)*.02;Tg.hx+=Math.sin(t*1.3)*.012}
  for(let i=0;i<ZK.length;i++){const q=ZK[i];A[q]+=(Tg[q]-A[q])*ks}
  const kk=Math.min(1,dt*22);
  R.hips.rotation.y+=(A.hw-R.hips.rotation.y)*kk;damp(R.tor,A.ln,A.tw,A.tl,kk);damp(R.head,-A.ln*.5,-(A.tw+A.hw)*.55,0,k);
  if(!walking){                                           // wide stance, bent knees, hips turned: right foot leads
    const f=A.ft,c=A.cr,w=A.sw;R.hips.position.y=.95-c;
    damp(R.rT,.2+f*.78+c*1.0,0,w,kk);damp(R.lT,-(.08+f*.42)+c*1.0,0,-w*.9,kk);damp(R.rS,-(.32+c*1.9+f*.25),0,0,kk);damp(R.lS,-(.18+c*1.7+f*.1),0,0,kk);
    R.root.updateMatrixWorld(true);_m4.copy(R.body.matrixWorld).invert();let lo=1e9;
    [R.rS,R.lS].forEach(sh=>{_v.set(0,-.52,0).applyMatrix4(sh.matrixWorld).applyMatrix4(_m4);lo=Math.min(lo,_v.y)});
    R.hips.position.y=.95-c-lo}                                     // keep the feet on the floor whatever the crouch
  R.root.updateMatrixWorld(true);
  arm2(R.rA,R.rF,1,_v.set(A.hx,A.hy,A.hz),kk);R.rA.updateMatrixWorld(true);                  // sword hand
  R.tor.getWorldQuaternion(_qa);_qb.setFromUnitVectors(_dn,_v.set(A.bx,A.by,A.bz).normalize());if(A.rl)_qb.multiply(_qr.setFromAxisAngle(_dn,A.rl));_qb.premultiply(_qa);
  R.rH.getWorldQuaternion(_qc);_qc.invert().multiply(_qb);R.sword.quaternion.slerp(_qc,kk);R.sword.updateMatrixWorld(true);   // where the blade points
  _v.set(0,.13,0);R.sword.localToWorld(_v);R.tor.worldToLocal(_v);arm2(R.lA,R.lF,-1,_v,kk)}  // the other hand grips the hilt
function samuraiRelax(R,k){R.sword.quaternion.slerp(R.swordDefQ,k);R.hips.rotation.y*=.8}
function pose(R,S,dt,t){
  const k=Math.min(1,dt*16),sp=S.sp,gait=sp>.04;S.ph+=dt*(5+sp*7)*(gait?1:0);const p=S.ph,sn=Math.sin(p),cs=Math.cos(p);
  let rAx=0,rAz=.05,rF=.25+sp*.5,lAx=0,lFx=.25+sp*.5,tY=0,tX=-.18*sp,rT=sn*sp*.95,lT=-sn*sp*.95,rS=-(.1+Math.max(0,cs)*1.1)*sp,lS=-(.1+Math.max(0,-cs)*1.1)*sp,hipY=.95-Math.abs(sn)*.06*sp,bodyX=0,hx=0;
  rAx=-sn*.8*sp;lAx=sn*.8*sp;tY=-sn*.2*sp;
  if(!gait){const b=Math.sin(t*2+S.ph)*.02;tX=b;rAx=.05+b;lAx=.05-b;rF=.3;lFx=.3}
  let kf=k;
  // fighting stance: blade pointed at the enemy, knees bent. Guard raises the blade higher across the body
  if(S.guard||S.ready){const g=!!S.guard;rAx=g?.9:.6;rAz=g?-.1:-.15;rF=g?2.4:2.3;lAx=g?1.1:.6;lFx=g?1.5:1.6;tY=g?.2:.3;tX=.1;
    if(!gait){rT=.3;lT=-.25;rS=-.3;lS=-.35;hipY=g?.86:.9}else{rT*=.8;lT*=.8}}
  if(S.at){const a=S.at,u=a.t/a.dur,K=STRIKES[a.kind]||KEYS;let A,B,w;
    if(u<.4){A=K[0];B=K[1];w=ease(u/.4)}else if(u<.62){A=K[1];B=K[2];w=easeOut((u-.4)/.22)}else{A=K[2];B=K[0];w=ease((u-.62)/.38)}
    const m=i=>lerp(A[i],B[i],w);rAx=m(0);rAz=m(1);rF=m(2);lAx=m(3);tY=m(4);tX=m(5);rT=m(6);lT=m(7);rS=-.5;lS=-.4;kf=Math.min(1,dt*30);bodyX=-.05*(u>.4&&u<.62?1:0)}
  if(S.prep){const u=S.prep;rAx=lerp(rAx,2.6,u);lAx=lerp(lAx,2.4,u);rF=.5;lFx=.5;tX=.25*u}                                                       // enemy wind-up: both arms overhead
  if(S.hit>0){tX=.5;rAx=.8;lAx=.8;hx=.35;kf=Math.min(1,dt*30)}
  if(S.lean)bodyX=S.lean;
  const sam=R.samurai&&!S.roll&&!(S.dead>0)&&!(S.hit>0)&&!S.lean&&!S.prep&&(S.at||S.guard||S.ready||!gait);
  if(sam){R.hips.position.y=hipY;const walking=gait&&!S.at;if(walking){damp(R.rT,rT,0,-.04,kf);damp(R.lT,lT,0,.04,kf);damp(R.rS,rS,0,0,kf);damp(R.lS,lS,0,0,kf)}samuraiPose(R,S,dt,t,walking,k)}
  else{
  R.hips.position.y=hipY;
  damp(R.rT,rT,0,-.04,kf);damp(R.lT,lT,0,.04,kf);damp(R.rS,rS,0,0,kf);damp(R.lS,lS,0,0,kf);
  damp(R.tor,tX,tY,0,kf);damp(R.rA,rAx,0,rAz,kf);damp(R.lA,lAx,0,-.05,kf);damp(R.rF,rF,0,0,kf);damp(R.lF,lFx,0,0,kf);damp(R.head,hx-tX*.5,-tY*.5,0,k);
  if(R.samurai)samuraiRelax(R,k)}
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

/* ---------- player ---------- */
const SAVE='fortress-save-v1';
const loadSave=()=>{try{return JSON.parse(localStorage.getItem(SAVE))||{}}catch(e){return{}}};
const writeSave=n=>{try{localStorage.setItem(SAVE,JSON.stringify({level:n,souls:P.souls}))}catch(e){}};
const DESIGNS=[
 {id:'knight',fx:0x3d8bff,fx2:0xff4a3a,name:'Classic Knight',armor:0x6c7484,trim:0xc4c8d4,plate:0x333947,skin:0xcaa88a,cape:0x1f45c8,plume:0x1f45c8,blade:0x2a4a9a,bladeCol:0xdfe6f4,scale:1.05,mt:.85},
 {id:'shadow',fx:0xa050ff,fx2:0xe0b0ff,name:'Shadow Knight',armor:0x17141f,trim:0x5a18d0,plate:0x100d18,skin:0xb08f7a,cape:0x2a1060,plume:0x5a18d0,blade:0x6a1aff,bladeCol:0xc0a0ff,scale:1.02,mt:.8},
 {id:'paladin',fx:0xffd24a,fx2:0xfff4d0,name:'Holy Knight',armor:0xe6dfce,trim:0xc8922e,plate:0xb9ae96,skin:0xd8b494,cape:0xf0e8d6,plume:0xe0b040,blade:0xb8861a,bladeCol:0xffe9a8,scale:1.08,mt:.45},
 {id:'ranger',name:'Forest Warden',armor:0x2d4a2d,trim:0x9ac46a,skin:0xb89070,cape:0x2c5a2c,plume:0x9ac46a,blade:0x2a7a3a,bladeCol:0xd0e8d0,scale:1.0,mt:.6},
 {id:'frost',name:'Frost Guard',armor:0x9fb4cc,trim:0xe8f4ff,skin:0xe0c8b8,cape:0x2a6aa0,plume:0xbfe0ff,blade:0x3aa0ff,bladeCol:0xe8f8ff,scale:1.04,mt:.5},
 {id:'crimson',fx:0xff2a2a,fx2:0xffc0a0,name:'Dark Knight',armor:0x1c1a20,trim:0xa0202c,plate:0x121016,skin:0x9a7a6a,cape:0x8a1420,plume:0xb0202c,blade:0xc01820,bladeCol:0xff9a90,scale:1.08,mt:.8}];
let DES=DESIGNS[0];
const hm={armor:plain(DES.armor,.35,.85),trim:plain(DES.trim,.4,.8),skin:plain(DES.skin,.8)};
const hero=makeRig({armor:hm.armor,trim:hm.trim,skin:hm.skin,samurai:true,sword:true,cape:true,scale:DES.scale,capeCol:DES.cape,plume:DES.plume,eye:0xff3a2a});
/* kite shield, shown only while blocking */
hero.shield=new T.Group();hero.shield.position.set(-.16,.22,-.5);hero.shield.rotation.y=.2;hero.shield.visible=false;hero.tor.add(hero.shield);
[[hm.trim,1.12,0],[hero.capeMat,1,-.012]].forEach(([m,k,z])=>{const sh=new T.Shape();sh.moveTo(-.22,.3);sh.lineTo(.22,.3);sh.lineTo(.2,-.08);sh.lineTo(0,-.38);sh.lineTo(-.2,-.08);const o=new T.Mesh(new T.ExtrudeGeometry(sh,{depth:.03,bevelEnabled:false}),m);o.scale.set(k,k,1);o.position.z=z;o.castShadow=true;hero.shield.add(o)});
/* saved settings + difficulty table */
const SETK='fortress-settings-v1';
const DEFSET={fsauto:'off',diff:'normal',char:'knight',hand:'right',bstyle:'ring',jmode:'fixed',bsize:1,bop:1,pos:{}};
const settings=(()=>{let s={};try{s=JSON.parse(localStorage.getItem(SETK))||{}}catch(e){}const o=Object.assign({},DEFSET,s);if(!o.pos||typeof o.pos!=='object')o.pos={};return o})();
const DIFF={easy:{hp:.7,dmg:.55,spd:.88,cnt:.7,souls:.8},normal:{hp:1,dmg:1,spd:1,cnt:1,souls:1},hard:{hp:1.45,dmg:1.5,spd:1.12,cnt:1.3,souls:1.3}};
const df=()=>DIFF[settings.diff]||DIFF.normal;
const P={pos:new T.Vector3(0,0,22),vel:new T.Vector3(),hp:100,max:100,st:100,souls:0,S:newState(),stT:0,lock:null,wantAtk:0,dead:false,iframe:0,fly:false,fh:0,mp:100,cdPow:0,spd:1,atk:1,dmgMul:1,stRegen:24,guard:false,guardT:0,rip:0,comboT:0,comboIdx:0};
P.S.face=0;hero.root.position.copy(P.pos);
// sword effects for the fire / lightning powers
hero.fxFire=[0,1,2].map(i=>{const s=new T.Sprite(softMat.clone());s.material.color.setHex(0xff6a1a);s.position.set(0,-.35-i*.3,0);s.scale.set(.5,.7,1);s.visible=false;hero.sword.add(s);return s});
hero.fxBolt=[0,1,2].map(()=>{const s=new T.Sprite(softMat.clone());s.material.color.setHex(0xaad4ff);s.scale.set(.32,.32,1);s.visible=false;hero.sword.add(s);return s});
hero.swLight=new T.PointLight(0xff7020,0,7,2);hero.swLight.position.set(0,-.6,0);hero.sword.add(hero.swLight);
// wings (only visible while flying)
hero.wings=new T.Group();hero.wings.position.set(0,.5,.17);hero.wings.visible=false;hero.tor.add(hero.wings);
const wingMat=new T.MeshBasicMaterial({color:0xcfe8ff,transparent:true,opacity:.8,side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false});
hero.wingP=[1,-1].map(sd=>{const pv=new T.Group();pv.position.set(sd*.1,0,0);for(let i=0;i<5;i++){const len=1.25-i*.17,g=new T.PlaneGeometry(.17,len);g.translate(0,len/2,0);const m=new T.Mesh(g,wingMat);m.rotation.z=-sd*(.25+i*.3);pv.add(m)}hero.wings.add(pv);return pv});
function swordFx(t){hero.shield.visible=!!P.S.guard&&!P.dead&&!P.S.roll;const f=powers.has('fire'),b=powers.has('bolt');
  hero.fxFire.forEach((s,i)=>{s.visible=f;if(f){const k=1+Math.sin(t*18+i*2)*.2;s.scale.set(.5*k,.75*k,1)}});
  hero.fxBolt.forEach(s=>{s.visible=b&&Math.random()<.5;if(s.visible)s.position.set(rand(-.08,.08),-.2-Math.random()*.9,0)});
  let col=DES.blade,ei=.6;
  if(f&&!b){col=0xff5a10;ei=1.3}else if(b&&!f){col=0x6aaaff;ei=1.5+Math.random()*.8}else if(f&&b){col=Math.random()<.5?0xff5a10:0x6aaaff;ei=1.5}
  if(P.rip>0){col=0xffd060;ei=2.2}
  hero.bladeMat.emissive.setHex(col);hero.bladeMat.emissiveIntensity=ei;hero.swLight.color.setHex(col);hero.swLight.intensity=(f||b||P.rip>0)?1.3:0}
function renderPowers(){const el=$('powers');el.innerHTML='';POWERS.forEach(p=>{if(powers.has(p.id)){const d=document.createElement('div');d.className='pw';d.textContent=p.icon;d.title=p.name;el.appendChild(d)}})}
function applyStats(){const sw=powers.has('swift');P.spd=sw?1.3:1;P.atk=sw?.82:1;P.stRegen=sw?33:24;P.dmgMul=1+(level>POWERS.length?(level-POWERS.length)*.08:0);
  const mx=100+(level-1)*10;if(mx!==P.max){P.hp+=mx-P.max;P.max=mx}renderPowers();$('bP').style.display=(powers.has('fire')||powers.has('bolt'))?'flex':'none';$('bF').style.display=powers.has('fly')?'flex':'none';$('mp').style.display=(powers.has('fire')||powers.has('bolt')||powers.has('fly'))?'block':'none'}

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
function spawn(type,at){
  const D=TYPES[type],lm=1+(level-1)*(type==='boss'?.3:.22),dmm=1+(level-1)*.12,dd=df();
  const dark=plain(D.col,.9),hot=new T.MeshStandardMaterial({color:D.col,emissive:D.em,emissiveIntensity:.55,roughness:.8});
  const bossKind=type==='boss'?(['king','wolf','dragon','croc','king'][(level-1)%5]):null;
  const sc=type==='boss'?1.55:D.scale*rand(.95,1.1);
  const rig=makeRig({armor:hot,trim:dark,skin:hot,demon:true,flames:type!=='boss',flameCol:D.flameCol,eye:D.eye,horn:D.horn,scale:sc,
    cape:type==='brute',capeCol:type==='caster'?0x35105c:0x541018});
  if(type==='boss')addBossVisual(rig,bossKind);
  const pos=at?at.clone():new T.Vector3(rand(-28,28),0,rand(-18,2));pushOut(pos,.5);
  const e={rig,S:newState(),pos,hp:Math.round(D.hp*lm*dd.hp),max:Math.round(D.hp*lm*dd.hp),spd:D.spd*(1+Math.min(.3,(level-1)*.04))*dd.spd,dmg:Math.max(1,Math.round(D.dmg*dmm*dd.dmg)),rng:D.rng,type,T:D,sc,
    heavy:type==='brute'||type==='boss',boss:type==='boss',keep:D.keep||0,st:'idle',tm:0,cd:rand(1,3),dead:false,burn:0};
  e.S.face=0;rig.root.position.copy(pos);foes.push(e);return e}
function pickType(w){let acc=0;const r=Math.random(),o=[];
  if(level>=3)o.push(['caster',.14]);if(level>=2)o.push(['imp',.22]);if(w>=2&&(level>=2||w>=3))o.push(['brute',.2]);
  for(const [k,p] of o){acc+=p;if(r<acc)return k}return 'husk'}
function nextWave(){wave++;const last=wave===waves,n=Math.max(2,Math.round((Math.min(15,3+wave*2+(level-1)*2)-(last?2:0))*df().cnt));
  for(let i=0;i<n;i++)spawn(pickType(wave));
  if(last){spawn('boss',new T.Vector3(0,0,-8));banner('BOSS',TH.boss,2600)}else banner('WAVE '+wave,'',1700);
  setWaveText()}
const setWaveText=()=>{$('wave').textContent='Level '+level+' · '+(wave>=waves?'Boss':'Wave '+wave+'/'+waves)};

/* ---------- levels ---------- */
function startLevel(n){
  level=n;powers=new Set(POWERS.slice(0,Math.min(n-1,POWERS.length)).map(p=>p.id));applyStats();
  buildArena(n);
  foes.forEach(e=>scene.remove(e.rig.root));foes.length=0;shots.forEach(s=>{scene.remove(s.sp);s.sp.material.dispose()});shots.length=0;
  P.pos.set(0,0,22);P.vel.set(0,0,0);P.lock=null;P.hp=P.max;P.st=100;P.dead=false;P.S.dead=0;P.S.hit=0;P.S.at=null;P.S.roll=null;P.S.face=0;P.iframe=0;P.rip=0;P.guard=false;P.comboT=0;yaw=0;P.fly=false;P.fh=0;P.mp=100;setFlyLabel();
  wave=0;waves=3+(n>=4?1:0);levelClear=false;waveWait=2.4;
  const gr=Math.floor((n-1)/THEMES.length);
  banner(TH.name+(gr?' · DEPTH '+(gr+1):''),TH.sub,3400);$('wave').textContent='Level '+n+' · Wave 0/'+waves;$('souls').textContent='Souls '+P.souls;
  writeSave(n);
  if(n===1&&!startLevel.tip){startLevel.tip=1;setTimeout(()=>{if(!paused&&!P.dead)banner('SWORDPLAY','Chain attacks: cut, backcut, thrust, overhead<br>Hold Block to guard. Tap it just before a hit to PARRY and counter',5600)},3700)}}
function completeLevel(){
  levelClear=true;const pw=POWERS[level-1];
  if(pw){powers.add(pw.id);applyStats()}
  P.hp=P.max;P.st=100;writeSave(level+1);
  banner('LEVEL '+level+' CLEARED',pw?'New power: '+pw.icon+' '+pw.name+'<br>'+pw.desc:'Your strength grows… (+8% damage)',5600);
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
const key={};let yaw=0,pitch=.38,holdAtk=false;let paused=false,editing=false,holdBlock=false;
const joy={on:false,id:null,x:0,y:0,ox:0,oy:0},look={id:null,x:0,y:0};
let JR=38;   // how far the thumb can push the stick
addEventListener('keydown',e=>{if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();if(!e.repeat){if(editing)endEdit();else toggleMenu()}return}
  if(/^(Space|Arrow)/.test(e.code))e.preventDefault();if(paused||editing)return;key[e.code]=1;if(e.code==='Space')roll();if(e.code==='KeyJ')P.wantAtk=.35;if(e.code==='KeyL')holdBlock=true;if(e.code==='KeyQ')toggleLock();if(e.code==='KeyK')castPower();if(e.code==='KeyF')toggleFly();if(/^(Space|Arrow)/.test(e.code))e.preventDefault()});
addEventListener('keyup',e=>{key[e.code]=0;if(e.code==='KeyL')holdBlock=false});
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===2&&!paused&&!editing)holdBlock=true});
addEventListener('pointerup',e=>{if(e.pointerType==='mouse'&&e.button===2)holdBlock=false});
// on-screen buttons. Attack can be HELD to keep swinging. They light up while pressed.
function onBtn(id,down,up){const b=$(id);
  b.addEventListener('pointerdown',e=>{if(editing||paused)return;e.preventDefault();e.stopPropagation();b.classList.add('on');buzz(8);down()});
  ['pointerup','pointercancel','pointerleave'].forEach(n=>b.addEventListener(n,()=>{if(b.classList.contains('on')){b.classList.remove('on');if(up)up()}}))}
onBtn('bA',()=>{holdAtk=true;P.wantAtk=.35},()=>{holdAtk=false});onBtn('bB',()=>{holdBlock=true},()=>{holdBlock=false});onBtn('bR',roll);onBtn('bL',toggleLock);onBtn('bP',castPower);onBtn('bF',toggleFly);
// the movement stick sits in a fixed spot at the bottom left. Touch it to move; drag anywhere else to turn the camera.
function joyCenter(){const r=$('joy').getBoundingClientRect();if(joy.float&&joy.on)return[joy.cx,joy.cy,r.width/2];return[r.left+r.width/2,r.top+r.height/2,r.width/2]}
function moveStick(e){const c=joyCenter(),dx=e.clientX-c[0],dy=e.clientY-c[1],l=Math.hypot(dx,dy)||1,k=Math.min(1,l/JR),v=k<.12?0:Math.min(1,(k-.12)/.7);
  joy.x=dx/l*v;joy.y=dy/l*v;const m=Math.min(l,JR);$('joy').firstChild.style.transform='translate('+dx/l*m+'px,'+dy/l*m+'px)'}
addEventListener('pointerdown',e=>{if(paused||editing)return;if(e.target.closest&&e.target.closest('.btn,#joy,#tools,#menu,#editbar'))return;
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
$('exit').addEventListener('click',()=>{try{parent.postMessage('fortress-exit','*')}catch(x){}if(parent===window)history.back()});
if(TOUCH)$('joy').style.display='block';
if(TOUCH)$('help').textContent='Left stick: move · Right buttons: Attack (hold to keep swinging) / Roll / Lock / Power / Fly · Drag anywhere else to turn the camera';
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
// four different strikes chained one after another, like a real swordsman: cut, backhand, thrust, overhead finisher
const ATK={3:{dur:.5,dm:20,reach:2.9,dot:.3,st:14,push:3.6,kb:1.0},4:{dur:.5,dm:22,reach:3.0,dot:0,st:14,push:3.2,kb:1.0},
  2:{dur:.56,dm:30,reach:3.9,dot:.75,st:18,push:7.5,kb:1.9},0:{dur:.85,dm:40,reach:3.1,dot:.3,st:26,push:5.5,kb:1.1,heavy:true}};
const COMBO=[3,4,2,0];
function startAttack(){const S=P.S;if(P.dead||S.roll||S.hit>0||transitioning||P.fly)return;const chain=S.at&&S.at.t>S.at.dur*.55;if(S.at&&!chain)return;P.guard=false;
  const ci=S.at?(S.at.ci==null?0:(S.at.ci+1)%COMBO.length):(P.comboT>0?(P.comboIdx+1)%COMBO.length:0),kind=COMBO[ci],A=ATK[kind];
  if(P.st<A.st*.7)return;if(!P.lock)aimAssist();
  P.st-=A.st;P.stT=.7;S.at={t:0,dur:A.dur*P.atk,kind,ci,A,heavy:!!A.heavy,hits:new Set()}}
function roll(){const S=P.S;if(P.dead||S.roll||S.hit>0||P.st<20||transitioning||P.fly)return;P.st-=20;P.stT=.7;S.at=null;
  const m=moveInput();let d=Math.hypot(m[0],m[1])>.1?m:fwd(S.face);const l=Math.hypot(d[0],d[1])||1;S.roll={t:0,dur:.55,dx:d[0]/l,dz:d[1]/l};P.iframe=.5;S.face=heading(S.roll.dx,S.roll.dz);
  ring(P.pos,1.8,DES.fx,.35);for(let i=0;i<6;i++)puff(P.pos.clone().add(new T.Vector3(rand(-.5,.5),.9,rand(-.5,.5))),DES.fx,1.3,.5,.6)}
function moveInput(){let f=(key.KeyW||key.ArrowUp?1:0)-(key.KeyS||key.ArrowDown?1:0)-joy.y,r=(key.KeyD||key.ArrowRight?1:0)-(key.KeyA||key.ArrowLeft?1:0)+joy.x;
  const fx=-Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=-Math.sin(yaw);let x=fx*f+rx*r,z=fz*f+rz*r;const l=Math.hypot(x,z);if(l>1){x/=l;z/=l}return[x,z]}
function sparkFx(pos,big){for(let i=0;i<(big?7:4);i++)puff(pos.clone().add(new T.Vector3(rand(-.3,.3),rand(-.2,.3),rand(-.3,.3))),i%2?0xffe8a0:0xffffff,big?1.1:.7,.35,rand(1,3));
  if(big)ring(P.pos,2,0xffe08a,.35)}
function hurtPlayer(n,from,ranged,by){if(P.dead||P.iframe>0||transitioning||(P.fly&&!ranged))return;
  const S=P.S;
  if(P.guard&&!S.roll){const d=from.clone().sub(P.pos);d.y=0;const L=d.length()||1,f=fwd(S.face);
    if((d.x*f[0]+d.z*f[1])/L>.15){                                   // the blow comes from in front of the blade
      const at=new T.Vector3(P.pos.x+f[0]*.9,P.pos.y+1.3,P.pos.z+f[1]*.9),dn=d.clone().normalize();
      if(P.guardT<.25){                                              // PARRY: blocked just as it lands
        P.iframe=.35;P.rip=2;P.st=Math.min(100,P.st+25);P.stT=0;sparkFx(at,true);dmgText(P.pos,'PARRY!','#ffe08a');shake=Math.max(shake,.3);buzz([20,30,30]);
        if(by&&!by.dead){by.S.at=null;by.S.prep=0;by.st='stagger';by.tm=by.boss?.8:1.3;by.S.hit=.25;if(!by.boss)by.pos.addScaledVector(dn,.8)}
        return}
      P.st-=Math.round(8+n*.7*(by&&by.boss?1.5:1));P.stT=.9;P.iframe=.2;sparkFx(at,false);
      if(P.st>0){dmgText(P.pos,'BLOCK','#cfe8ff');buzz(15);P.vel.addScaledVector(dn,-1.5);return}
      P.st=0;P.guard=false;n=Math.round(n*.6);dmgText(P.pos,'GUARD BROKEN','#ff8a5a')}}   // out of stamina: the guard breaks and part of the blow gets through
  P.hp-=n;S.hit=.35;S.at=null;dmgText(P.pos,n,'#ff6a5a');shake=Math.max(shake,.25);buzz(40);const d=P.pos.clone().sub(from);d.y=0;d.normalize().multiplyScalar(3.5);P.vel.add(d);
  if(P.hp<=0){P.hp=0;P.dead=true;holdAtk=false;holdBlock=false;P.guard=false;setFly(false);S.dead=.001;S.roll=null;banner('YOU DIED','Press Space or tap Roll to rise again');buzz([80,40,120])}}
function respawn(){P.hp=P.max;P.st=100;P.mp=100;P.fh=0;P.dead=false;P.S.dead=0;P.S.hit=0;P.rip=0;P.guard=false;P.pos.set(0,0,22);P.lock=null;banner('',0,10);$('msg').style.opacity=0;
  shots.forEach(s=>{scene.remove(s.sp);s.sp.material.dispose()});shots.length=0;foes.forEach(e=>{if(!e.dead){e.st='idle';e.S.prep=0;e.S.at=null}})}
function pushOut(pos,r){colliders.forEach(c=>{const dx=pos.x-c.x,dz=pos.z-c.z,d=Math.hypot(dx,dz),m=c.r+r;if(d<m&&d>.001){pos.x=c.x+dx/d*m;pos.z=c.z+dz/d*m}});pos.x=clamp(pos.x,-37,37);pos.z=clamp(pos.z,-37,37)}

function killFoe(e){e.dead=true;e.S.dead=.001;P.souls+=Math.round(e.T.souls*df().souls);$('souls').textContent='Souls '+P.souls;if(P.lock===e)P.lock=null;
  if(powers.has('drain')){const h=e.boss?40:10;P.hp=Math.min(P.max,P.hp+h);dmgText(P.pos,'+'+h,'#7aff9a')}}
function hitFoe(e,dm,o){o=o||{};if(e.dead)return;e.hp-=dm;dmgText(e.pos,dm,o.col);e.flash=.12;
  if(o.react!==false){if(e.boss)e.S.hit=.1;else{e.S.hit=.3;e.S.prep=0;e.S.at=null;e.st='stagger';e.tm=e.heavy?.28:.5}}
  if(o.kb&&!e.boss)e.pos.add(o.kb);
  if(e.hp<=0){killFoe(e);return}
  if(e.boss&&!e.p2&&e.hp<e.max*.5){e.p2=true;banner('',TH.boss+' calls its minions!',2200);for(let i=0;i<3;i++)spawn(level>=2?'imp':'husk',new T.Vector3(e.pos.x+rand(-6,6),0,e.pos.z+rand(-6,6)))}}
function chain(src,dm){const near=foes.filter(o=>o!==src&&!o.dead&&o.pos.distanceTo(src.pos)<8).sort((a,b)=>a.pos.distanceTo(src.pos)-b.pos.distanceTo(src.pos)).slice(0,2);
  near.forEach(o=>{boltFx(src.pos,o.pos);hitFoe(o,Math.max(1,Math.round(dm*.6)),{col:'#9fd0ff'})})}
function quake(){const f=fwd(P.S.face),c=new T.Vector3(P.pos.x+f[0]*1.8,P.pos.y,P.pos.z+f[1]*1.8);ring(c,5.5,0xffb060,.55);shake=Math.max(shake,.35);buzz(30);
  foes.forEach(e=>{if(e.dead)return;const d=e.pos.clone().sub(c);d.y=0;if(d.length()<5.2){hitFoe(e,Math.round(28*P.dmgMul),{kb:d.normalize().multiplyScalar(2.4)})}})}
function crescent(col,r0,r1,arc){return new T.Mesh(new T.RingGeometry(r0,r1,28,1,Math.PI/2-arc/2,arc),new T.MeshBasicMaterial({color:col,transparent:true,opacity:.9,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending}))}
function puff(pos,col,size,dur,rise){const s=new T.Sprite(softMat.clone());s.material.color.setHex(col);s.position.copy(pos);addFx(s,dur,(u,o)=>{o.scale.setScalar(size*(1-u*.5));o.position.y+=rise*.016;o.material.opacity=1-u})}
// every swing shows the powers you own: wind crescent (+ a wind slash that flies out), fire arc, lightning bolts
function baseSlash(){const S=P.S,f=fwd(S.face),ci=S.at.ci||0,big=S.at.heavy?1.3:1,col=ci%2?DES.fx2:DES.fx,dir=ci%2?-1:1,face=S.face;
  const g=new T.Group(),th=new T.Group(),a=crescent(col,1.5*big,2.1*big,2.8),b=crescent(0xffffff,1.85*big,2.02*big,2.4);
  a.rotation.x=b.rotation.x=-Math.PI/2;th.add(a,b);th.rotation.z=dir*.42;g.add(th);g.position.set(P.pos.x,P.pos.y+1.15,P.pos.z);
  addFx(g,.34,(u,o)=>{const e=easeOut(u);o.rotation.y=face+dir*(.95-1.9*e);o.scale.setScalar(.85+.4*e);a.material.opacity=.85*(1-u);b.material.opacity=1-u});
  for(let i=0;i<5;i++){const ph=(i/4-.5)*2.4,c=Math.cos(ph),sn=Math.sin(ph);puff(new T.Vector3(P.pos.x+(f[0]*c-f[1]*sn)*1.9*big,P.pos.y+1.1,P.pos.z+(f[0]*sn+f[1]*c)*1.9*big),col,1.1,.4,1)}}
function slashFx(){const S=P.S,f=fwd(S.face),W=powers.has('swift'),F=powers.has('fire'),B=powers.has('bolt');baseSlash();if(!W&&!F&&!B)return;
  const cols=[];if(W)cols.push(0xd8f4ff);if(F)cols.push(0xff7a20);if(B)cols.push(0x9fd0ff);
  const side=S.at.kind===1||S.at.kind===4,big=S.at.heavy?1.35:1;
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
function swordHits(){const S=P.S,f=fwd(S.face),A=S.at.A;if(!S.at.slashed){S.at.slashed=true;slashFx()}
  foes.forEach(e=>{if(e.dead||S.at.hits.has(e))return;const d=e.pos.clone().sub(P.pos);d.y=0;const dist=d.length();if(dist>A.reach+(e.heavy?.4:0)+(e.boss?.9:0))return;
    if(dist>.8&&(d.x*f[0]+d.z*f[1])/dist<A.dot)return;S.at.hits.add(e);
    let dm=A.dm*rand(.9,1.15)*P.dmgMul;if(powers.has('fire'))dm*=1.25;
    if(P.rip>0){dm*=1.8;P.rip=0;dmgText(e.pos,'RIPOSTE!','#ffe08a');shake=Math.max(shake,.3)}   // a counter right after a parry hits much harder
    dm=Math.round(dm);
    hitFoe(e,dm,{kb:d.normalize().multiplyScalar(A.kb*(e.heavy?.4:1))});buzz(12);P.mp=Math.min(100,P.mp+4);
    if(!e.dead&&powers.has('fire')){e.burn=3;e.burnDps=Math.round(8*P.dmgMul)}
    if(powers.has('bolt'))chain(e,dm)});
  if(S.at.heavy&&powers.has('quake')&&!S.at.quaked){S.at.quaked=true;quake()}}

/* ---------- active powers: the Power button (fire wave + thunderstorm) and Wings ---------- */
const pshots=[];
function skyBolt(pos){const g=new T.Group(),top=new T.Vector3(pos.x+rand(-.6,.6),17,pos.z+rand(-.6,.6));
  for(let k=0;k<3;k++){const pts=[];for(let i=0;i<=9;i++){const p=top.clone().lerp(pos,i/9);if(i>0&&i<9){p.x+=rand(-.7,.7);p.z+=rand(-.7,.7)}pts.push(p)}
    g.add(new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:k?0x9fd0ff:0xffffff,transparent:true})))}
  const fl=new T.Sprite(softMat.clone());fl.material.color.setHex(0xbfe0ff);fl.scale.set(4,4,1);fl.position.set(pos.x,pos.y+.8,pos.z);g.add(fl);
  addFx(g,.35,(u,o)=>{o.children.forEach(c=>{c.material.opacity=1-u})})}
function thunder(){const c=foes.filter(e=>!e.dead&&e.pos.distanceTo(P.pos)<17).sort((a,b)=>a.pos.distanceTo(P.pos)-b.pos.distanceTo(P.pos)).slice(0,5);
  c.forEach(e=>{skyBolt(e.pos);ring(e.pos,2.6,0x9fd0ff,.4);hitFoe(e,Math.round(42*P.dmgMul),{col:'#9fd0ff'});
    if(!e.dead){if(!e.boss){e.st='stagger';e.tm=1}if(powers.has('fire')){e.burn=3;e.burnDps=Math.round(8*P.dmgMul)}}});
  if(c.length){shake=Math.max(shake,.4);buzz([30,30,50])}return c.length>0}
function fireWave(){const f=fwd(P.S.face),g=new T.Group();
  [0xffd070,0xff8a20,0xff5a10,0xff4a10,0xc83a10].forEach((c,i)=>{const s=new T.Sprite(softMat.clone());s.material.color.setHex(c);const z=2.6-i*.35;s.scale.set(z,z,1);s.position.set(-f[0]*i*.55,0,-f[1]*i*.55);g.add(s)});
  g.position.set(P.pos.x+f[0]*1.2,P.pos.y+P.fh+1.2,P.pos.z+f[1]*1.2);scene.add(g);
  pshots.push({g,dx:f[0],dz:f[1],life:1.05,hit:new Set(),flick:true});ring(P.pos,2,0xff8a30,.35)}
function updatePShots(dt){for(let i=pshots.length-1;i>=0;i--){const s=pshots[i],p=s.g.position;p.x+=s.dx*(s.spd||17)*dt;p.z+=s.dz*(s.spd||17)*dt;s.life-=dt;
  if(s.flick)s.g.children.forEach((c,k)=>{c.scale.setScalar((2.6-k*.35)*(1+Math.sin(clock*25+k*2)*.12))});
  foes.forEach(e=>{if(e.dead||s.hit.has(e))return;if(Math.hypot(e.pos.x-p.x,e.pos.z-p.z)<1.6+(e.boss?1.4:e.heavy?.5:0)){s.hit.add(e);
    hitFoe(e,s.dmg||Math.round(34*P.dmgMul),{kb:new T.Vector3(s.dx,0,s.dz).multiplyScalar(e.heavy?.3:1.5)});if(!e.dead&&s.burn!==false){e.burn=4;e.burnDps=Math.round(10*P.dmgMul)}}});
  const blocked=colliders.some(c=>Math.hypot(p.x-c.x,p.z-c.z)<c.r+.2)||Math.abs(p.x)>39||Math.abs(p.z)>39;
  if(s.life<=0||blocked){if(blocked)ring(new T.Vector3(p.x,p.y-1.1,p.z),2.2,0xff8a30,.3);scene.remove(s.g);s.g.children.forEach(c=>{if(c.isMesh)c.geometry.dispose();c.material.dispose()});pshots.splice(i,1)}}}
function castPower(){const F=powers.has('fire'),B=powers.has('bolt');if(P.dead||transitioning||P.cdPow>0||(!F&&!B))return;
  if(P.mp<40){dmgText(P.pos,'Power low','#9fb0ff');return}
  let ok=false;if(B)ok=thunder();if(F){fireWave();ok=true}
  if(!ok){dmgText(P.pos,'No target','#9fb0ff');return}
  P.mp-=40;P.cdPow=.6;P.S.at={t:0,dur:.38,kind:1,fx:true,hits:new Set()};buzz(25)}
const FLYLBL='🦅<br><small>Fly</small>',LANDLBL='🦅<br><small>Land</small>';
function setFlyLabel(){$('bF').innerHTML=P.fly?LANDLBL:FLYLBL}
function setFly(v){if(P.fly===v)return;P.fly=v;P.S.at=null;P.S.roll=null;if(v){ring(P.pos,2.4,0xcfe8ff,.5);buzz(20)}setFlyLabel()}
function toggleFly(){if(!powers.has('fly')||P.dead||transitioning)return;if(P.fly)setFly(false);else if(P.mp>=15)setFly(true);else dmgText(P.pos,'Power low','#9fb0ff')}

function updatePlayer(dt,t){
  const S=P.S;P.iframe=Math.max(0,P.iframe-dt);P.stT-=dt;if(P.stT<=0)P.st=Math.min(100,P.st+P.stRegen*dt);S.hit=Math.max(0,S.hit-dt);P.comboT=Math.max(0,P.comboT-dt);P.rip=Math.max(0,P.rip-dt);
  if(P.dead||transitioning){S.guard=0;S.ready=0;P.guard=false}
  P.fh+=((P.fly?4.2:0)-P.fh)*Math.min(1,dt*5);P.cdPow=Math.max(0,P.cdPow-dt);
  if(P.fly){P.mp-=10*dt;if(P.mp<=0){P.mp=0;setFly(false)}}else P.mp=Math.min(100,P.mp+(powers.has('swift')?9:7)*dt);
  if(transitioning){P.vel.set(0,0,0);S.sp=0;pose(hero,S,dt,t);return}
  if(P.dead){S.dead+=dt;if(S.dead>1.2&&(key.Space||P.wantAtk>0)){respawn()}pose(hero,S,dt,t);return}
  if(holdAtk)P.wantAtk=.35;
  if(P.wantAtk>0){P.wantAtk-=dt;startAttack();if(S.at&&S.at.t<.02)P.wantAtk=0}
  const wg=holdBlock&&!S.roll&&!S.at&&S.hit<=0&&!P.fly&&P.st>0;
  if(wg&&!P.guard){P.guard=true;P.guardT=0}else if(!wg)P.guard=false;if(P.guard)P.guardT+=dt;S.guard=P.guard?1:0;
  S.ready=!P.fly&&foes.some(e=>!e.dead&&Math.abs(e.pos.x-P.pos.x)<10&&Math.abs(e.pos.z-P.pos.z)<10);
  const m=moveInput(),MAXV=5.4*P.spd*(P.fly?1.35:1);
  if(S.roll){S.roll.t+=dt;P.vel.x=S.roll.dx*8.4*P.spd;P.vel.z=S.roll.dz*8.4*P.spd;if(S.roll.t>=S.roll.dur){S.roll=null}}
  else if(S.at){S.at.t+=dt;const u=S.at.t/S.at.dur;const f=fwd(S.face),push=!S.at.fx&&u>.35&&u<.62?(S.at.A?S.at.A.push:4):0;P.vel.x=f[0]*push;P.vel.z=f[1]*push;
    if(!S.at.fx&&u>.38&&u<.55)swordHits();if(S.at.t>=S.at.dur){if(S.at.ci!=null){P.comboIdx=S.at.ci;P.comboT=.45}S.at=null}}
  else if(S.hit<=0){const GV=P.guard?.55:1;P.vel.x+=(m[0]*MAXV*GV-P.vel.x)*Math.min(1,dt*10);P.vel.z+=(m[1]*MAXV*GV-P.vel.z)*Math.min(1,dt*10);
    if(P.lock&&!P.lock.dead){const d=P.lock.pos.clone().sub(P.pos);S.face+=adiff(S.face,heading(d.x,d.z))*Math.min(1,dt*12)}
    else if(P.guard)S.face+=adiff(S.face,heading(-Math.sin(yaw),-Math.cos(yaw)))*Math.min(1,dt*12)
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
      if(e.boss){ring(e.pos,D.aoe,0xff5a20,.5);shake=Math.max(shake,.5);buzz(30);if(dist<D.aoe)hurtPlayer(e.dmg,e.pos,false,e)}   // the archdemon's ground slam
      else if(dist<e.rng+.5)hurtPlayer(e.dmg,e.pos,false,e)}
    if(e.tm<=0){S.at=null;e.st='recover';e.tm=D.rec}}
  else if(e.st==='castwind'){face();S.sp*=.8;S.prep=Math.min(1,S.prep+dt/(D.wind*.8));
    if(e.tm<=0){const from=e.pos.clone();from.y+=1.3*e.sc;from.x+=dir.x*.8;from.z+=dir.z*.8;const a=Math.atan2(dir.z,dir.x),n=e.boss?(level>=4?5:3):1;
      for(let i=0;i<n;i++){const aa=a+(i-(n-1)/2)*.3;shoot(from,{x:Math.cos(aa),z:Math.sin(aa)},Math.round(e.dmg*(e.boss?.6:1)),D.flameCol||0xff6a20,e.boss?8:9.5)}
      S.prep=0;S.at={t:0,dur:.4,kind:0};e.st='cast';e.tm=.4;e.cd=rand(2.4,4)*(e.boss?.8:1)}}
  else if(e.st==='cast'){S.at.t+=dt;if(e.tm<=0){S.at=null;e.st='recover';e.tm=D.rec}}
  else if(e.st==='recover'){S.sp*=.9;if(e.tm<=0)e.st='chase'}
  else if(e.st==='stagger'){if(e.tm<=0)e.st='chase'}
  foes.forEach(o=>{if(o!==e&&!o.dead){const q=e.pos.clone().sub(o.pos);q.y=0;const l=q.length();if(l<1.3&&l>.01){e.pos.addScaledVector(q.divideScalar(l),(1.3-l)*.5)}}});
  pushOut(e.pos,.5);e.pos.y+=(groundY(e.pos.x,e.pos.z)-e.pos.y)*Math.min(1,dt*10);if(e.st==='stagger')S.sp=0;
  pose(e.rig,S,dt,t);
  if(e.rig.creature){const C=e.rig.creature,parts=e.rig.creatureParts||{};const moving=e.st==='chase'||e.st==='wind'||e.st==='strike';
    C.position.y=.05+(moving?Math.abs(Math.sin(t*9))*.055:Math.sin(t*2)*.018);
    if(e.type==='boss'&&e.rig.creature){const kind=['king','wolf','dragon','croc','king'][(level-1)%5];
      if(kind==='dragon'){if(parts.wingL)parts.wingL.rotation.z=Math.sin(t*5)*.22+(e.st==='strike'?.5:0);if(parts.wingR)parts.wingR.rotation.z=-Math.sin(t*5)*.22-(e.st==='strike'?.5:0)}
      if(kind==='wolf'||kind==='croc'){['legL','legR','rearL','rearR'].forEach((k,i)=>{if(parts[k])parts[k].rotation.x=Math.sin(t*9+i*Math.PI)*.32*(moving?1:.15)})}
      if(kind==='king'){C.rotation.z=e.st==='strike'?.12:Math.sin(t*2)*.015}
    }}
  if(e.flash>0){e.flash-=dt}});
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
  const D=cam.aspect<1?8.6:6.2,hgt=Math.sin(pitch)*D+1.2,hor=Math.cos(pitch)*D;cp.set(tgt.x+Math.sin(cy)*hor,tgt.y+hgt-1.2,tgt.z+Math.cos(cy)*hor);
  cp.x=clamp(cp.x,-38,38);cp.z=clamp(cp.z,-38,38);cp.y=Math.max(cp.y,.8);cam.position.lerp(cp,Math.min(1,dt*9));
  if(shake>.003){cam.position.x+=rand(-1,1)*shake;cam.position.y+=rand(-1,1)*shake*.6;shake*=Math.pow(.02,dt)}
  cam.lookAt(tgt);
  moon.position.set(P.pos.x-18,P.pos.y+38,P.pos.z-8);moon.target.position.copy(P.pos);
  flames.forEach(f=>{const k=1+Math.sin(clock*13+f.p)*.1+Math.sin(clock*7.3+f.p*2)*.08;f.s.scale.set(f.size*k,f.size*1.5*k,1)});
  lights.forEach(l=>{l.L.intensity=2.6+Math.sin(clock*11+l.p)*.5+Math.sin(clock*5.2+l.p)*.4});
  emberStep(dt);
  $('hp').firstChild.style.width=P.hp/P.max*100+'%';$('st').firstChild.style.width=P.st+'%';$('mp').firstChild.style.width=P.mp+'%';$('bP').classList.toggle('dim',P.mp<40);$('bF').classList.toggle('dim',!P.fly&&P.mp<15);
  const boss=foes.find(e=>e.boss&&!e.dead),bb=$('boss');
  if(boss){bb.style.display='block';$('bossname').textContent=TH.boss;$('bosshp').firstChild.style.width=Math.max(0,boss.hp/boss.max*100)+'%'}else bb.style.display='none';
  const lk=$('lock');if(P.lock&&!P.lock.dead){const q=P.lock.pos.clone();q.y+=2.4*P.lock.sc;q.project(cam);lk.style.display='block';lk.style.left=(q.x*.5+.5)*innerWidth+'px';lk.style.top=(-q.y*.5+.5)*innerHeight+'px'}else lk.style.display='none';
  ren.render(scene,cam);requestAnimationFrame(frame)}

/* ---------- pause menu, settings, restart ---------- */
const W=el=>parseFloat(getComputedStyle(el).width)||0;
const DIFFNOTE={easy:'Fewer, weaker, slower demons. Great for learning the streets.',normal:'The intended challenge.',hard:'More, tougher and faster demons that hit harder. Souls are worth more.'};
const saveSettings=()=>{try{localStorage.setItem(SETK,JSON.stringify(settings))}catch(e){}};
const bind=(id,fn)=>$(id).addEventListener('click',e=>{fn();e.currentTarget.blur()});
const hx=n=>'#'+n.toString(16).padStart(6,'0');

function releaseInputs(){holdAtk=false;holdBlock=false;P.wantAtk=0;for(const k in key)key[k]=0;joy.on=false;joy.id=null;joy.x=joy.y=0;look.id=null;
  $('joy').classList.remove('on');$('joy').firstChild.style.transform='';document.querySelectorAll('.btn.on').forEach(b=>b.classList.remove('on'))}
function setPaused(v){paused=v;if(v)releaseInputs()}
function showView(v){$('vMain').style.display=v==='main'?'block':'none';$('vSet').style.display=v==='set'?'block':'none';$('menu').classList.toggle('set',v==='set')}
function openMenu(v){if(editing)return;$('menu').style.display='flex';showView(v||'main');setPaused(true);$('bPause').textContent='▶'}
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
  hero.capeMat.color.setHex(DES.cape);hero.plumeMat.color.setHex(DES.plume);hero.bladeMat.color.setHex(DES.bladeCol);hero.root.scale.setScalar(DES.scale);
  hero.accentMat.color.setHex(DES.trim);hero.plateMat.color.setHex(DES.plate||0x252a36)}
applyDesign();
$('chars').innerHTML=DESIGNS.map(d=>'<div class="chr" data-id="'+d.id+'"><div class="sw"><i style="background:'+hx(d.armor)+'"></i><i style="background:'+hx(d.trim)+'"></i><i style="background:'+hx(d.cape)+'"></i></div>'+d.name+'</div>').join('');
$('chars').addEventListener('click',e=>{const c=e.target.closest('.chr');if(!c)return;settings.char=c.dataset.id;saveSettings();applySettings()});

// control layout (buttons can be dragged anywhere; positions are saved as fractions of the screen)
const MOVABLE=['bA','bB','bR','bL','bP','bF','joy'];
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
bind('mResume',closeMenu);bind('mRes2',closeMenu);
bind('mSettings',()=>{disarm();showView('set')});bind('mBack',()=>{disarm();showView('main')});
bind('mRestartL',()=>arm('mRestartL',()=>{closeMenu();restartLevel()}));
bind('mNew',()=>arm('mNew',()=>{closeMenu();newGame()}));
bind('mEdit',startEdit);bind('eDone',endEdit);
bind('eReset',()=>{settings.pos={};saveSettings();applyPos()});
bind('mResetC',()=>{Object.assign(settings,{hand:'right',bstyle:'ring',jmode:'fixed',bsize:1,bop:1,pos:{}});saveSettings();applySettings()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!paused&&!editing)openMenu('main')});   // auto-pause when you leave the tab


/* ---------- fullscreen + orientation ---------- */
const FSE=document.documentElement,canFS=!!(FSE.requestFullscreen||FSE.webkitRequestFullscreen);
const inFS=()=>!!(document.fullscreenElement||document.webkitFullscreenElement);
const isApp=()=>matchMedia('(display-mode: fullscreen)').matches||matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
async function goFS(){try{await (FSE.requestFullscreen||FSE.webkitRequestFullscreen).call(FSE,{navigationUI:'hide'})}catch(e){}}   // fullscreen only when YOU ask for it; we never lock the screen's rotation
function exitFS(){try{(document.exitFullscreen||document.webkitExitFullscreen).call(document)}catch(e){}}
function toggleFS(){
  if(inFS()){exitFS();return}
  if(canFS){goFS();return}
  // iPhone Safari has no fullscreen API: the only way is installing the page as an app
  banner('Full screen','On iPhone: tap Share, then “Add to Home Screen”, and open the game from your home screen',5200);
}
if(isApp())$('bFS').style.display='none';
bind('bFS',toggleFS);
let fsTried=false;
addEventListener('pointerup',e=>{if(fsTried||e.pointerType==='mouse'||settings.fsauto!=='on'||!canFS||inFS()||isApp())return;fsTried=true;goFS()});
// asked to turn the phone: pause until it is landscape again
// portrait is fine: the game never pauses or blocks the screen when you hold the phone upright. A small tip (once) suggests landscape.
const portrait=matchMedia('(orientation:portrait) and (pointer:coarse)');let tipDone=false,tipT=0;
function rotTip(){if(tipDone||!portrait.matches)return;const d=$('rotTip');if(!d)return;tipDone=true;d.style.display='flex';clearTimeout(tipT);tipT=setTimeout(()=>{d.style.display='none'},7000)}
if($('rotTipX'))bind('rotTipX',()=>{$('rotTip').style.display='none'});
(portrait.addEventListener?portrait.addEventListener('change',rotTip):portrait.addListener(rotTip));setTimeout(rotTip,1800);

/* ---------- go! ---------- */
applySettings();const sv=loadSave();P.souls=sv.souls|0;startLevel(Math.max(1,sv.level|0));
requestAnimationFrame(t=>{last=t;frame(t)});
window.fortress={pose,newState,P,foes,hero,cam,spawn,scene,get yaw(){return yaw},set yaw(v){yaw=v},key,startAttack,roll,startLevel,completeLevel,nextWave,castPower,toggleFly,get level(){return level},get powers(){return [...powers]},
  hurtPlayer,reset(){newGame()}};
})();
