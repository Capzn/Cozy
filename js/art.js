import * as THREE from 'three';
import {RoundedBoxGeometry as Box} from 'addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries as merge} from 'addons/utils/BufferGeometryUtils.js';
import {BUILDINGS as B} from './config.js';
const mat=(c,r=.75)=>new THREE.MeshStandardMaterial({color:c,roughness:r});
export const M={grass:mat(0xaed88a),leaf:mat(0x6db858),pink:mat(0xf29ac6,.6),purple:mat(0xc58be0,.6),pine:mat(0x4f9e5c),dirt:mat(0xb8705c),pebble:mat(0xf1dccd),trunk:mat(0x8c3f34),rock:mat(0xc9aea3),grey:mat(0xaaa9a8),water:mat(0x74c4e8,.25),wall:mat(0xf6e7dc),beam:mat(0xa84f46),base:mat(0xd9b3aa),stone:mat(0xd59a8b),wood:mat(0xc08455),skin:mat(0xf2c29c),dark:mat(0x4a3a40),glass:mat(0xbfe4f5,.2),flower:mat(0xffc1dd),metal:mat(0xb8c0cc,.3),pants:mat(0x55618a)};
export const mesh=(g,m,x,y,z,p,sx=1,sy=sx,sz=sx)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=o.receiveShadow=true;p.add(o);return o};
const ball=(r,x,y,z)=>new THREE.SphereGeometry(r,10,8).translate(x,y,z);
const cyl=(a,b,h,x,y,z,rz=0)=>new THREE.CylinderGeometry(a,b,h,7).rotateZ(rz).translate(x,y,z);
function tier(r,h,y){const g=new THREE.ConeGeometry(r,h,24,1,true),p=g.attributes.position;
 for(let i=0;i<p.count;i++)if(p.getY(i)<0){const a=Math.atan2(p.getZ(i),p.getX(i)),w=Math.abs(Math.sin(a*4));p.setY(i,p.getY(i)-w*.11);p.setX(i,p.getX(i)*(.88+w*.15));p.setZ(i,p.getZ(i)*(.88+w*.15))}
 g.computeVertexNormals();return g.translate(0,y,0)}
export const G={block:new THREE.BoxGeometry(1,1,1),soft:new Box(1,1,1,2,.12),ball:ball(.5,0,0,0),
 cloud:merge([ball(.4,0,1.25,0),ball(.3,.33,1.05,.08),ball(.3,-.32,1.08,0),ball(.28,.02,1.05,.32),ball(.27,0,1.1,-.3)]),
 stem:merge([cyl(.07,.11,1,0,.5,0),cyl(.035,.045,.5,.15,.75,0,-.8),cyl(.035,.045,.45,-.14,.66,0,.8)]),
 pine:merge([tier(.52,.55,.55),tier(.42,.5,.9),tier(.3,.48,1.23)]),
 tuft:merge([-2,-1,0,1,2].map(i=>new THREE.ConeGeometry(.035,.32,4).rotateZ(i*.25).translate(i*.07,.15,(i%2)*.08))),
 bloom:merge([ball(.06,0,.2,0),ball(.05,.18,.16,.1),ball(.055,-.12,.18,.16)]),
 rock:new THREE.DodecahedronGeometry(.32,1),log:cyl(.08,.08,.5,0,0,0,Math.PI/2)};
