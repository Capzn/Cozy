import * as THREE from 'three';
import {M,G,mesh,tree,treeKind,model,person} from './art.js';
import {SIZE,DAY,CYCLE,RES,BUILDINGS as B,SEASONS,SEASON_DAYS} from './config.js';
import {at,tiles} from './world.js';
import {S,tick,place,canPlace,spawn,cap,used} from './sim.js';
const $=q=>document.querySelector(q),H=h=>h*.6;
const R=new THREE.WebGLRenderer({antialias:true});R.setPixelRatio(Math.min(devicePixelRatio,2));R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;document.body.prepend(R.domElement);
const scene=new THREE.Scene(),cam=new THREE.OrthographicCamera(),target=new THREE.Vector3(250,0,250);
const hemi=new THREE.HemisphereLight(0xe4eeff,0xb08a90,1.6),sun=new THREE.DirectionalLight(0xffffff,2);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-35,right:35,top:35,bottom:-35});scene.add(hemi,sun,sun.target);
const chunks=new Map(),C=24,o=new THREE.Object3D();
function chunk(cx,cz){
 const g=new THREE.Group(),lists=new Map();
 const add=(geo,m,x,y,z,sx=1,sy=sx,sz=sx)=>{const k=geo.uuid+m.uuid;if(!lists.has(k))lists.set(k,[geo,m,[]]);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.updateMatrix();lists.get(k)[2].push(o.matrix.clone())};
 for(let x=cx*C;x<Math.min(SIZE,cx*C+C);x++)for(let z=cz*C;z<Math.min(SIZE,cz*C+C);z++){
  const t=at(x,z),y=H(t.h),r=(x*73+z*151+x*z*7)%101;
  if(t.water){add(G.block,M.water,x,-.3,z);continue}
  add(G.block,M.dirt,x,(y-1.4)/2,z,1,y+.8,1);add(G.block,t.bridge?M.wood:M.grass,x,y-.1,z,1,.2,1);
  for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]){const n=at(x+dx,z+dz);if(!n||(!n.water&&n.h>=t.h)||t.bridge)continue;
   const ex=x+dx*.45,ez=z+dz*.45;
   add(G.soft,M.grass,ex,y-.14,ez,dx?.24:1.08,.3,dz?.24:1.08);
   add(G.ball,M.grass,ex+dz*((r%5)/8-.25),y-.27,ez+dx*((r%7)/12-.25),dx?.18:.55,.25+(r%3)*.07,dz?.18:.55);
   if(r%3)add(G.ball,M.pebble,x+dx*.5+dz*((r%9)/14-.3),y-.55-(r%4)*.07,z+dz*.5+dx*((r%9)/14-.3),dx?.08:.24,.17,dz?.08:.24)}
  if(t.obj==='rock'){add(G.rock,M.rock,x-.1,y+.15,z,.9+r%4/10);add(G.rock,M.rock,x+.25,y+.08,z+.2,.55)}
  else if(t.obj==='tree'){if(!t.felling){const s=t.grow*(.85+r%5/12),[k,mm]=treeKind(x,z);
    if(k==='pine')add(G.block,M.trunk,x,y+.2*s,z,.14*s,.4*s,.14*s);else add(G.stem,M.trunk,x,y,z,s);add(G[k],mm,x,y,z,s)}}
  else if(!t.b&&!t.bridge){if(r<9)add(G.tuft,M.leaf,x,y,z,.7+r%3/5);else if(r<12){add(G.tuft,M.leaf,x,y,z,.6);add(G.bloom,M.flower,x,y,z)}
    else if((x===250&&z>251&&z<262)||(z===254&&x>242&&x<259))add(G.soft,M.stone,x,y+.02,z,.72,.07,.5)}
 }
 for(const [geo,m,list] of lists.values()){const im=new THREE.InstancedMesh(geo,m,list.length);list.forEach((v,i)=>im.setMatrixAt(i,v));im.castShadow=m!==M.water&&m!==M.grass;im.receiveShadow=true;g.add(im)}
 scene.add(g);return g;
}
const drop=k=>{const g=chunks.get(k);if(g){scene.remove(g);g.children.forEach(m=>m.dispose());chunks.delete(k)}};
function stream(){
 const want=new Set(),n=Math.ceil(zoom*2.4/C),cx=target.x/C|0,cz=target.z/C|0;
 for(let i=cx-n;i<=cx+n;i++)for(let j=cz-n;j<=cz+n;j++)if(i>=0&&j>=0&&i*C<SIZE&&j*C<SIZE){const k=i+','+j;want.add(k);if(!chunks.has(k))chunks.set(k,chunk(i,j))}
 for(const k of chunks.keys())if(!want.has(k))drop(k);
}
const stageOf=b=>{if(b.done)return 5;const c=Object.entries(B[b.type].cost),f=c.reduce((n,[r])=>n+(b.got[r]||0),0)/c.reduce((n,[,v])=>n+v,0);return f===0?0:f<1?1:b.work<8?2:b.work<16?3:4};
const views=new Map(),men=new Map(),falls=new Map(),chips=[],growing=new Set();
const redraw=(x,z)=>drop((x/C|0)+','+(z/C|0));
function chip(x,y,z,m){const o=mesh(G.block,m,x,y,z,scene,.07);chips.push({o,t:.5,v:new THREE.Vector3(Math.random()*2-1,1.5+Math.random(),Math.random()*2-1)})}
function animate(s,dt,now){
 let g=men.get(s);if(!g){men.set(s,g=person(s));scene.add(g)}g.visible=!s.inside;
 const u=g.userData,step=s.q[0],work=!s.inside&&step?.kind,a=acc/.1;
 let x=s.px+(s.x-s.px)*a,z=s.pz+(s.z-s.pz)*a;
 if(work){const [tx,tz]=step.at,dx=s.x-tx,dz=s.z-tz,l=Math.hypot(dx,dz),d=step.kind==='build'?1.35:.65;
  x=tx+(l?dx/l:1)*d;z=tz+(l?dz/l:0)*d}
 const goal=new THREE.Vector3(x,H(at(s.x,s.z).h),z);if(!u.init){g.position.copy(goal);u.init=true}
 const dx=goal.x-g.position.x,dz=goal.z-g.position.z,walking=Math.hypot(dx,dz)>.03;
 if(work)g.rotation.y=Math.atan2(step.at[0]-g.position.x,step.at[1]-g.position.z);else if(walking)g.rotation.y=Math.atan2(dx,dz);
 g.position.lerp(goal,Math.min(1,dt*8*speed));
 const phase=(u.phase||0)+dt*speed*(work?7:11),hit=work&&Math.floor(phase/6.283)>Math.floor((u.phase||0)/6.283);u.phase=phase;
 const swing=walking&&!work?Math.sin(phase)*.7:0;u.legs[0].rotation.x=swing;u.legs[1].rotation.x=-swing;
 const arm=work?-.6-(Math.sin(phase)+1)*.95:s.carry?-1.35:null;
 u.arms[0].rotation.x=arm??-swing;u.arms[1].rotation.x=arm??swing;
 for(const [k,t] of Object.entries(u.tools))t.visible=k===work;
 u.loads.wood.visible=s.carry?.r==='wood';u.loads.stone.visible=!!s.carry&&s.carry.r!=='wood';
 // Baum wackelt bei jedem Hieb und kippt am Ende um
 let f=falls.get(s);
 if(f&&(work!=='chop'||f.step!==step)){scene.remove(f.tree);f.tile.felling=false;redraw(f.x,f.z);falls.delete(s);f=null}
 if(work==='chop'){const [tx,tz]=step.at,t=at(tx,tz);
  if(!f){f={step,x:tx,z:tz,tile:t,tree:tree(tx,tz),shake:0};f.tree.position.set(tx,H(t.h),tz);scene.add(f.tree);t.felling=true;redraw(tx,tz);falls.set(s,f)}
  const p=THREE.MathUtils.clamp((8-step.t+acc)/8,0,1),fall=Math.max(0,(p-.7)/.27);
  if(hit){f.shake=1;for(let i=0;i<5;i++)chip(tx,H(t.h)+.35,tz,i%2?M.wood:treeKind(tx,tz)[1])}
  f.shake=Math.max(0,f.shake-dt*4);
  const ax=new THREE.Vector3(tz-g.position.z,0,g.position.x-tx).normalize();
  f.tree.quaternion.setFromAxisAngle(ax,fall>0?-Math.min(1,fall*fall)*1.5:Math.sin(now/30)*f.shake*.09)}
 if(hit&&work!=='chop')for(let i=0;i<4;i++)chip(step.at[0]+(g.position.x-step.at[0])*.5,H(at(s.x,s.z).h)+.3,step.at[1]+(g.position.z-step.at[1])*.5,work==='mine'?M.grey:M.wood);
}
place('townhall',249,249,true);for(let i=0;i<6;i++)spawn();
// Werkzeuge und Eingabe
let tool=null,sel=null,speed=1;const keys={},ray=new THREE.Raycaster(),mouse=new THREE.Vector2(),ghost=mesh(G.col,new THREE.MeshBasicMaterial({transparent:true,opacity:.45}),0,0,0,scene);ghost.visible=false;
const costs=d=>Object.entries(d.cost).map(([r,n])=>n+' '+RES[r]).join(', ');
for(const [id,d] of [[null,{name:'Auswahl',cost:{}}],...Object.entries(B).filter(([,d])=>!d.unique)]){const el=document.createElement('button');el.textContent=d.name+(id?` (${costs(d)})`:'');el.className=id?'':'on';
 el.onclick=()=>{tool=id;ghost.visible=false;document.querySelectorAll('#tools button').forEach(x=>x.classList.toggle('on',x===el))};$('#tools').append(el)}
