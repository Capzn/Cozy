// Diorama-Grafik: Low-Poly-Modelle und instanzierte Landschaft
import * as T from 'three';
import { SEASONS } from './config.js';
let season = 0;
export const setSeason = v => season = v;
const G = {
  box: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(0.5, 0.5, 1, 8),
  cone: new T.ConeGeometry(0.5, 1, 9), ball: new T.IcosahedronGeometry(0.5, 1),
  lip: new T.CylinderGeometry(0.5, 0.5, 1, 8).rotateZ(Math.PI / 2)
};
const prism = (curve, depth) => {
  const s = new T.Shape().moveTo(-0.5, 0);
  if (curve) { s.quadraticCurveTo(-0.17, 0.3, 0, 1); s.quadraticCurveTo(0.17, 0.3, 0.5, 0); }
  else { s.lineTo(0, 0.82); s.lineTo(0.5, 0); }
  return new T.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
};
G.roof = prism(true, 1); G.gable = prism(false, 1);
const mats = {};
const mat = c => mats[c] ||= new T.MeshStandardMaterial({ color: c, roughness: 0.82, flatShading: true });
export const windowMat = new T.MeshStandardMaterial({ color: '#ffd98a', emissive: '#ffb347', emissiveIntensity: 0.15 });
const ghostMat = new T.MeshStandardMaterial({ color: '#dddddd', transparent: true, opacity: 0.5 });
const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };

