import * as THREE from 'three';
import {RoundedBoxGeometry as Box} from 'addons/geometries/RoundedBoxGeometry.js';
import {SIZE,DAY,CYCLE,RES,BUILDINGS as B,SEASONS,SEASON_DAYS} from './config.js';
import {at,tiles} from './world.js';
import {S,tick,place,canPlace,spawn,cap,used} from './sim.js';
const $=q=>document.querySelector(q),H=h=>h*.6;
const R=new THREE.WebGLRenderer({antialias:true});R.setPixelRatio(Math.min(devicePixelRatio,2));R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;document.body.prepend(R.domElement);
const scene=new THREE.Scene(),cam=new THREE.OrthographicCamera(),target=new THREE.Vector3(250,0,250);
const hemi=new THREE.HemisphereLight(0xdfefff,0x8a6a48,1.5),sun=new THREE.DirectionalLight(0xffffff,2);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-35,right:35,top:35,bottom:-35});scene.add(hemi,sun,sun.target);
const mat=c=>new THREE.MeshStandardMaterial({color:c,roughness:.85});
const M={grass:mat(0),leaf:mat(0),blossom:mat(0),dirt:mat(0xb5744a),trunk:mat(0x7a4e30),rock:mat(0xaaa9a6),water:mat(0x5bb8e8),wall:mat(0xf3dfbd),wood:mat(0xa8733f),skin:mat(0xf0c39a),snow:mat(0xffffff)};
const G={cap:new Box(1,.3,1,1,.08),col:new THREE.BoxGeometry(1,1,1),trunk:new THREE.CylinderGeometry(.09,.13,.7,6),crown:new THREE.IcosahedronGeometry(.55,1),rock:new THREE.DodecahedronGeometry(.45),roof:new THREE.ConeGeometry(.78,.7,4).rotateY(Math.PI/4),body:new Box(.82,.7,.82,2,.08),man:new THREE.CapsuleGeometry(.13,.22,2,8),head:new THREE.SphereGeometry(.13,8,6)};
const mesh=(g,m,x,y,z,p,sx=1,sy=sx,sz=sx)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=o.receiveShadow=true;p.add(o);return o};
// Landschaft: 32er-Chunks, nur im Sichtbereich aufgebaut
const chunks=new Map(),C=32,o=new THREE.Object3D();
function chunk(cx,cz){
 const g=new THREE.Group(),lists=new Map();
 const add=(geo,m,x,y,z,sx=1,sy=sx,sz=sx)=>{const k=geo.uuid+m.uuid;if(!lists.has(k))lists.set(k,[geo,m,[]]);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.updateMatrix();lists.get(k)[2].push(o.matrix.clone())};
 for(let x=cx*C;x<Math.min(SIZE,cx*C+C);x++)for(let z=cz*C;z<Math.min(SIZE,cz*C+C);z++){
  const t=at(x,z),y=H(t.h);
  if(t.water){add(G.col,M.water,x,-.3,z,1,1,1);continue}
  add(G.col,M.dirt,x,(y-1.3)/2,z,1,y+.7,1);add(G.cap,t.bridge?M.wood:M.grass,x,y-.15,z);
  if(t.obj==='rock')add(G.rock,M.rock,x,y+.15,z,.7+(x*z%5)/8);
  if(t.obj==='tree'){const s=t.grow*(.8+(x+z*3)%5/10);add(G.trunk,M.trunk,x,y+.35*s,z,s);add(G.crown,(x*7+z)%6?M.leaf:M.blossom,x,y+s,z,s,s*1.15,s)}
 }
 for(const [geo,m,list] of lists.values()){const im=new THREE.InstancedMesh(geo,m,list.length);list.forEach((v,i)=>im.setMatrixAt(i,v));im.castShadow=m!==M.water;im.receiveShadow=true;g.add(im)}
 scene.add(g);return g;
}
const drop=k=>{const g=chunks.get(k);if(g){scene.remove(g);g.children.forEach(m=>m.dispose());chunks.delete(k)}};
function stream(){
 const want=new Set(),cx=target.x/C|0,cz=target.z/C|0;
 for(let i=cx-2;i<=cx+2;i++)for(let j=cz-2;j<=cz+2;j++)if(i>=0&&j>=0&&i*C<SIZE&&j*C<SIZE){const k=i+','+j;want.add(k);if(!chunks.has(k))chunks.set(k,chunk(i,j))}
 for(const k of chunks.keys())if(!want.has(k))drop(k);
}
// Gebäude je Bauphase
function model(b,stage){
 const d=B[b.type],n=d.size,g=new THREE.Group();g.position.set(b.x+(n-1)/2,H(at(b.x,b.z).h),b.z+(n-1)/2);g.scale.setScalar(n);
 const roof=g.userData.roof??=mat(d.roof);
 mesh(G.col,stage<2?M.dirt:M.rock,0,.03,0,g,.95,.06,.95);
 if(stage===1)for(let i=0;i<4;i++)mesh(G.col,M.wood,-.25+i*.15,.1,.2,g,.1,.1,.4);
 if(stage===3)for(const x of [-.35,.35])for(const z of [-.35,.35]){mesh(G.col,M.wood,x,.4,z,g,.06,.75,.06);mesh(G.col,M.wood,0,.75,z,g,.75,.05,.05)}
 if(stage>=4){mesh(G.body,M.wall,0,.4,0,g,.9);mesh(G.col,M.wood,0,.24,.38,g,.18,.34,.03);for(const x of [-.34,.34])mesh(G.col,M.wood,x,.4,.37,g,.05,.66,.04)}
 if(stage===5){mesh(G.roof,roof,0,1.02,0,g);mesh(G.col,M.rock,.22,1.05,-.15,g,.1,.4,.1);
  g.userData.snow=mesh(G.roof,M.snow,0,1.2,0,g,.55);
  if(b.type==='townhall')mesh(G.roof,roof,0,1.45,0,g,.45,.8,.45);
  for(const x of [-.46,.46])mesh(G.crown,M.blossom,x,.08,.46,g,.15)}
 return g;
}
const stageOf=b=>{if(b.done)return 5;const c=Object.entries(B[b.type].cost),f=c.reduce((n,[r])=>n+(b.got[r]||0),0)/c.reduce((n,[,v])=>n+v,0);return f===0?0:f<1?1:b.work<8?2:b.work<16?3:4};
const views=new Map(),men=new Map();
function person(s){
 const g=new THREE.Group(),shirt=mat(new THREE.Color().setHSL(s.color,.55,.5));
 mesh(G.man,shirt,0,.25,0,g);mesh(G.head,M.skin,0,.6,0,g);mesh(G.head,M.wood,0,.67,-.02,g,.95,.6,.95);
 g.userData.load=mesh(G.col,M.wood,0,.85,0,g,.3,.2,.3);scene.add(g);return g;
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
let down=null,moved=0,zoom=14;const el=R.domElement;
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
let last=performance.now(),acc=0,uiT=0;
R.setAnimationLoop(now=>{
 const dt=Math.min(.1,(now-last)/1000);last=now;acc+=dt*speed;
 while(acc>=.1){tick(.1);acc-=.1}
 const k=dt*zoom,u=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0),r=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
 pan((r-u)*k*.7,(-r-u)*k*.7);
 // nachwachsende Bäume
 if(S.dirty.size){for(const i of S.dirty){tiles.growing.add(tiles[i]);drop((i%SIZE/C|0)+','+(i/SIZE/C|0))}S.dirty.clear()}
 stream();
 const season=(S.day-1)/SEASON_DAYS%4|0,se=SEASONS[season],night=S.time>=DAY;
 M.grass.color.set(se.grass);M.leaf.color.set(se.leaf);M.blossom.color.set(se.blossom);sun.color.set(night?0x6f86c9:se.sun);sun.intensity=night?.5:2;hemi.intensity=night?.5:1.5;scene.background=new THREE.Color(night?0x25314f:0xcfe3f1);
 cam.position.set(target.x+60,60*.816,target.z+60);cam.lookAt(target);sun.position.set(target.x+25,40,target.z+10);sun.target.position.copy(target);
 for(const b of S.buildings){let v=views.get(b);const st=stageOf(b);if(v?.st!==st){if(v){scene.remove(v.g);v.g.userData.roof.dispose()}v={st,g:model(b,st)};views.set(b,v);scene.add(v.g)}if(v.g.userData.snow)v.g.userData.snow.visible=season===3}
 for(const s of S.settlers){let g=men.get(s);if(!g)men.set(s,g=person(s));g.visible=!s.inside;
  const a=acc/.1,x=s.px+(s.x-s.px)*a,z=s.pz+(s.z-s.pz)*a,moving=s.q[0]?.p;
  const goal=new THREE.Vector3(x+(s.id%3-1)*.2,H(at(s.x,s.z).h)+(moving||s.working?Math.abs(Math.sin(now/(s.working?150:110)+s.id))*.08:0),z+(s.id%2)*.2);
  if(!g.userData.init){g.position.copy(goal);g.userData.init=true}
  const dx=goal.x-g.position.x,dz=goal.z-g.position.z;if(Math.hypot(dx,dz)>.02)g.rotation.y=Math.atan2(dx,dz);g.position.lerp(goal,Math.min(1,dt*8*speed));g.userData.load.visible=!!s.carry}
 if((uiT-=dt)<=0){uiT=.25;
  $('#res').innerHTML=Object.entries(RES).map(([r,n])=>`<span>${n}: ${S.res[r]}</span>`).join('')+`<span>👥 ${S.settlers.length}/${S.buildings.reduce((n,b)=>n+(b.done?B[b.type].homes||0:0),0)}</span><span>📦 ${used()}/${cap()}</span>`;
  const h=night?(S.time-DAY)/(CYCLE-DAY):1+S.time/DAY*23;
  $('#clock').textContent=`Tag ${S.day}, ${String(h|0).padStart(2,'0')}:${String(h%1*60|0).padStart(2,'0')}, ${se.name} ${night?'🌙':'☀️'}`;
  $('#info').style.display=sel?'block':'none';
  if(sel){const d=B[sel.type];$('#info').innerHTML=`<b>${d.name}</b><br>${sel.done?'Fertig':'Im Bau: '+['Material fehlt','Materialtransport','Fundament','Gerüst','Ausbau'][stageOf(sel)]}`+(d.jobs?`<br>Arbeiter: ${sel.workers.length}/${d.jobs}<br>Radius: ${d.radius} Tiles`:'')+(d.homes?`<br>Bewohner: ${sel.residents.length}/${d.homes}`:'')+(d.store?`<br>Lagerraum: ${d.store}`:'')+(!sel.done?'<br>'+Object.entries(d.cost).map(([r,n])=>`${RES[r]}: ${sel.got[r]||0}/${n}`).join('<br>'):'')}
 }
 R.render(scene,cam);
});