document.querySelectorAll('[data-s]').forEach(el=>el.onclick=()=>{speed=+el.dataset.s;document.querySelectorAll('[data-s]').forEach(x=>x.classList.toggle('on',x===el))});
function pick(e){mouse.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);ray.setFromCamera(mouse,cam);
 const hit=ray.intersectObjects([...chunks.values()],true)[0];return hit&&[Math.round(hit.point.x),Math.round(hit.point.z)]}
let down=null,moved=0,zoom=9;const el=R.domElement;
el.onpointerdown=e=>{down=[e.clientX,e.clientY];moved=0;el.setPointerCapture(e.pointerId)};
el.onpointermove=e=>{
 if(down){const dx=e.clientX-down[0],dy=e.clientY-down[1],k=2*zoom/innerHeight;moved+=Math.abs(dx)+Math.abs(dy);down=[e.clientX,e.clientY];pan((-dx-dy*1.7)*k*.707,(dx-dy*1.7)*k*.707)}
 else if(tool){const p=pick(e);ghost.visible=!!p;if(p){const n=B[tool].size;ghost.position.set(p[0]+(n-1)/2,H(at(...p).h)+.1,p[1]+(n-1)/2);ghost.scale.set(n,.15,n);ghost.material.color.set(canPlace(tool,...p)?0x66ff88:0xff5544)}}};
