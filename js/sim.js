import {BUILDINGS as B,DAY,CYCLE,SPEED} from './config.js';
import {at,path,tiles,key} from './world.js';
export const S={time:0,day:1,res:{wood:90,stone:40,food:50,gold:100},buildings:[],settlers:[],dirty:new Set()};
const rnd=(a,b)=>a+Math.random()*(b-a);
export const cap=()=>S.buildings.reduce((n,b)=>n+(b.done?B[b.type].store||0:0),0);
export const used=()=>Object.values(S.res).reduce((a,b)=>a+b,0);
export function canPlace(type,x,z){
 const n=B[type].size,h=at(x,z)?.h;
 if(B[type].unique&&S.buildings.some(b=>b.type===type))return false;
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){const t=at(x+i,z+j);
  if(!t||t.water||t.bridge||t.b||t.obj||t.claim||t.h!==h||S.settlers.some(s=>s.x===x+i&&s.z===z+j))return false}
 return true;
}
export function place(type,x,z,done=false){
 if(!canPlace(type,x,z))return null;
 const b={type,x,z,done,work:0,got:{},coming:{},workers:[],residents:[]};
 for(let i=0;i<B[type].size;i++)for(let j=0;j<B[type].size;j++)at(x+i,z+j).b=b;
 S.buildings.push(b);return b;
}
export function spawn(){
 const home=S.buildings.find(b=>b.done&&b.residents.length<(B[b.type].homes||0));if(!home)return;
 const s={id:S.settlers.length+1,home,x:250,z:253,px:250,pz:253,q:[],carry:null,state:'idle',
  speed:SPEED*rnd(.85,1.15),f1:rnd(.5,1.5),fp:rnd(.5,1.5),f2:rnd(.5,1.5),margin:rnd(30,80),check:rnd(0,2),color:Math.random()};
 home.residents.push(s);S.settlers.push(s);
}
// Laufziel an einem Gebäude: alle Felder mit Abstand <= near um dessen Mitte
const go=(s,b)=>{const c=B[b.type].size>>1,p=path(s.x,s.z,b.x+c,b.z+c,c+1);return p&&{p}};
const goTile=(s,x,z)=>{const p=path(s.x,s.z,x,z,1);return p&&{p}};
function cancel(s){s.undo?.();s.undo=null;s.q=[]}
function deliver(s){
 const store=S.buildings.filter(b=>b.done&&B[b.type].store).sort((a,b)=>Math.hypot(a.x-s.x,a.z-s.z)-Math.hypot(b.x-s.x,b.z-s.z));
 for(const b of store){const g=go(s,b);if(!g)continue;
  s.q=[g,{f(){const n=Math.max(0,Math.min(s.carry.n,cap()-used()));S.res[s.carry.r]+=n;s.carry.n-=n;
   if(!s.carry.n)s.carry=null;else s.q=[{t:8}]}}];return}
}
function build(s){
 for(const b of S.buildings.filter(b=>!b.done)){
  for(const [r,need] of Object.entries(B[b.type].cost)){
   const n=Math.min(5,need-(b.got[r]||0)-(b.coming[r]||0),S.res[r]);
   const from=n>0&&S.buildings.find(a=>a.done&&B[a.type].store),g=from&&go(s,from);if(!g)continue;
   b.coming[r]=(b.coming[r]||0)+n;
   s.undo=()=>{b.coming[r]-=n;if(s.carry?.site){S.res[r]+=n;s.carry=null}};
   s.q=[g,{f(){if(S.res[r]<n)return cancel(s);S.res[r]-=n;s.carry={r,n,site:true};
     const to=go(s,b);if(!to)return cancel(s);
     s.q=[to,{f(){b.got[r]=(b.got[r]||0)+n;b.coming[r]-=n;s.carry=null;s.undo=null}}]}}];return true}
  if(Object.entries(B[b.type].cost).every(([r,n])=>(b.got[r]||0)>=n)){
   const g=go(s,b);if(!g)continue;
   s.q=[g,{t:4,work:true,kind:'build',at:[b.x+(B[b.type].size-1)/2,b.z+(B[b.type].size-1)/2]},{f(){b.work+=4;if(b.work>=24)b.done=true}}];return true}
 }
}
function gather(s,b){
 const d=B[b.type],R=d.radius;let best,dist=1e9;
 if(used()>=cap())return;
 for(let x=b.x-R;x<=b.x+R;x++)for(let z=b.z-R;z<=b.z+R;z++){const t=at(x,z),v=Math.hypot(x-s.x,z-s.z);
  if(t&&t.obj===d.target&&t.grow>=1&&!t.claim&&!t.skip&&v<dist&&Math.hypot(x-b.x,z-b.z)<=R){best=[x,z,t];dist=v}}
 if(!best)return;
 const [x,z,t]=best,g=goTile(s,x,z);if(!g){t.skip=true;return}
 t.claim=s;s.undo=()=>t.claim=null;
 s.q=[g,{t:8,work:true,kind:d.target==='tree'?'chop':'mine',at:[x,z]},{f(){t.claim=null;s.undo=null;s.carry={r:d.gives,n:5};
  if(d.target==='tree'){t.grow=.1;S.dirty.add(key(x,z))}}}];
}
function think(s){
 const now=S.time,e1=240*s.f1,e2=e1+60*s.fp,e3=e2+300*s.f2;
 if(s.carry&&!s.carry.site)return deliver(s);
 if((now>e1&&now<e2)||now>e3){
  const hall=S.buildings[0],g=goTile(s,hall.x+(rnd(-2,5)|0),hall.z+(rnd(3,6)|0));
  s.state=now>e3?'Feierabend':'Pause';s.q=[...(g?[g]:[]),{t:rnd(6,15)}];return}
 s.state='Arbeit';
 if(s.job?gather(s,s.job):build(s))return;
 if(!s.q.length)s.q=[{t:3}];
}
export function tick(dt){
 S.time+=dt;
 if(S.time>=CYCLE){S.time-=CYCLE;S.day++;for(const s of S.settlers){s.inside=false;s.homing=false;s.q=[]}
  if(S.settlers.length<S.buildings.reduce((n,b)=>n+(b.done?B[b.type].homes||0:0),0))spawn()}
 for(const t of tiles.growing??=new Set())if((t.grow+=dt/1800)>=1){t.grow=1;tiles.growing.delete(t)}
 for(const b of S.buildings)if(b.done&&B[b.type].jobs){
  if(b.workers.length<B[b.type].jobs){const s=S.settlers.find(s=>!s.job);
   // ein Siedler ohne Beruf bleibt als Bauarbeiter frei
   if(s&&S.settlers.filter(s=>!s.job).length>1){cancel(s);s.job=b;b.workers.push(s)}}}
 for(const s of S.settlers){
  s.px=s.x;s.pz=s.z;if(s.inside)continue;
  // Heimkehr hat Vorrang: echte Weglänge gegen Restzeit prüfen
  if(!s.homing&&(s.check-=dt)<=0){s.check=2;const g=go(s,s.home);
   if(g&&DAY-S.time<=g.p.length/s.speed+s.margin){cancel(s);s.homing=true;s.state='Heimweg';s.q=[g,{f(){s.inside=true}}]}}
  if(!s.q.length){
   if(s.homing){const g=go(s,s.home);s.q=g?[g,{f(){s.inside=true}}]:[{t:2}]}else think(s)}
  const step=s.q[0];if(!step)continue;
  s.working=!!step.work;
  if(step.p){
   s.m=(s.m||0)+dt*s.speed;
   while(s.m>=1&&step.p.length){const [x,z]=step.p[0];if(at(x,z).b||at(x,z).obj==='rock'){cancel(s);break}s.x=x;s.z=z;step.p.shift();s.m--}
   if(s.q[0]===step&&!step.p.length){s.q.shift();s.m=0}
  }else if(step.f){s.q.shift();step.f()}
  else if((step.t-=dt)<=0)s.q.shift();
 }
}