export function buildingModel(type, level, stage, ghost, seed = 0) {
  const g = new T.Group(), n = type === 'townhall' ? 3 : 2, c = n / 2;
  const add = (geo, col, x, y, z, sx, sy, sz, ry = 0, rz = 0) => {
    const m = new T.Mesh(G[geo], ghost ? ghostMat : col === 'win' ? windowMat : mat(col));
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(0, ry, rz);
    m.castShadow = m.receiveShadow = !ghost; g.add(m); return m;
  };
  const wood = '#8a5236', snow = season === 3;
  const house = (x, z, w, d, h, roof, walls = '#f6e5c6') => {
    add('box', '#b9ab9c', x, 0.1, z, w + 0.1, 0.2, d + 0.1);
    if (stage < 1) return;
    for (const i of [-1, 0, 1]) for (const k of [-1, 1]) add('box', wood, x + i * w / 2, 0.2 + h / 2, z + k * d / 2, 0.09, h, 0.09);
    add('box', wood, x, h + 0.2, z, w + 0.1, 0.09, d + 0.1);
    if (stage < 2) { for (const k of [-1, 1]) add('box', wood, x + k * w / 4, h + 0.45, z + d / 2, 0.07, 0.8, 0.07, 0, k * 0.8); return; }
    add('box', walls, x, 0.2 + h / 2, z, w - 0.04, h, d - 0.04);
    add('box', wood, x, 0.45, z + d / 2, 0.3, 0.55, 0.07);
    add('cyl', wood, x, 0.72, z + d / 2, 0.3, 0.07, 0.3).rotation.x = Math.PI / 2;
    for (const k of [-1, 1]) {
      add('box', wood, x + k * w * 0.3, 0.58, z + d / 2, 0.24, 0.28, 0.05);
      add('box', 'win', x + k * w * 0.3, 0.58, z + d / 2 + 0.02, 0.17, 0.21, 0.04);
      add('box', wood, x + w / 2, 0.58, z + k * d * 0.24, 0.05, 0.28, 0.24);
      add('box', 'win', x + w / 2 + 0.02, 0.58, z + k * d * 0.24, 0.04, 0.21, 0.17);
    }
    if (stage < 3) { for (const k of [-1, 1]) { add('box', '#b07a48', x + k * (w / 2 + 0.18), 0.55, z + d / 2 + 0.15, 0.06, 1.1, 0.06); } add('box', '#c89460', x, 0.95, z + d / 2 + 0.2, w + 0.5, 0.05, 0.22); return; }
    const top = h + 0.22, rh = w * 0.85;
    add('roof', snow ? '#f4f8fb' : roof, x, top, z, w * 1.3, rh, d * 1.15);
    add('gable', walls, x, top, z, w * 0.68, rh * 0.68, d * 1.17);
    add('box', wood, x, top + rh * 0.28, z + d * 0.59, 0.07, rh * 0.55, 0.04);
    add('cyl', 'win', x, top + rh * 0.22, z + d * 0.6, 0.2, 0.04, 0.2).rotation.x = Math.PI / 2;
    add('box', wood, x, top + rh, z, 0.1, 0.1, d * 1.22);
    add('box', '#d9d0c4', x - w * 0.28, top + rh * 0.6, z - d * 0.2, 0.18, 0.55, 0.18);
  };
  const roofs = ['#e8779f', '#5b86b8', '#d9694f'], h = 0.65 + level * 0.12;
  if (type === 'townhall') {
    house(c, c - 0.2, 1.3, 1.8, h + 0.35, '#4f7fb5');
    house(0.55, c + 0.45, 0.8, 1.1, h, '#4f7fb5');
    if (level > 1) house(2.45, c + 0.45, 0.8, 1.1, h, '#4f7fb5');
    if (level > 2 && stage === 3) { add('cyl', '#f6e5c6', c, 2.2, 0.5, 0.65, 1.6, 0.65); add('cone', '#4f7fb5', c, 3.45, 0.5, 0.95, 1, 0.95); }
  } else if (type === 'house') house(c, c, 1 + level * 0.1, 1.25, h, roofs[Math.abs(seed) % 3]);
  else if (type === 'storage') {
    house(c - 0.15, c - 0.1, 1.15 + level * 0.08, 1.3, h, '#a8623f', '#e3c394');
    for (let i = 0; i < level + 1; i++) add(i % 2 ? 'cyl' : 'box', '#b98250', 1.82, 0.18, 0.3 + i * 0.42, 0.3, 0.36, 0.3);
  } else if (type === 'lumber') {
    house(0.75, 0.8, 0.9 + level * 0.06, 1, h - 0.1, '#96603c', '#c9955f');
    for (let i = 0; i < 2 + level * 2; i++) add('lip', '#a96f45', 1.45, 0.13 + Math.floor(i / 3) * 0.2, 1.3 + (i % 3) * 0.22, 0.8, 0.22, 0.22);
  } else {
    [[0.6, 0.6, 1.2], [1.3, 0.55, 0.9], [0.55, 1.35, 0.8], [1.05, 0.9, 1]].forEach(([x, z, s], i) =>
      add('ball', snow ? '#e4e9ee' : i % 2 ? '#a9a7a4' : '#918f8d', x, s * 0.3, z, s, s * (0.8 + level * 0.15), s, i));
    if (stage > 1) { add('box', wood, 1.65, 0.8, 1.35, 0.12, 1.6, 0.12); add('box', wood, 1.3, 1.55, 1.35, 1, 0.09, 0.09); add('box', '#c9c5be', 0.9, 1.15, 1.35, 0.22, 0.22, 0.22); add('box', '#555555', 0.9, 1.38, 1.35, 0.02, 0.35, 0.02); }
    for (let i = 0; i < level * 2; i++) add('box', '#bdbab5', 0.3 + i * 0.27, 0.11, 1.82, 0.22, 0.22, 0.22, i * 0.4);
  }
  if (stage < 3) for (let i = 0; i < 4; i++) add('lip', '#b98250', n - 0.4, 0.08 + i * 0.07, n - 0.15 - (i % 2) * 0.14, 0.7, 0.09, 0.09);
  else if (!snow) for (let i = 0; i < 14 - level * 2; i++) {
    const x = 0.08 + hash(i, seed) * (n - 0.16), z = n - 0.04 - (i % 2) * 0.09;
    add('ball', '#5f9e4c', x, 0.07, z, 0.2, 0.16, 0.2); add('ball', ['#ffffff', '#f4a6c6', '#ffd75e'][i % 3], x, 0.18, z, 0.09, 0.09, 0.09);
  }
  return g;
}