export const treeKind=(x,z)=>[['pine',M.pink],['cloud',M.pink],['cloud',M.purple],['cloud',M.leaf],['pine',M.pine]][(x*7+z*3)%5];
export function tree(x,z){const g=new THREE.Group(),[k,m]=treeKind(x,z);mesh(k==='pine'?G.block:G.stem,M.trunk,0,k==='pine'?.2:0,0,g,...(k==='pine'?[.14,.4,.14]:[1]));mesh(G[k],m,0,0,0,g);return g}
const extrude=(s,d)=>new THREE.ExtrudeGeometry(s,{depth:d,bevelThickness:.012,bevelSize:.012,bevelSegments:2,curveSegments:8});
const planks=[-1,1].map(d=>{const s=new THREE.Shape();s.moveTo(0,1.12);s.quadraticCurveTo(d*.2,.66,d*.56,.52);s.lineTo(d*.56,.6);s.quadraticCurveTo(d*.24,.76,0,1.21);return extrude(s,.19)});
const tri=new THREE.Shape();tri.moveTo(-.37,.56);tri.lineTo(.37,.56);tri.lineTo(0,1.08);const gable=extrude(tri,.68);
const arch=new THREE.Shape();arch.moveTo(-.11,0);arch.lineTo(-.11,.22);arch.absarc(0,.22,.11,Math.PI,0,true);arch.lineTo(.11,0);const door=extrude(arch,.03);
const ring=new THREE.TorusGeometry(.085,.025,8,20),disc=new THREE.CircleGeometry(.08,20);
function house(g,roof,stage){
 mesh(G.soft,M.base,0,.08,0,g,.84,.1,.82);
 for(const x of [-.36,.36])for(const z of [-.34,.34])mesh(G.soft,stage<4?M.wood:M.beam,x,.37,z,g,.07,.54,.07);
 if(stage<4){for(const z of [-.34,.34]){mesh(G.block,M.wood,0,.63,z,g,.8,.05,.05);for(const d of [-1,1])mesh(G.block,M.wood,d*.18,.86,z,g,.05,.6,.05).rotation.z=d*.66}mesh(G.block,M.wood,0,1.09,0,g,.05,.05,.75);return}
 mesh(G.soft,M.wall,0,.37,0,g,.72,.5,.68);mesh(gable,M.wall,0,0,-.34,g);
 mesh(G.soft,M.beam,0,.6,0,g,.78,.06,.74);
 mesh(door,M.beam,0,.13,.335,g);mesh(ring,M.beam,0,.77,.355,g);mesh(disc,M.glass,0,.77,.353,g);
 for(const [x,y] of [[-.25,.45],[-.21,.39],[.24,.28],[.27,.22]])mesh(G.soft,M.base,x,y,.34,g,.11,.045,.03);
 for(const z of [-.14,.14]){mesh(G.soft,M.beam,.365,.37,z,g,.03,.18,.16);mesh(G.block,M.glass,.382,.37,z,g,.01,.12,.1)}
 for(let i=0;i<2;i++)mesh(G.soft,M.base,0,.1-i*.05,.42+i*.07,g,.3,.06,.08);
 if(stage<5)return;
 for(let i=0;i<4;i++)for(const p of planks)mesh(p,roof,0,0,-.425+i*.215,g);
 mesh(G.soft,M.beam,0,1.21,0,g,.12,.11,.98);
 mesh(G.soft,M.base,.2,1.14,-.15,g,.1,.3,.1);mesh(new THREE.ConeGeometry(.09,.16,10),M.base,.2,1.37,-.15,g);
}
export function model(b,stage,y){
 const n=B[b.type].size,g=new THREE.Group(),roof=g.userData.roof=mat(B[b.type].roof,.6);
 g.position.set(b.x+(n-1)/2,y,b.z+(n-1)/2);g.scale.setScalar(n);
 if(stage<2){mesh(G.block,M.dirt,0,.02,0,g,.94,.04,.94);for(const x of [-.45,.45])for(const z of [-.45,.45])mesh(G.block,M.wood,x,.12,z,g,.04,.24,.04)}
 if(stage===1)for(let i=0;i<4;i++){mesh(G.log,M.wood,-.2,.08+(i%2)*.08,-.15+i*.1,g,.8);mesh(G.soft,M.grey,.25,.08,-.2+i*.11,g,.12)}
 if(stage===2)mesh(G.soft,M.base,0,.06,0,g,.86,.12,.84);
 if(stage<3)return g;
 if(stage<5)for(const x of [-.47,.47]){for(const z of [-.4,.4])mesh(G.block,M.wood,x,.45,z,g,.03,.9,.03);mesh(G.block,M.wood,x,.45,0,g,.09,.025,.86)}
 if(b.type==='quarry'&&stage===5){for(let i=0;i<9;i++)mesh(G.rock,M.grey,(i%3-1)*.24-.1,.1+(i>5)*.2,((i/3|0)-1)*.2-.12,g,.7+(i%3)*.15);
  mesh(G.block,M.wood,.3,.45,.15,g,.06,.9,.06);mesh(G.block,M.wood,.1,.86,.15,g,.55,.05,.05);mesh(G.block,M.dark,-.14,.65,.15,g,.012,.4,.012);mesh(G.soft,M.grey,-.14,.44,.15,g,.13);return g}
 house(g,roof,stage);
 if(stage<5)return g;
 if(b.type==='townhall')for(const d of [-1,1]){const w=new THREE.Group();w.position.set(d*.3,0,.08);w.rotation.y=d*Math.PI/2;w.scale.setScalar(.6);g.add(w);house(w,roof,5)}
 if(b.type==='lumber')for(let i=0;i<5;i++)mesh(G.log,M.wood,.3,.08+(i>2)*.13,.42-(i%3)*.01+0*i,g,.8).position.z=.1+(i%3)*.15+(i>2)*.07;
 if(b.type==='storage')for(let i=0;i<4;i++)mesh(G.soft,M.wood,.45,.11+(i>2)*.17,-.2+(i%3)*.19,g,.17);
 for(const [x,z] of [[-.45,.45],[-.34,.49],[.45,.45]]){mesh(G.tuft,M.leaf,x,0,z,g,.5);mesh(G.bloom,M.flower,x,0,z,g,.55)}
 for(let i=0;i<3;i++)mesh(G.soft,M.stone,(i%2)*.04,.015,.6+i*.14,g,.18,.03,.1);
 return g;
}
export function person(s){
 const g=new THREE.Group(),shirt=mat(new THREE.Color().setHSL(s.color,.45,.55)),u=g.userData;
 mesh(G.soft,shirt,0,.34,0,g,.24,.26,.17);mesh(G.ball,M.skin,0,.6,0,g,.23);mesh(G.ball,s.id%3?M.trunk:M.pink,0,.66,-.015,g,.25,.17,.25);
 const limb=(x,y,m,len)=>{const p=new THREE.Group();p.position.set(x,y,0);g.add(p);mesh(G.soft,m,0,-len/2,0,p,.08,len,.09);return p};
 u.legs=[-.07,.07].map(x=>limb(x,.22,M.pants,.22));u.arms=[-.16,.16].map(x=>limb(x,.45,shirt,.22));
 const tool=(head,w,h,d)=>{const t=new THREE.Group();t.position.set(0,-.21,0);u.arms[1].add(t);mesh(G.block,M.wood,0,0,.15,t,.035,.035,.34);mesh(G.soft,head,0,-.02,.31,t,w,h,d);return t};
 u.tools={chop:tool(M.metal,.04,.16,.11),mine:tool(M.dark,.04,.28,.05),build:tool(M.grey,.1,.1,.09)};
 u.loads={wood:new THREE.Group(),stone:new THREE.Group()};
 for(let i=0;i<3;i++){mesh(G.log,M.wood,0,i===2?.11:0,i===2?0:i*.15-.07,u.loads.wood,.85);mesh(G.rock,M.grey,i*.13-.13,0,0,u.loads.stone,.32)}
 for(const l of Object.values(u.loads)){l.position.set(0,.4,.24);g.add(l)}
 g.scale.setScalar(1.15);return g;
}
