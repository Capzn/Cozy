import {SIZE} from './config.js';
export const key=(x,z)=>z*SIZE+x;
const hash=(x,z)=>{const s=Math.sin(x*127.1+z*311.7)*43758.5453;return s-Math.floor(s)};
function noise(x,z){const i=Math.floor(x),j=Math.floor(z),f=x-i,g=z-j,u=f*f*(3-2*f),v=g*g*(3-2*g),
 a=hash(i,j)+(hash(i+1,j)-hash(i,j))*u,b=hash(i,j+1)+(hash(i+1,j+1)-hash(i,j+1))*u;return a+(b-a)*v}
export const tiles=Array.from({length:SIZE*SIZE},(_,k)=>{
 const x=k%SIZE,z=k/SIZE|0,river=Math.abs(x-266-Math.sin(z/22)*9),bridge=z%40>=9&&z%40<=10;
 const start=Math.hypot(x-250,z-250)<13;
 let h=start?1:Math.max(1,Math.min(4,Math.floor(noise(x/24,z/24)*6)-1)),obj=null;
 const water=river<3&&!bridge;if(river<5)h=1;
 if(!water&&river>=4&&Math.hypot(x-250,z-250)>7){
  const r=hash(x+9,z+3);
  if(noise(x/11+40,z/11)>.6&&r<.35)obj='tree';else if(noise(x/8,z/8+70)>.72&&r<.3)obj='rock';else if(r>.985)obj='tree';}
 return {h,water,bridge:river<3&&bridge,obj,grow:1,b:null,claim:null};
});
export const at=(x,z)=>x>=0&&z>=0&&x<SIZE&&z<SIZE?tiles[key(x,z)]:null;
const free=t=>t&&!t.water&&!t.b&&t.obj!=='rock';
// A* mit Binärheap; Ziel gilt ab Abstand "near" als erreicht (für Bäume, Felsen, Gebäude)
export function path(sx,sz,tx,tz,near=0){
 const heap=[],seen=new Map([[key(sx,sz),[0,null]]]);
 const push=n=>{let i=heap.push(n)-1;while(i){const p=i-1>>1;if(heap[p][0]<=n[0])break;heap[i]=heap[p];i=p}heap[i]=n};
 const pop=()=>{const top=heap[0],n=heap.pop();if(heap.length){let i=0;for(;;){let c=i*2+1;if(c>=heap.length)break;if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;if(heap[c][0]>=n[0])break;heap[i]=heap[c];i=c}heap[i]=n}return top};
 push([0,sx,sz]);let count=0;
 while(heap.length&&count++<60000){
  const [,x,z]=pop(),g=seen.get(key(x,z))[0];
  if(Math.max(Math.abs(x-tx),Math.abs(z-tz))<=near){const out=[];let k=key(x,z);while(seen.get(k)[1]!==null){out.push([k%SIZE,k/SIZE|0]);k=seen.get(k)[1]}return out.reverse()}
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const a=x+dx,c=z+dz,t=at(a,c);if(!free(t)||Math.abs(t.h-at(x,z).h)>1)continue;
   const k=key(a,c),cost=g+1,old=seen.get(k);
   if(!old||cost<old[0]){seen.set(k,[cost,key(x,z)]);push([cost+Math.abs(a-tx)+Math.abs(c-tz),a,c])}}
 }
 return null;
}