export function settlerParts() {
  const grp = new T.Group(), own = c => new T.MeshStandardMaterial({ color: c, roughness: 0.8 });
  const add = (geo, m, x, y, z, sx, sy, sz, name) => { const o = new T.Mesh(G[geo], m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; if (name) o.name = name; grp.add(o); return o; };
  const body = add('cyl', own('#5f94cc'), 0, 0.33, 0, 0.27, 0.3, 0.22);
  add('ball', mat('#f3c9a5'), 0, 0.61, 0, 0.3, 0.3, 0.3);
  add('ball', mat('#7a4a30'), 0, 0.71, -0.02, 0.33, 0.18, 0.33);
  for (const k of [-1, 1]) { add('box', mat('#5a4032'), k * 0.07, 0.1, 0, 0.09, 0.2, 0.1, 'leg' + k); add('box', mat('#f3c9a5'), k * 0.17, 0.34, 0, 0.07, 0.24, 0.07, 'arm' + k); }
  const pack = add('box', mat('#b5793f'), 0, 0.42, 0.24, 0.26, 0.22, 0.22); pack.visible = false;
  grp.scale.setScalar(1.15);
  return { grp, body, pack };
}

export function animateSettlers(list, t) {
  for (const s of list) {
    const u = s.mesh.userData, moving = Math.hypot(s.x - u.x, s.z - u.z) > 0.001;
    u.x = s.x; u.z = s.z;
    for (const k of [-1, 1]) {
      s.mesh.getObjectByName('leg' + k).rotation.x = moving ? Math.sin(t * 9 + s.id) * 0.7 * k : 0;
      s.mesh.getObjectByName('arm' + k).rotation.x = s.carrying ? -1.3 : moving ? -Math.sin(t * 9 + s.id) * 0.6 * k : s.state === 'working' ? -1 + Math.sin(t * 8) * 0.8 : 0;
    }
  }
}

export function createWorld(scene, { heightMap, roadMap, trees, buildings, state, size }) {
  const pool = (geo, max, shadow = true) => {
    const m = new T.InstancedMesh(G[geo], new T.MeshStandardMaterial({ roughness: 0.85, flatShading: geo !== 'lip' }), max);
    m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m;
  };
  const P = { ground: pool('box', 34000), lip: pool('lip', 9000), ball: pool('ball', 14000), cone: pool('cone', 4000), trunk: pool('cyl', 2000), path: pool('cyl', 12000, false), water: pool('box', 3000, false) };
  const o = new T.Object3D(), col = new T.Color();
  const put = (p, c, x, y, z, sx, sy, sz, ry = 0) => {
    if (p.count >= p.instanceMatrix.count) return;
    o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(0, ry, 0); o.updateMatrix();
    p.setMatrixAt(p.count, o.matrix); p.setColorAt(p.count++, col.set(c));
  };
  const at = (x, y) => heightMap[Math.max(0, Math.min(size - 1, y)) * size + Math.max(0, Math.min(size - 1, x))];
  let key = '', time = 0;
  return function update(now) {
    const span = Math.ceil(42 / state.zoom * 0.85) + 4, k = [state.camX | 0, state.camZ | 0, state.zoom, season].join();
    if (k === key && now - time < 300) return;
    key = k; time = now;
    for (const p of Object.values(P)) p.count = 0;
    const S = SEASONS[season];
    for (let y = Math.max(0, (state.camZ | 0) - span); y < Math.min(size, state.camZ + span); y++)
      for (let x = Math.max(0, (state.camX | 0) - span); x < Math.min(size, state.camX + span); x++) {
        const i = y * size + x, e = heightMap[i], top = e * 0.85 + 0.5, r = hash(x, y), cx = x + 0.5, cz = y + 0.5;
        const river = e < -0.5 && Math.abs(x - 250 - Math.sin(y * 0.03) * 14 - 28) < 3.6;
        const grass = river ? '#c9a878' : e < -0.5 ? '#a86a4c' : r < 0.12 ? S.hill : S.grass;
        put(P.ground, grass, cx, top - 0.11, cz, 1, 0.22, 1);
        put(P.ground, '#b8714f', cx, (top - 0.22 - 2) / 2, cz, 0.99, top + 1.78, 0.99);
        put(P.ground, '#8d5440', cx, -2.7, cz, 1, 1.4, 1);
        if (river) { put(P.water, r < 0.07 ? '#c5ecf4' : r < 0.5 ? '#58b4d6' : '#64bedd', cx, -0.55, cz, 1, 0.12, 1); continue; }
        [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(([dx, dy], d) => {
          if (at(x + dx, y + dy) >= e) return;
          put(P.lip, grass, cx + dx * 0.45, top - 0.13, cz + dy * 0.45, 1.04, 0.28, 0.28, d * Math.PI / 2);
          if (d < 2 && r < 0.45) put(P.ball, '#d99c78', cx + dx * 0.5 + dy * (r - 0.2), top - 0.45, cz + dy * 0.5 + dx * (r - 0.2), 0.18, 0.13, 0.18);
        });
        const road = roadMap[i];
        if (road === 1) put(P.path, '#c29a6c', cx, top, cz, 1.15, 0.03, 1.15, r * 6);
        else if (road === 2) for (let j = 0; j < 7; j++) put(P.path, j % 2 ? '#b4b0a8' : '#8f8b85', x + 0.15 + hash(x + j, y) * 0.7, top + 0.02, y + 0.15 + hash(x, y + j) * 0.7, 0.2, 0.07, 0.17, j);
        else if (road === 3) for (const a of [0.27, 0.73]) for (const b of [0.27, 0.73]) put(P.path, '#dfb6a0', x + a, top + 0.02, y + b, 0.44, 0.08, 0.4, r);
        const t = trees.get(i);
        if (t && !t.regrowthPending && t.stage > 0) {
          const s = 0.55 + t.stage * 0.13, pine = t.variant === 'pine';
          const leaf = S.leaf && !(pine && season === 2) ? S.leaf[(x + y) % 3] : { sakura: '#f29ac4', lavender: '#bd97e3', round: '#6cb853', pine: '#4f9a55' }[t.variant];
          put(P.trunk, '#8a5a40', cx, top + 0.35 * s, cz, 0.16 * s, 0.7 * s, 0.16 * s);
          if (pine) for (let j = 0; j < 3; j++) put(P.cone, leaf, cx, top + (0.6 + j * 0.3) * s, cz, (0.95 - j * 0.22) * s, 0.6 * s, (0.95 - j * 0.22) * s, j);
          else if (season === 3) for (const d of [-1, 1]) put(P.trunk, '#8a5a40', cx + d * 0.14 * s, top + 0.75 * s, cz, 0.06, 0.5 * s, 0.06);
          else for (const [dx, dy, dz, w] of [[0, 0.98, 0, 0.8], [0.27, 0.78, 0.1, 0.55], [-0.25, 0.8, -0.05, 0.6], [0.02, 0.76, 0.27, 0.5]]) put(P.ball, leaf, cx + dx * s, top + dy * s, cz + dz * s, w * s, w * s, w * s, r * 6);
        } else if (!road && e >= 0 && season !== 3 && !state.occupied.has(i)) {
          if (r > 0.95) for (let j = 0; j < 3; j++) put(P.ball, ['#ffffff', '#f7a8cb', '#ffd75e'][(x + j) % 3], x + 0.2 + j * 0.27, top + 0.09, y + 0.2 + hash(j, i) * 0.6, 0.14, 0.11, 0.14);
          else if (r > 0.91) for (let j = 0; j < 4; j++) put(P.cone, '#6fae4e', cx + (j - 1.5) * 0.08, top + 0.13, cz + (j % 2) * 0.1, 0.09, 0.28, 0.09);
          else if (r > 0.9) put(P.ball, '#cdbfae', cx, top + 0.1, cz, 0.55, 0.34, 0.42, r * 99);
        }
      }
    for (const p of Object.values(P)) { p.instanceMatrix.needsUpdate = true; if (p.instanceColor) p.instanceColor.needsUpdate = true; }
  };
}

const tags = new Map();
export function updateLabels(buildings, camera) {
  for (const b of buildings) {
    let el = tags.get(b);
    if (b.constructed) { el?.remove(); tags.delete(b); continue; }
    if (!el) { el = document.createElement('div'); el.className = 'p tag'; document.body.append(el); tags.set(b, el); }
    const v = new T.Vector3(b.tx + b.size / 2, b.mesh.position.y + 2, b.ty + b.size / 2).project(camera);
    el.style.left = (v.x + 1) / 2 * innerWidth + 'px'; el.style.top = (1 - v.y) / 2 * innerHeight + 'px';
    const pct = Math.round(b.buildProgress * 100), html = `${b.type === 'house' ? 'Wohnhaus' : 'Baustelle'}: ${pct}%<i style="width:${pct}%"></i>`;
    if (el.innerHTML !== html) el.innerHTML = html;
  }
  for (const [b, el] of tags) if (!buildings.includes(b)) { el.remove(); tags.delete(b); }
}