el.onpointerup=e=>{down=null;if(moved>6)return;const p=pick(e);if(!p)return;if(tool)place(tool,...p);else sel=at(...p)?.b};
el.onwheel=e=>{zoom=THREE.MathUtils.clamp(zoom*Math.exp(e.deltaY*.001),7,30);resize()};
onkeydown=e=>keys[e.code]=true;onkeyup=e=>keys[e.code]=false;onblur=()=>Object.keys(keys).forEach(k=>keys[k]=false);
function pan(x,z){target.x=THREE.MathUtils.clamp(target.x+x,10,SIZE-10);target.z=THREE.MathUtils.clamp(target.z+z,10,SIZE-10)}
function resize(){const a=innerWidth/innerHeight;Object.assign(cam,{left:-zoom*a,right:zoom*a,top:zoom,bottom:-zoom,near:1,far:300});cam.updateProjectionMatrix();R.setSize(innerWidth,innerHeight)}
onresize=resize;resize();
let last=performance.now(),acc=0,uiT=0,regrow=8;
R.setAnimationLoop(now=>{
 const dt=Math.min(.1,(now-last)/1000);last=now;acc+=dt*speed;
 while(acc>=.1){tick(.1);acc-=.1}
 const k=dt*zoom,u=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0),r=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
 pan((r-u)*k*.7,(-r-u)*k*.7);
 // nachwachsende Bäume
 if(S.dirty.size){for(const i of S.dirty){tiles.growing.add(tiles[i]);growing.add(i);drop((i%SIZE/C|0)+','+(i/SIZE/C|0))}S.dirty.clear()}
 if(speed&&(regrow-=dt*speed)<0){regrow=8;for(const i of growing){redraw(i%SIZE,i/SIZE|0);if(tiles[i].grow>=1)growing.delete(i)}}
 stream();
 const season=(S.day-1)/SEASON_DAYS%4|0,se=SEASONS[season],night=S.time>=DAY;
 for(const k of ['grass','leaf','pink','purple','pine'])M[k].color.set(se[k]);sun.color.set(night?0x6f86c9:se.sun);sun.intensity=night?.5:2;hemi.intensity=night?.5:1.5;scene.background=new THREE.Color(night?0x25314f:0xc3d5e8);
 cam.position.set(target.x+60,60*.816,target.z+60);cam.lookAt(target);sun.position.set(target.x+25,40,target.z+10);sun.target.position.copy(target);
 for(const b of S.buildings){let v=views.get(b);const st=stageOf(b);if(v?.st!==st){if(v){scene.remove(v.g);v.g.userData.roof.dispose()}v={st,g:model(b,st,H(at(b.x,b.z).h))};views.set(b,v);scene.add(v.g)}v.g.userData.roof.color.set(season===3?0xe6eef5:B[b.type].roof)}
 for(const s of S.settlers)animate(s,speed?dt:0,now);
 for(let i=chips.length-1;i>=0;i--){const c=chips[i],d=speed?dt:0;c.v.y-=7*d;c.o.position.addScaledVector(c.v,d);if((c.t-=d)<0){scene.remove(c.o);chips.splice(i,1)}}
 if((uiT-=dt)<=0){uiT=.25;
  $('#res').innerHTML=Object.entries(RES).map(([r,n])=>`<span>${n}: ${S.res[r]}</span>`).join('')+`<span>👥 ${S.settlers.length}/${S.buildings.reduce((n,b)=>n+(b.done?B[b.type].homes||0:0),0)}</span><span>📦 ${used()}/${cap()}</span>`;
  const h=night?(S.time-DAY)/(CYCLE-DAY):1+S.time/DAY*23;
  $('#clock').textContent=`Tag ${S.day}, ${String(h|0).padStart(2,'0')}:${String(h%1*60|0).padStart(2,'0')}, ${se.name} ${night?'🌙':'☀️'}`;
  $('#info').style.display=sel?'block':'none';
  if(sel){const d=B[sel.type];$('#info').innerHTML=`<b>${d.name}</b><br>${sel.done?'Fertig':'Im Bau: '+['Material fehlt','Materialtransport','Fundament','Gerüst','Ausbau'][stageOf(sel)]}`+(d.jobs?`<br>Arbeiter: ${sel.workers.length}/${d.jobs}<br>Radius: ${d.radius} Tiles`:'')+(d.homes?`<br>Bewohner: ${sel.residents.length}/${d.homes}`:'')+(d.store?`<br>Lagerraum: ${d.store}`:'')+(!sel.done?'<br>'+Object.entries(d.cost).map(([r,n])=>`${RES[r]}: ${sel.got[r]||0}/${n}`).join('<br>'):'')}
 }
 R.render(scene,cam);
});
