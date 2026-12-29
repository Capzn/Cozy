import * as THREE from 'three';
import { ROADS, SEASONS, SEASON_DAYS } from './config.js';
import { writeSave, readSave } from './save.js';

const MAP_SIZE = 500;
const DAY_DURATION = 540;   // 9 Minuten Tag
const NIGHT_DURATION = 60;  // 1 Minute Nacht
const CYCLE_DURATION = DAY_DURATION + NIGHT_DURATION;
const CENTER = Math.floor(MAP_SIZE / 2);

// --- Three.js Szene & weiche Diorama-Beleuchtung ---
const scene = new THREE.Scene();
scene.background = new THREE.Color('#b6cde0');

const aspect = window.innerWidth / window.innerHeight;
const frustumSize = 42;
const camera = new THREE.OrthographicCamera(
  (-frustumSize * aspect) / 2,
  (frustumSize * aspect) / 2,
  frustumSize / 2,
  -frustumSize / 2,
  0.1,
  400
);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const hemiLight = new THREE.HemisphereLight('#fffaf0', '#9e6b54', 0.95);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight('#fff2d6', 1.35);
sunLight.position.set(35, 55, 30);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 5;
sunLight.shadow.camera.far = 160;
const dShadow = 32;
sunLight.shadow.camera.left = -dShadow;
sunLight.shadow.camera.right = dShadow;
sunLight.shadow.camera.top = dShadow;
sunLight.shadow.camera.bottom = -dShadow;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);
scene.add(sunLight.target);

// --- Kartendaten (500x500) ---
const heightMap = new Float32Array(MAP_SIZE * MAP_SIZE);
const roadMap = new Uint8Array(MAP_SIZE * MAP_SIZE);
const taskMap = new Int8Array(MAP_SIZE * MAP_SIZE);
const trees = new Map(); // nur Bäume; Steine werden über Steinbrüche abgebaut

for (let y = 0; y < MAP_SIZE; y++) {
  for (let x = 0; x < MAP_SIZE; x++) {
    const dx = x - CENTER;
    const dy = y - CENTER;
    const dist = Math.hypot(dx, dy);

    // Sanfte Hügel und ein geschwungener Flusslauf wie im Diorama-Stil
    const riverOffset = Math.sin(y * 0.03) * 14 + 28;
    const distRiver = Math.abs(dx - riverOffset);
    let h = Math.sin(x * 0.035) * Math.cos(y * 0.035) * 1.6 + Math.sin((x + y) * 0.02) * 1.1;
    if (distRiver < 3.2) h = -1.2;
    else if (dist < 16) h *= Math.max(0, (dist - 10) / 6);

    const elev = Math.round(h * 2) / 2;
    heightMap[y * MAP_SIZE + x] = elev;

    if (dist > 6 && distRiver > 4.5 && elev >= 0) {
      const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const rnd = n - Math.floor(n);
      if (rnd < 0.065) {
        const variant = rnd < 0.02 ? 'sakura' : rnd < 0.04 ? 'lavender' : rnd < 0.054 ? 'round' : 'pine';
        trees.set(y * MAP_SIZE + x, {
          tx: x,
          ty: y,
          stage: 1 + ((x * 7 + y * 13) % 10), // 1..10
          variant,
          growthDays: 0,
          regrowthPending: false
        });
      }
    }
  }
}

// --- Spielzustand ---
const state = {
  earth: 0,
  wood: 40,
  stone: 20,
  tool: 'select',
  brushCount: 3,
  camX: CENTER,
  camZ: CENTER,
  zoom: 1,
  speed: 1, // 0 = Pause, 1 = 1x, 2 = 2x, 3 = 3x
  day: 1,
  timeInCycle: 0,
  selectedBuildingId: null,
  nextId: 1,
  lumberRadiusBonus: 0,
  quarryRadiusBonus: 0,
  stats: { dugTiles: 0, raisedTiles: 0, movedEarth: 0, builtCount: 0 }
};

function getLumberRadius() { return Math.min(100, 30 + state.lumberRadiusBonus); }
function getQuarryRadius() { return Math.min(100, 30 + state.quarryRadiusBonus); }

const BUILDING_DEFS = {
  townhall: {
    name: 'Rathaus', size: 3, cost: {}, storage: 200, popCap: 6, maxLevel: 3,
    upgradeCosts: { 2: { wood: 45, stone: 30, earth: 10 }, 3: { wood: 90, stone: 70, earth: 25 } },
    researchReq: { 2: 'th_2', 3: 'th_3' }
  },
  house: {
    name: 'Wohnhaus', size: 2, cost: { wood: 15 }, popCap: 4, maxLevel: 3,
    upgradeCosts: { 2: { wood: 25, stone: 10 }, 3: { wood: 50, stone: 30 } },
    researchReq: { 2: 'house_2', 3: 'house_3' }
  },
  storage: {
    name: 'Lager', size: 2, cost: { wood: 20, stone: 10 }, storage: 180, maxLevel: 3,
    upgradeCosts: { 2: { wood: 30, stone: 25 }, 3: { wood: 60, stone: 50 } },
    researchReq: { 2: 'storage_2', 3: 'storage_3' }
  },
  lumber: {
    name: 'Holzfäller', size: 2, cost: { wood: 15 }, resource: 'wood', workTime: 3.0, maxLevel: 3,
    upgradeCosts: { 2: { wood: 25, stone: 15 }, 3: { wood: 55, stone: 35 } },
    researchReq: { 2: 'lumber_2', 3: 'lumber_3' }
  },
  quarry: {
    name: 'Steinbruch', size: 2, cost: { wood: 20, stone: 10 }, resource: 'stone', workTime: 3.5, maxLevel: 3,
    upgradeCosts: { 2: { wood: 30, stone: 20 }, 3: { wood: 65, stone: 45 } },
    researchReq: { 2: 'quarry_2', 3: 'quarry_3' }
  }
};

const RESEARCH_TREE = [
  { id: 'th_2', name: 'Rathaus-Ausbau II', desc: 'Schaltet Upgrade auf Rathaus Stufe 2 frei.', cost: { wood: 30, stone: 15 }, done: false },
  { id: 'th_3', name: 'Rathaus-Ausbau III', desc: 'Schaltet Upgrade auf Rathaus Stufe 3 frei.', cost: { wood: 70, stone: 45 }, req: 'th_2', done: false },
  { id: 'house_2', name: 'Fachwerk-Häuser', desc: 'Schaltet Wohnhaus Stufe 2 frei.', cost: { wood: 20, stone: 10 }, done: false },
  { id: 'house_3', name: 'Steinhäuser', desc: 'Schaltet Wohnhaus Stufe 3 frei.', cost: { wood: 45, stone: 25 }, req: 'house_2', done: false },
  { id: 'storage_2', name: 'Erweiterte Lager', desc: 'Schaltet Lager Stufe 2 frei.', cost: { wood: 25, stone: 15 }, done: false },
  { id: 'storage_3', name: 'Große Speicher', desc: 'Schaltet Lager Stufe 3 frei.', cost: { wood: 55, stone: 35 }, req: 'storage_2', done: false },
  { id: 'lumber_2', name: 'Bessere Äxte', desc: 'Schaltet Holzfäller Stufe 2 frei.', cost: { wood: 20, stone: 10 }, done: false },
  { id: 'lumber_3', name: 'Sägemühlen-Technik', desc: 'Schaltet Holzfäller Stufe 3 frei.', cost: { wood: 45, stone: 30 }, req: 'lumber_2', done: false },
  { id: 'quarry_2', name: 'Eisen-Spitzhacken', desc: 'Schaltet Steinbruch Stufe 2 frei.', cost: { wood: 25, stone: 15 }, done: false },
  { id: 'quarry_3', name: 'Tiefabbau', desc: 'Schaltet Steinbruch Stufe 3 frei.', cost: { wood: 50, stone: 40 }, req: 'quarry_2', done: false }
];

for (let i = 1; i <= 7; i++) {
  const rad = 30 + i * 10;
  RESEARCH_TREE.push({
    id: `lumber_rad_${rad}`, name: `Holzfäller-Radius ${rad}`,
    desc: `Erhöht den Fällradius auf ${rad} Tiles.`,
    cost: { wood: 15 + i * 10, stone: 5 + i * 5 },
    req: i === 1 ? null : `lumber_rad_${rad - 10}`,
    onComplete: () => { state.lumberRadiusBonus = i * 10; },
    done: false
  });
  RESEARCH_TREE.push({
    id: `quarry_rad_${rad}`, name: `Steinbruch-Radius ${rad}`,
    desc: `Erhöht den Abbauradius auf ${rad} Tiles.`,
    cost: { wood: 15 + i * 10, stone: 10 + i * 5 },
    req: i === 1 ? null : `quarry_rad_${rad - 10}`,
    onComplete: () => { state.quarryRadiusBonus = i * 10; },
    done: false
  });
}

const ACHIEVEMENTS = [
  { id: 'first_dig', name: 'Erster Spatenstich', desc: 'Hebe dein erstes Tile aus.', check: () => state.stats.dugTiles >= 1, done: false },
  { id: 'dig_50', name: 'Graben-Meister', desc: 'Hebe 50 Tiles aus.', check: () => state.stats.dugTiles >= 50, done: false },
  { id: 'first_hill', name: 'Hügelbauer', desc: 'Schütte dein erstes Hügel-Tile auf.', check: () => state.stats.raisedTiles >= 1, done: false },
  { id: 'earth_20', name: 'Erdbeweger', desc: 'Bewege 20 Einheiten Erde.', check: () => state.stats.movedEarth >= 20, done: false },
  { id: 'first_quarry', name: 'Steinzeit-Start', desc: 'Stelle einen Steinbruch fertig.', check: () => buildings.some(b => b.type === 'quarry' && b.constructed), done: false },
  { id: 'th_lvl2', name: 'Wachsendes Dorf', desc: 'Verbessere das Rathaus auf Stufe 2.', check: () => buildings.some(b => b.type === 'townhall' && b.level >= 2), done: false }
];

const buildings = [];
const settlers = [];

// --- 3D-Gruppen & wiederverwendbare Geometrien ---
const worldGroup = new THREE.Group();
scene.add(worldGroup);
const terrainGroup = new THREE.Group();
const propsGroup = new THREE.Group();
const buildingsGroup = new THREE.Group();
const settlersGroup = new THREE.Group();
const previewGroup = new THREE.Group();
worldGroup.add(terrainGroup, propsGroup, buildingsGroup, settlersGroup, previewGroup);

const tileGeo = new THREE.BoxGeometry(1, 1, 1);
const matGrass = new THREE.MeshStandardMaterial({ color: '#9fc97e', roughness: 0.85, metalness: 0.04 });
const matHillGrass = new THREE.MeshStandardMaterial({ color: '#b0d68c', roughness: 0.85, metalness: 0.04 });
const matDirt = new THREE.MeshStandardMaterial({ color: '#a16450', roughness: 0.9, metalness: 0.05 });
const matWater = new THREE.MeshStandardMaterial({ color: '#6fb8c9', roughness: 0.45, metalness: 0.1 });
const matRoad = new THREE.MeshStandardMaterial({ color: '#d8b099', roughness: 0.85 });

// --- Gebäude erstellen (3 Bau-Zustände: 0=Fundament, 1=Gerüst, 2=Ausbau, 3=Fertig) ---
function createBuilding(type, tx, ty, instant = false) {
  const def = BUILDING_DEFS[type];
  const reqWood = def.cost.wood || 0;
  const reqStone = def.cost.stone || 0;
  const totalRes = Math.max(1, reqWood + reqStone);
  const b = {
    id: state.nextId++,
    type, tx, ty, size: def.size,
    level: 1, buffer: 0,
    assignedSettlerId: null,
    constructed: instant,
    buildStage: instant ? 3 : 0,
    reqWood, reqStone,
    deliveredWood: instant ? reqWood : 0,
    deliveredStone: instant ? reqStone : 0,
    buildTimeRequired: instant ? 0 : totalRes,
    buildProgress: instant ? 1 : 0,
    popSpawned: false,
    mesh: new THREE.Group()
  };
  buildings.push(b);
  buildingsGroup.add(b.mesh);

  for (let dy = 0; dy < def.size; dy++) {
    for (let dx = 0; dx < def.size; dx++) {
      trees.delete((ty + dy) * MAP_SIZE + (tx + dx));
    }
  }
  rebuildBuildingMesh(b, false);

  if (type !== 'townhall') state.stats.builtCount++;
  if (instant && (type === 'lumber' || type === 'quarry')) {
    const free = settlers.find(s => s.job === 'worker' && !s.workplaceId);
    if (free) assignSettlerToBuilding(free, b);
  }
  return b;
}

function buildDioramaHouseMesh(type, level, buildStage, ghost = false) {
  const g = new THREE.Group();
  const def = BUILDING_DEFS[type];
  const s = def.size;

  const makeMat = (color, opacity = 1) => new THREE.MeshStandardMaterial({
    color: ghost ? '#c8ccd2' : color,
    roughness: 0.78,
    metalness: 0.05,
    transparent: ghost || opacity < 1,
    opacity: ghost ? 0.5 : opacity
  });

  // Fundament / Sockel
  const baseMat = makeMat('#8d5846');
  const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(s - 0.12, 0.25, s - 0.12), baseMat);
  baseMesh.position.set(s / 2, 0.125, s / 2);
  baseMesh.castShadow = !ghost;
  baseMesh.receiveShadow = !ghost;
  g.add(baseMesh);

  if (!ghost && buildStage === 0) return g;

  // Holzgerüst (Bauphase 1)
  if (!ghost && buildStage === 1) {
    const beamMat = makeMat('#9c6644');
    const corners = [[0.2, 0.2], [s - 0.2, 0.2], [0.2, s - 0.2], [s - 0.2, s - 0.2]];
    for (const [cx, cz] of corners) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 8), beamMat);
      post.position.set(cx, 0.8, cz);
      g.add(post);
    }
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(s - 0.2, 0.1, s - 0.2), beamMat);
    topBeam.position.set(s / 2, 1.35, s / 2);
    g.add(topBeam);
    return g;
  }

  // Cremefarbene Wände
  const wallMat = makeMat('#f7efe3');
  const wallH = buildStage === 2 ? 0.75 : 1.05;
  const wallMesh = new THREE.Mesh(new THREE.BoxGeometry(s - 0.28, wallH, s - 0.28), wallMat);
  wallMesh.position.set(s / 2, 0.25 + wallH / 2, s / 2);
  wallMesh.castShadow = !ghost;
  wallMesh.receiveShadow = !ghost;
  g.add(wallMesh);

  // Braune Fachwerk-Balken
  const timberMat = makeMat('#7d4b3a');
  const postPositions = [[0.2, 0.2], [s - 0.2, 0.2], [0.2, s - 0.2], [s - 0.2, s - 0.2]];
  for (const [px, pz] of postPositions) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.11, wallH, 0.11), timberMat);
    p.position.set(px, 0.25 + wallH / 2, pz);
    g.add(p);
  }

  // Dach (in Bauphase 2 halb, fertig mit First & Gaube wie im Bild)
  if (ghost || buildStage >= 3) {
    const roofColor = type === 'townhall'
      ? (level === 1 ? '#5f8fc4' : level === 2 ? '#e694b4' : '#e8b34c')
      : type === 'house'
      ? (level === 1 ? '#6495c9' : level === 2 ? '#eb98b8' : '#80b878')
      : type === 'storage' ? '#a67a58'
      : type === 'lumber' ? '#9e7452' : '#9b96a3';

    const roofMat = makeMat(roofColor);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(s * 0.76, 0.85, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(s / 2, 0.25 + wallH + 0.38, s / 2);
    roof.castShadow = !ghost;
    g.add(roof);

    // Kleine Dachgaube vorne
    const dormer = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.45), wallMat);
    dormer.position.set(s / 2, 0.25 + wallH + 0.22, s - 0.45);
    g.add(dormer);
  }

  return g;
}

function rebuildBuildingMesh(b, ghost = false) {
  const elev = heightMap[b.ty * MAP_SIZE + b.tx];
  const baseY = Math.max(-0.5, elev * 0.85 + 0.5);
  b.mesh.clear();
  const model = buildDioramaHouseMesh(b.type, b.level, b.buildStage, ghost);
  b.mesh.add(model);
  b.mesh.position.set(b.tx, baseY, b.ty);
}

// --- Siedler ---
function addSettler(tx, ty) {
  const grp = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.14, 0.22, 4, 8),
    new THREE.MeshStandardMaterial({ color: '#5f94cc', roughness: 0.7 })
  );
  body.position.y = 0.25;
  body.castShadow = true;

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 10, 10),
    new THREE.MeshStandardMaterial({ color: '#f7d4b5', roughness: 0.75 })
  );
  head.position.y = 0.54;
  head.castShadow = true;

  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.2, 0.24),
    new THREE.MeshStandardMaterial({ color: '#d99e66', roughness: 0.8 })
  );
  pack.position.set(0, 0.36, -0.18);
  pack.visible = false;

  grp.add(body, head, pack);
  settlersGroup.add(grp);

  const s = {
    id: state.nextId++, x: tx + 0.5, z: ty + 0.5,
    job: 'worker', workplaceId: null, state: 'idle',
    targetX: tx + 0.5, targetZ: ty + 0.5,
    taskType: null, taskTx: -1, taskTy: -1, targetTreeKey: null, targetBuildingId: null,
    carrying: null, workTimer: 0, workDuration: 2.5, homeId: null,
    anim: Math.random() * Math.PI * 2,
    mesh: grp, bodyMesh: body, packMesh: pack
  };
  settlers.push(s);
  return s;
}

function assignSettlerToBuilding(s, b) {
  s.job = b.type === 'lumber' ? 'lumber' : 'quarry';
  s.workplaceId = b.id;
  b.assignedSettlerId = s.id;
  s.state = 'idle';
  s.bodyMesh.material.color.set(s.job === 'lumber' ? '#58a35f' : '#848096');
}

createBuilding('townhall', CENTER - 1, CENTER - 1, true);
addSettler(CENTER + 2, CENTER + 1);
addSettler(CENTER - 2, CENTER + 1);
addSettler(CENTER + 1, CENTER + 2);

// --- Bebaubarkeit & Kapazitäten ---
function isBuildable(tx, ty, size) {
  if (tx < 0 || ty < 0 || tx + size > MAP_SIZE || ty + size > MAP_SIZE) return false;
  const baseElev = heightMap[ty * MAP_SIZE + tx];
  if (baseElev < 0) return false;
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      if (heightMap[(ty + dy) * MAP_SIZE + (tx + dx)] !== baseElev) return false;
    }
  }
  return !buildings.some(b =>
    tx < b.tx + b.size && tx + size > b.tx &&
    ty < b.ty + b.size && ty + size > b.ty
  );
}

function getMaxPop() {
  return buildings.reduce((sum, b) => {
    if (!b.constructed) return sum;
    const def = BUILDING_DEFS[b.type];
    return def.popCap ? sum + def.popCap + (b.level - 1) * (b.type === 'house' ? 3 : 4) : sum;
  }, 0);
}
function getMaxStorage() {
  return buildings.reduce((sum, b) => {
    if (!b.constructed) return sum;
    const def = BUILDING_DEFS[b.type];
    return def.storage ? sum + def.storage * b.level : sum;
  }, 0);
}
function getStoredTotal() { return state.earth + state.wood + state.stone; }

function findNearestStorage(x, z) {
  if (getMaxStorage() - getStoredTotal() <= 0) return null;
  let best = null, bestD = Infinity;
  for (const b of buildings) {
    if (!b.constructed || !BUILDING_DEFS[b.type].storage) continue;
    const d = Math.hypot(b.tx + b.size / 2 - x, b.ty + b.size / 2 - z);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

function findFreeHome(s) {
  let best = null, bestD = Infinity;
  for (const b of buildings) {
    if (!b.constructed || b.type !== 'house') continue;
    const occ = settlers.filter(o => o.homeId === b.id && o.id !== s.id).length;
    const cap = BUILDING_DEFS.house.popCap + (b.level - 1) * 3;
    if (occ < cap) {
      const d = Math.hypot(b.tx + b.size / 2 - s.x, b.ty + b.size / 2 - s.z);
      if (d < bestD) { bestD = d; best = b; }
    }
  }
  return best || buildings[0];
}

function findNearestMatureTree(b, maxRadius) {
  const cx = b.tx + b.size / 2, cz = b.ty + b.size / 2;
  let best = null, bestKey = null, bestD = maxRadius;
  for (const [key, tree] of trees.entries()) {
    if (tree.regrowthPending || tree.stage < 10) continue;
    const d = Math.hypot(tree.tx + 0.5 - cx, tree.ty + 0.5 - cz);
    if (d <= bestD) { bestD = d; best = tree; bestKey = key; }
  }
  return best ? { tree: best, key: bestKey } : null;
}

function isNight() { return state.timeInCycle >= DAY_DURATION; }

function onNewDay() {
  for (const tree of trees.values()) {
    if (tree.regrowthPending) {
      tree.regrowthPending = false;
      tree.stage = 1;
      tree.growthDays = 0;
    } else if (tree.stage < 10) {
      tree.growthDays++;
      if (tree.growthDays >= 10) { tree.growthDays = 0; tree.stage++; }
    }
  }
}

// --- UI & Steuerung ---
const toastEl = document.getElementById('toasts');
function showToast(msg) {
  const div = document.createElement('div');
  div.className = 'toast';
  div.textContent = msg;
  toastEl.appendChild(div);
  setTimeout(() => div.remove(), 3000);
}

document.querySelectorAll('[data-speed]').forEach(btn => {
  btn.addEventListener('click', () => {
    state.speed = Number(btn.dataset.speed);
    document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('active', Number(b.dataset.speed) === state.speed));
  });
});

const slider = document.getElementById('tile-slider');
const numInput = document.getElementById('tile-number');
function setBrushCount(val) {
  let n = parseInt(val, 10);
  if (Number.isNaN(n)) n = 1;
  n = Math.max(1, Math.min(9, n));
  state.brushCount = n; slider.value = n; numInput.value = n;
}
slider.addEventListener('input', e => setBrushCount(e.target.value));
numInput.addEventListener('change', e => setBrushCount(e.target.value));
numInput.addEventListener('input', e => {
  const raw = e.target.value.replace(/[^0-9]/g, '');
  if (raw === '') return;
  const n = Math.max(1, Math.min(9, parseInt(raw, 10)));
  state.brushCount = n; slider.value = n;
  if (e.target.value !== String(n)) e.target.value = n;
});

function selectTool(toolName) {
  state.tool = toolName;
  document.querySelectorAll('#bottom-bar [data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === toolName));
}
document.querySelectorAll('#bottom-bar [data-tool]').forEach(btn => {
  btn.addEventListener('click', () => selectTool(btn.dataset.tool));
});

function closeModals() {
  document.getElementById('modal-research').style.display = 'none';
  document.getElementById('modal-achievements').style.display = 'none';
}
document.querySelectorAll('[data-close-modal]').forEach(b => b.addEventListener('click', closeModals));

document.getElementById('btn-research').addEventListener('click', () => {
  renderResearch();
  document.getElementById('modal-research').style.display = 'flex';
});
document.getElementById('btn-achievements').addEventListener('click', () => {
  renderAchievements();
  document.getElementById('modal-achievements').style.display = 'flex';
});

function renderResearch() {
  const list = document.getElementById('research-list');
  list.innerHTML = '';
  for (const r of RESEARCH_TREE) {
    const card = document.createElement('div');
    card.className = 'card' + (r.done ? ' done' : '');
    const reqDone = !r.req || RESEARCH_TREE.find(x => x.id === r.req)?.done;
    const canAfford = state.wood >= (r.cost.wood || 0) && state.stone >= (r.cost.stone || 0);
    card.innerHTML = `<div><h4>${r.name}</h4><p>${r.desc} · Kosten: ${r.cost.wood || 0} Holz, ${r.cost.stone || 0} Stein${reqDone ? '' : ' · Vorforschung fehlt'}</p></div>`;
    const btn = document.createElement('button');
    btn.className = 'btn'; btn.textContent = r.done ? 'Erforscht' : 'Erforschen';
    btn.disabled = r.done || !reqDone || !canAfford;
    btn.onclick = () => {
      if (r.done || !reqDone || !canAfford) return;
      state.wood -= (r.cost.wood || 0); state.stone -= (r.cost.stone || 0);
      r.done = true; if (r.onComplete) r.onComplete();
      showToast(`Forschung abgeschlossen: ${r.name}`);
      renderResearch(); updateInspector();
    };
    card.appendChild(btn); list.appendChild(card);
  }
}

function renderAchievements() {
  const list = document.getElementById('achievements-list');
  list.innerHTML = '';
  for (const a of ACHIEVEMENTS) {
    const card = document.createElement('div');
    card.className = 'card' + (a.done ? ' done' : '');
    card.innerHTML = `<div><h4>${a.done ? '✓ ' : ''}${a.name}</h4><p>${a.desc}</p></div><strong style="color:${a.done ? 'var(--ok)' : 'var(--muted)'}">${a.done ? 'Erreicht' : 'Offen'}</strong>`;
    list.appendChild(card);
  }
}
function checkAchievements() {
  for (const a of ACHIEVEMENTS) if (!a.done && a.check()) { a.done = true; showToast(`Erfolg erreicht: ${a.name}`); }
}

const inspector = document.getElementById('inspector');
const STATUS_LABELS = ['Material wird geliefert', 'Bauphase 1/3 (Gerüst)', 'Bauphase 2/3 (Ausbau)', 'Fertiggestellt'];
function updateInspector() {
  const b = buildings.find(x => x.id === state.selectedBuildingId);
  if (!b) { inspector.style.display = 'none'; return; }
  const def = BUILDING_DEFS[b.type];
  inspector.style.display = 'block';
  document.getElementById('insp-title').textContent = def.name;
  document.getElementById('insp-status').textContent = STATUS_LABELS[b.buildStage] || 'Fertiggestellt';
  document.getElementById('insp-level').textContent = `${b.level} / ${def.maxLevel}`;

  const bufRow = document.getElementById('insp-buffer-row');
  const radRow = document.getElementById('insp-radius-row');
  if (b.type === 'lumber' || b.type === 'quarry') {
    bufRow.style.display = 'flex';
    document.getElementById('insp-buffer').textContent = `${b.buffer} / 10`;
    radRow.style.display = 'flex';
    document.getElementById('insp-radius').textContent = `${b.type === 'lumber' ? getLumberRadius() : getQuarryRadius()} Tiles`;
  } else {
    bufRow.style.display = 'none'; radRow.style.display = 'none';
  }
  document.getElementById('insp-extra').textContent = !b.constructed
    ? `Bauzeit: ${Math.ceil(b.buildTimeRequired * (1 - b.buildProgress))}s`
    : b.type === 'townhall' ? `Lager +${def.storage * b.level}` :
      b.type === 'house' ? `Siedler: ${def.popCap + (b.level - 1) * 3}` :
      b.type === 'storage' ? `Lager +${def.storage * b.level}` :
      `Produktion: ${def.resource === 'wood' ? 'Holz' : 'Stein'}`;

  const upgBtn = document.getElementById('insp-upgrade');
  const hint = document.getElementById('insp-hint');
  if (!b.constructed) { upgBtn.disabled = true; upgBtn.textContent = 'Wird gebaut…'; hint.textContent = ''; }
  else if (b.level >= def.maxLevel) { upgBtn.disabled = true; upgBtn.textContent = 'Max. Stufe erreicht'; hint.textContent = ''; }
  else {
    const next = b.level + 1;
    const reqObj = RESEARCH_TREE.find(r => r.id === def.researchReq[next]);
    const cost = def.upgradeCosts[next];
    const costStr = Object.entries(cost).map(([k, v]) => `${v} ${k === 'wood' ? 'H' : k === 'stone' ? 'S' : 'E'}`).join(', ');
    const canAfford = state.wood >= (cost.wood || 0) && state.stone >= (cost.stone || 0) && state.earth >= (cost.earth || 0);
    upgBtn.textContent = `Upgrade (${costStr})`;
    upgBtn.disabled = !reqObj?.done || !canAfford;
    hint.textContent = reqObj?.done ? 'Upgrade bereit.' : `Benötigt: „${reqObj?.name}“`;
    upgBtn.onclick = () => {
      if (!reqObj?.done || !canAfford) return;
      state.wood -= (cost.wood || 0); state.stone -= (cost.stone || 0); state.earth -= (cost.earth || 0);
      b.level = next; rebuildBuildingMesh(b, false);
      showToast(`${def.name} auf Stufe ${b.level} ausgebaut!`);
      updateInspector(); checkAchievements();
    };
  }
}

// --- Raycasting & Kamera auf 500x500 ---
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.5);
let hoverTx = CENTER, hoverTy = CENTER;
let isPanning = false, panStartX = 0, panStartY = 0, startCamX = 0, startCamZ = 0;
const keys = {};

function updatePointerTile(clientX, clientY) {
  pointerNDC.x = (clientX / window.innerWidth) * 2 - 1;
  pointerNDC.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);
  const hitPoint = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
    hoverTx = Math.max(0, Math.min(MAP_SIZE - 1, Math.floor(hitPoint.x)));
    hoverTy = Math.max(0, Math.min(MAP_SIZE - 1, Math.floor(hitPoint.z)));
  }
}

function getBrushTiles(cx, cy, count) {
  const tiles = [], rad = Math.ceil(Math.sqrt(count));
  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) continue;
      tiles.push({ x, y, d: Math.hypot(dx, dy) });
    }
  }
  tiles.sort((a, b) => a.d - b.d);
  return tiles.slice(0, count);
}

function handleWorldAction(tx, ty) {
  if (state.tool === 'dig' || state.tool === 'raise') {
    const val = state.tool === 'dig' ? -1 : 1;
    const tiles = getBrushTiles(tx, ty, state.brushCount);
    for (const t of tiles) taskMap[t.y * MAP_SIZE + t.x] = val;
    showToast(`${tiles.length} Tiles zum ${val === -1 ? 'Graben' : 'Aufschütten'} markiert.`);
  } else if (state.tool.startsWith('road_')) {
    const type = Number(state.tool.slice(5)), idx = ty * MAP_SIZE + tx;
    const cost = Object.entries(ROADS[type]?.cost || {});
    if (heightMap[idx] < 0 || roadMap[idx] === type) return;
    if (cost.some(([k, v]) => state[k] < v)) return showToast('Zu wenig Material für diesen Weg.');
    cost.forEach(([k, v]) => state[k] -= v);
    roadMap[idx] = type;
  } else if (state.tool.startsWith('build_')) {
    const type = state.tool.replace('build_', ''), def = BUILDING_DEFS[type];
    if (!def) return;
    if (!isBuildable(tx, ty, def.size)) return showToast('Untergrund ist nicht ebenflächig oder blockiert.');
    const b = createBuilding(type, tx, ty, false);
    state.selectedBuildingId = b.id;
    updateInspector();
    showToast(`${def.name} platziert – Siedler holen Material.`);
  } else if (state.tool === 'select') {
    const hit = buildings.find(b => tx >= b.tx && tx < b.tx + b.size && ty >= b.ty && ty < b.ty + b.size);
    state.selectedBuildingId = hit ? hit.id : null;
    updateInspector();
  }
}

renderer.domElement.addEventListener('contextmenu', e => {
  e.preventDefault();
  selectTool('select');
});

renderer.domElement.addEventListener('mousedown', e => {
  updatePointerTile(e.clientX, e.clientY);
  if (e.button === 2 || e.button === 1) {
    isPanning = true; panStartX = e.clientX; panStartY = e.clientY;
    startCamX = state.camX; startCamZ = state.camZ;
  } else if (e.button === 0) {
    handleWorldAction(hoverTx, hoverTy);
  }
});

window.addEventListener('mousemove', e => {
  updatePointerTile(e.clientX, e.clientY);
  if (isPanning) {
    const scale = (frustumSize / state.zoom) / window.innerHeight * 1.4;
    state.camX = Math.max(0, Math.min(MAP_SIZE, startCamX - (e.clientX - panStartX) * scale));
    state.camZ = Math.max(0, Math.min(MAP_SIZE, startCamZ + (e.clientY - panStartY) * scale));
  }
});

window.addEventListener('mouseup', () => { isPanning = false; });

renderer.domElement.addEventListener('wheel', e => {
  e.preventDefault();
  state.zoom = Math.max(0.45, Math.min(3.5, state.zoom * (e.deltaY < 0 ? 1.12 : 0.89)));
}, { passive: false });

window.addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (e.key === 'Escape') { selectTool('select'); closeModals(); }
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

// --- Simulation ---
function findNearestTask(x, z) {
  let best = null, bestD = Infinity, range = 40;
  const full = getMaxStorage() - getStoredTotal() <= settlers.filter(o => o.state === 'to_task' || o.carrying).length;
  const claimed = new Set(settlers.filter(o => o.state === 'to_task' || (o.state === 'working' && o.job === 'worker')).map(o => o.taskTy * MAP_SIZE + o.taskTx));
  const sx = Math.max(0, Math.floor(x - range)), ex = Math.min(MAP_SIZE - 1, Math.floor(x + range));
  const sy = Math.max(0, Math.floor(z - range)), ey = Math.min(MAP_SIZE - 1, Math.floor(z + range));
  for (let ty = sy; ty <= ey; ty++) {
    for (let tx = sx; tx <= ex; tx++) {
      const t = taskMap[ty * MAP_SIZE + tx];
      if (t === 0 || (t === 1 && state.earth <= 0) || (t === -1 && full) || claimed.has(ty * MAP_SIZE + tx)) continue;
      const d = Math.hypot(tx - x, ty - z);
      if (d < bestD) { bestD = d; best = { tx, ty, type: t === -1 ? 'dig' : 'raise' }; }
    }
  }
  return best;
}

function updateBuildings(dt) {
  for (const b of buildings) {
    if (b.constructed) continue;
    if (b.deliveredWood >= b.reqWood && b.deliveredStone >= b.reqStone && b.buildTimeRequired > 0) {
      const prevStage = b.buildStage;
      b.buildProgress = Math.min(1, b.buildProgress + dt / b.buildTimeRequired);
      b.buildStage = b.buildProgress < 0.5 ? 1 : 2;
      if (b.buildStage !== prevStage) rebuildBuildingMesh(b, false);

      if (b.buildProgress >= 1) {
        b.constructed = true;
        b.buildStage = 3;
        rebuildBuildingMesh(b, false);
        if (b.type === 'house' && !b.popSpawned && settlers.length < getMaxPop()) {
          b.popSpawned = true;
          addSettler(b.tx, b.ty + b.size);
        }
        if ((b.type === 'lumber' || b.type === 'quarry') && !b.assignedSettlerId) {
          const free = settlers.find(s => s.job === 'worker' && !s.workplaceId);
          if (free) assignSettlerToBuilding(free, b);
        }
        showToast(`${BUILDING_DEFS[b.type].name} fertiggestellt!`);
        checkAchievements();
      }
    }
  }
}

function updateSettlers(dt) {
  const night = isNight();
  for (const s of settlers) {
    s.anim += dt * 7;
    const roadIdx = Math.floor(s.z) * MAP_SIZE + Math.floor(s.x);
    const speed = 3.5 * (ROADS[roadMap[roadIdx]]?.mult || 1) * dt;
    const moveToward = (tx, tz) => {
      const dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz);
      if (d <= speed + 0.05) { s.x = tx; s.z = tz; return true; }
      s.x += (dx / d) * speed; s.z += (dz / d) * speed;
      s.mesh.rotation.y = Math.atan2(dx, dz);
      return false;
    };

    if (night && s.state !== 'sleeping' && s.state !== 'to_home' && s.state !== 'to_storage') {
      if (s.carrying && findNearestStorage(s.x, s.z)) {
        const st = findNearestStorage(s.x, s.z);
        if (st) { s.state = 'to_storage'; s.targetX = st.tx + st.size / 2; s.targetZ = st.ty + st.size / 2; }
      } else {
        const home = findFreeHome(s);
        s.homeId = home.id; s.state = 'to_home'; s.targetX = home.tx + home.size / 2; s.targetZ = home.ty + home.size / 2;
      }
    }
    if (!night && s.state === 'sleeping') { s.state = 'idle'; s.homeId = null; }
    s.mesh.visible = s.state !== 'sleeping';
    s.packMesh.visible = Boolean(s.carrying);
    if (s.state === 'sleeping') continue;

    if (s.state === 'to_home') { if (moveToward(s.targetX, s.targetZ)) s.state = 'sleeping'; continue; }
    if (s.state === 'to_storage') {
      if (moveToward(s.targetX, s.targetZ)) {
        if (s.carrying) {
          const amt = Math.min(Math.max(0, getMaxStorage() - getStoredTotal()), s.carrying.amount);
          if (amt > 0) { state[s.carrying.type] += amt; if (s.carrying.type === 'earth') state.stats.movedEarth += amt; }
          s.carrying.amount -= amt; // Rest behalten statt verlieren
          if (s.carrying.amount <= 0) s.carrying = null;
        }
        if (night) {
          const home = findFreeHome(s);
          s.homeId = home.id; s.state = 'to_home'; s.targetX = home.tx + home.size / 2; s.targetZ = home.ty + home.size / 2;
        } else s.state = 'idle';
      }
      continue;
    }

    if (s.state === 'idle' && s.carrying) {
      const st = findNearestStorage(s.x, s.z);
      if (st) { s.state = 'to_storage'; s.targetX = st.tx + st.size / 2; s.targetZ = st.ty + st.size / 2; }
      continue;
    }

    if (s.state === 'to_pickup') {
      if (moveToward(s.targetX, s.targetZ)) {
        const b = buildings.find(x => x.id === s.targetBuildingId);
        if (b && !b.constructed) {
          const rw = b.reqWood - b.deliveredWood, rs = b.reqStone - b.deliveredStone;
          if (rw > 0 && state.wood > 0) {
            const take = Math.min(rw, state.wood, 5); state.wood -= take;
            s.carrying = { type: 'wood', amount: take }; s.state = 'to_build';
            s.targetX = b.tx + b.size / 2; s.targetZ = b.ty + b.size / 2;
          } else if (rs > 0 && state.stone > 0) {
            const take = Math.min(rs, state.stone, 5); state.stone -= take;
            s.carrying = { type: 'stone', amount: take }; s.state = 'to_build';
            s.targetX = b.tx + b.size / 2; s.targetZ = b.ty + b.size / 2;
          } else s.state = 'idle';
        } else { s.carrying = null; s.state = 'idle'; }
      }
      continue;
    }

    if (s.state === 'to_build') {
      if (moveToward(s.targetX, s.targetZ)) {
        const b = buildings.find(x => x.id === s.targetBuildingId);
        if (b && !b.constructed && s.carrying) {
          if (s.carrying.type === 'wood') b.deliveredWood += s.carrying.amount;
          if (s.carrying.type === 'stone') b.deliveredStone += s.carrying.amount;
          b.buildStage = Math.max(b.buildStage, 1);
          rebuildBuildingMesh(b, false);
        }
        s.carrying = null; s.state = 'idle';
      }
      continue;
    }

    if (s.job === 'lumber' || s.job === 'quarry') {
      const b = buildings.find(x => x.id === s.workplaceId);
      if (!b) { s.job = 'worker'; s.workplaceId = null; continue; }
      if (!b.constructed) continue;
      const def = BUILDING_DEFS[b.type];
      if (s.state === 'idle') {
        if (b.buffer >= 10) {
          const st = findNearestStorage(b.tx + b.size / 2, b.ty + b.size / 2);
          if (st) {
            b.buffer -= 10; s.carrying = { type: def.resource, amount: 10 };
            s.state = 'to_storage'; s.targetX = st.tx + st.size / 2; s.targetZ = st.ty + st.size / 2; continue;
          }
        }
        if (s.job === 'lumber') {
          const found = findNearestMatureTree(b, getLumberRadius());
          if (found) {
            s.targetTreeKey = found.key; s.targetX = found.tree.tx + 0.5; s.targetZ = found.tree.ty + 0.5;
            s.state = 'to_site';
          }
        } else {
          const ang = s.id * 1.9 + s.anim * 0.15;
          s.targetX = Math.max(1, Math.min(MAP_SIZE - 2, b.tx + b.size / 2 + Math.cos(ang) * 2.2));
          s.targetZ = Math.max(1, Math.min(MAP_SIZE - 2, b.ty + b.size / 2 + Math.sin(ang) * 2.2));
          s.state = 'to_site';
        }
      } else if (s.state === 'to_site') {
        if (moveToward(s.targetX, s.targetZ)) {
          s.state = 'working'; s.workTimer = 0;
          s.workDuration = Math.max(1.5, def.workTime / (1 + (b.level - 1) * 0.35));
        }
      } else if (s.state === 'working') {
        s.workTimer += dt;
        if (s.workTimer >= s.workDuration) {
          let yieldAmt = 1;
          if (s.job === 'lumber') {
            const tree = trees.get(s.targetTreeKey);
            yieldAmt = tree ? tree.stage : 10;
            if (tree) { tree.regrowthPending = true; tree.stage = 0; }
            s.targetTreeKey = null;
          }
          s.carrying = { type: def.resource, amount: yieldAmt };
          s.state = 'to_workplace'; s.targetX = b.tx + b.size / 2; s.targetZ = b.ty + b.size / 2;
        }
      } else if (s.state === 'to_workplace') {
        if (moveToward(s.targetX, s.targetZ)) {
          if (s.carrying) { b.buffer += s.carrying.amount; s.carrying = null; }
          if (b.buffer >= 10) {
            const st = findNearestStorage(b.tx + b.size / 2, b.ty + b.size / 2);
            if (st) {
              b.buffer -= 10; s.carrying = { type: def.resource, amount: 10 };
              s.state = 'to_storage'; s.targetX = st.tx + st.size / 2; s.targetZ = st.ty + st.size / 2; continue;
            }
          }
          s.state = 'idle';
        }
      }
      continue;
    }

    if (s.state === 'idle') {
      const unfinished = buildings.find(b => !b.constructed &&
        ((b.deliveredWood < b.reqWood && state.wood > 0) || (b.deliveredStone < b.reqStone && state.stone > 0)));
      if (unfinished) {
        const nw = unfinished.deliveredWood < unfinished.reqWood && state.wood > 0;
        const ns = unfinished.deliveredStone < unfinished.reqStone && state.stone > 0;
        if (nw || ns) {
          const st = findNearestStorage(s.x, s.z);
          if (st) {
            s.targetBuildingId = unfinished.id; s.targetX = st.tx + st.size / 2; s.targetZ = st.ty + st.size / 2;
            s.state = 'to_pickup'; continue;
          }
        }
      }
      const openJob = buildings.find(b => b.constructed && (b.type === 'lumber' || b.type === 'quarry') && !b.assignedSettlerId);
      if (openJob) { assignSettlerToBuilding(s, openJob); continue; }
      const task = findNearestTask(s.x, s.z);
      if (task) {
        s.taskType = task.type; s.taskTx = task.tx; s.taskTy = task.ty;
        s.targetX = task.tx + 0.5; s.targetZ = task.ty + 0.5; s.state = 'to_task';
      }
    } else if (s.state === 'to_task') {
      if (moveToward(s.targetX, s.targetZ)) { s.state = 'working'; s.workTimer = 0; s.workDuration = 2.0; }
    } else if (s.state === 'working') {
      s.workTimer += dt;
      if (s.workTimer >= s.workDuration) {
        const idx = s.taskTy * MAP_SIZE + s.taskTx;
        if (s.taskType === 'dig') {
          heightMap[idx] = Math.max(-3, heightMap[idx] - 1);
          taskMap[idx] = 0; state.stats.dugTiles++;
          s.carrying = { type: 'earth', amount: 1 };
          const st = findNearestStorage(s.x, s.z);
          if (st) { s.state = 'to_storage'; s.targetX = st.tx + st.size / 2; s.targetZ = st.ty + st.size / 2; }
          else s.state = 'idle';
        } else if (s.taskType === 'raise') {
          if (state.earth >= 1) {
            state.earth -= 1; heightMap[idx] = Math.min(5, heightMap[idx] + 1);
            taskMap[idx] = 0; state.stats.raisedTiles++;
          }
          s.state = 'idle';
        }
        checkAchievements();
      }
    }

    const elev = heightMap[Math.floor(s.z) * MAP_SIZE + Math.floor(s.x)];
    const bob = Math.abs(Math.sin(s.anim)) * 0.08;
    s.mesh.position.set(s.x, Math.max(-0.5, elev * 0.85 + 0.5) + bob, s.z);
  }
}

// --- Dynamisches 3D-Rendering im Sichtbereich der 500x500-Karte ---
const trunkGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.55, 6);
const trunkMat = new THREE.MeshStandardMaterial({ color: '#7d4b3a', roughness: 0.85 });
const pineGeo = new THREE.ConeGeometry(0.45, 1.05, 7);
const crownGeo = new THREE.DodecahedronGeometry(0.46, 1);
const leafMats = {};
const leafMat = c => leafMats[c] ||= new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 });
const roadGeo = { 1: new THREE.BoxGeometry(0.9, 0.03, 0.9), 2: new THREE.CylinderGeometry(0.36, 0.4, 0.08, 5), 3: new THREE.BoxGeometry(0.72, 0.1, 0.72) };
const roadMat = { 1: leafMat('#b58a63'), 2: leafMat('#a9a6a0'), 3: matRoad };
const season = () => Math.floor((state.day - 1) / SEASON_DAYS) % 4;

function sync3DScene() {
  terrainGroup.clear();
  propsGroup.clear();
  previewGroup.clear();

  const viewSpan = Math.ceil((frustumSize / state.zoom) * 0.85) + 4;
  const minTx = Math.max(0, Math.floor(state.camX - viewSpan));
  const maxTx = Math.min(MAP_SIZE - 1, Math.ceil(state.camX + viewSpan));
  const minTy = Math.max(0, Math.floor(state.camZ - viewSpan));
  const maxTy = Math.min(MAP_SIZE - 1, Math.ceil(state.camZ + viewSpan));

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const idx = ty * MAP_SIZE + tx;
      const elev = heightMap[idx];
      const topY = elev * 0.85 + 0.5;
      const colH = Math.max(0.4, topY + 2.5);

      const m = new THREE.Mesh(tileGeo, elev < -0.5 ? matWater : elev > 1.2 ? matHillGrass : matGrass);
      m.scale.set(1, colH, 1);
      m.position.set(tx + 0.5, topY - colH / 2, ty + 0.5);
      m.receiveShadow = true;
      terrainGroup.add(m);

      // Braune Erdschicht an der Vorderkante bei Höhenstufen
      const southElev = ty + 1 < MAP_SIZE ? heightMap[(ty + 1) * MAP_SIZE + tx] : elev;
      if (elev > southElev && elev >= -0.5) {
        const drop = (elev - southElev) * 0.85;
        const soil = new THREE.Mesh(tileGeo, matDirt);
        soil.scale.set(1, drop, 0.22);
        soil.position.set(tx + 0.5, topY - drop / 2, ty + 0.92);
        soil.castShadow = true;
        soil.receiveShadow = true;
        terrainGroup.add(soil);
      }

      if (roadMap[idx]) {
        const stone = new THREE.Mesh(roadGeo[roadMap[idx]], roadMat[roadMap[idx]]);
        stone.position.set(tx + 0.5, topY + 0.03, ty + 0.5);
        propsGroup.add(stone);
      }

      const tree = trees.get(idx);
      if (tree && !tree.regrowthPending && tree.stage >= 1) {
        const s = 0.35 + (tree.stage / 10) * 0.9;
        const tGrp = new THREE.Group();
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.scale.setScalar(s);
        trunk.position.y = 0.25 * s;
        trunk.castShadow = true;

        const pine = tree.variant === 'pine';
        const leaf = SEASONS[season()].leaf;
        const color = leaf && !(pine && season() === 2) ? leaf[(tx + ty) % 3]
          : { sakura: '#eb9cc4', lavender: '#be94e0', round: '#62ad5a', pine: '#53a05d' }[tree.variant];
        const crown = new THREE.Mesh(pine ? pineGeo : crownGeo, leafMat(color));
        crown.scale.setScalar(season() === 3 && !pine ? s * 0.7 : s);
        crown.position.y = (pine ? 0.72 : 0.65) * s;
        crown.castShadow = true;

        tGrp.add(trunk, crown);
        tGrp.position.set(tx + 0.5, topY, ty + 0.5);
        propsGroup.add(tGrp);
      }
    }
  }

  // Vorschau (50% Alpha + Graustufen + weiße Bebaubar-Umrandung + Abbau-Radius)
  if (state.tool === 'dig' || state.tool === 'raise') {
    const tiles = getBrushTiles(hoverTx, hoverTy, state.brushCount);
    const mat = new THREE.MeshBasicMaterial({
      color: state.tool === 'dig' ? '#e86f68' : '#f2be68',
      transparent: true, opacity: 0.35
    });
    for (const t of tiles) {
      const topY = heightMap[t.y * MAP_SIZE + t.x] * 0.85 + 0.54;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.95), mat);
      box.position.set(t.x + 0.5, topY, t.y + 0.5);
      previewGroup.add(box);
    }
  } else if (state.tool.startsWith('build_') && state.tool !== 'build_road') {
    const type = state.tool.replace('build_', ''), def = BUILDING_DEFS[type];
    if (def) {
      const ok = isBuildable(hoverTx, hoverTy, def.size);
      const topY = heightMap[hoverTy * MAP_SIZE + hoverTx] * 0.85 + 0.5;
      const ghost = buildDioramaHouseMesh(type, 1, 3, true);
      ghost.position.set(hoverTx, topY, hoverTy);
      previewGroup.add(ghost);

      const borderCol = ok ? '#ffffff' : '#ff595e';
      for (let dy = 0; dy < def.size; dy++) {
        for (let dx = 0; dx < def.size; dx++) {
          const tx = hoverTx + dx, ty = hoverTy + dy;
          if (tx < 0 || ty < 0 || tx >= MAP_SIZE || ty >= MAP_SIZE) continue;
          const tyElev = heightMap[ty * MAP_SIZE + tx] * 0.85 + 0.54;
          const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.98, 0.06, 0.98));
          const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: borderCol }));
          line.position.set(tx + 0.5, tyElev, ty + 0.5);
          previewGroup.add(line);
        }
      }

      if (type === 'lumber' || type === 'quarry') {
        const rad = type === 'lumber' ? getLumberRadius() : getQuarryRadius();
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(rad - 0.18, rad + 0.18, 64),
          new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(hoverTx + def.size / 2, topY + 0.06, hoverTy + def.size / 2);
        previewGroup.add(ring);
      }
    }
  }
}

// --- Hauptschleife ---
let lastTime = performance.now();
window.addEventListener('resize', () => {
  const asp = window.innerWidth / window.innerHeight;
  camera.left = (-frustumSize * asp) / 2;
  camera.right = (frustumSize * asp) / 2;
  camera.top = frustumSize / 2;
  camera.bottom = -frustumSize / 2;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const tint = new THREE.Color();
// --- Speichern / Laden ---
const plain = ({ mesh, bodyMesh, packMesh, ...o }) => o;
document.getElementById('btn-save').onclick = () => writeSave({
  state, heightMap, roadMap, taskMap, trees: [...trees],
  buildings: buildings.map(plain), settlers: settlers.map(plain),
  research: RESEARCH_TREE.filter(x => x.done).map(x => x.id),
  achievements: ACHIEVEMENTS.filter(x => x.done).map(x => x.id)
}).then(() => showToast('Spiel gespeichert.'), () => showToast('Speichern fehlgeschlagen.'));
document.getElementById('btn-load').onclick = async () => {
  const d = await readSave().catch(() => null);
  if (!d) return showToast('Kein Spielstand vorhanden.');
  buildings.length = 0; settlers.length = 0;
  buildingsGroup.clear(); settlersGroup.clear();
  heightMap.set(d.heightMap); roadMap.set(d.roadMap); taskMap.set(d.taskMap);
  for (const o of d.buildings) {
    const b = createBuilding(o.type, o.tx, o.ty, false);
    Object.assign(b, o); rebuildBuildingMesh(b, false);
  }
  for (const o of d.settlers) {
    const n = addSettler(0, 0);
    Object.assign(n, o);
    if (n.job !== 'worker') n.bodyMesh.material.color.set(n.job === 'lumber' ? '#58a35f' : '#848096');
  }
  trees.clear(); d.trees.forEach(([k, v]) => trees.set(k, v));
  Object.assign(state, d.state);
  RESEARCH_TREE.forEach(x => x.done = d.research.includes(x.id));
  ACHIEVEMENTS.forEach(x => x.done = d.achievements.includes(x.id));
  updateInspector(); showToast('Spielstand geladen.');
};

function animate(now) {
  const rawDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const dt = rawDt * state.speed;

  const panSpeed = (24 / state.zoom) * rawDt;
  if (keys['w'] || keys['arrowup']) state.camZ -= panSpeed;
  if (keys['s'] || keys['arrowdown']) state.camZ += panSpeed;
  if (keys['a'] || keys['arrowleft']) state.camX -= panSpeed;
  if (keys['d'] || keys['arrowright']) state.camX += panSpeed;
  state.camX = Math.max(0, Math.min(MAP_SIZE, state.camX));
  state.camZ = Math.max(0, Math.min(MAP_SIZE, state.camZ));

  if (dt > 0) {
    state.timeInCycle += dt;
    if (state.timeInCycle >= CYCLE_DURATION) {
      state.timeInCycle -= CYCLE_DURATION;
      state.day++;
      onNewDay();
    }
    updateBuildings(dt);
    updateSettlers(dt);
  }

  // Isometrische Kamera auf Kartenausschnitt richten
  const dist = 45 / state.zoom;
  camera.position.set(state.camX + dist, dist * 0.92, state.camZ + dist);
  camera.lookAt(state.camX, 0.5, state.camZ);
  camera.zoom = state.zoom;
  camera.updateProjectionMatrix();

  sunLight.position.set(state.camX + 22, 36, state.camZ + 18);
  sunLight.target.position.set(state.camX, 0, state.camZ);

  // Tag-/Nacht-Lichtstimmung (9 Min. Tag / 1 Min. Nacht)
  const night = isNight();
  sunLight.intensity = night ? 0.25 : 1.35;
  hemiLight.intensity = night ? 0.35 : 0.95;
  scene.background.set(night ? '#26324d' : '#b6cde0');

  const se = SEASONS[season()];
  matGrass.color.lerp(tint.set(se.grass), 0.03);
  matHillGrass.color.lerp(tint.set(se.hill), 0.03);
  document.getElementById('season').textContent = se.name;

  sync3DScene();
  renderer.render(scene, camera);

  document.getElementById('res-earth').textContent = state.earth;
  document.getElementById('res-wood').textContent = state.wood;
  document.getElementById('res-stone').textContent = state.stone;
  document.getElementById('res-settlers').textContent = settlers.length;
  document.getElementById('res-popcap').textContent = getMaxPop();
  document.getElementById('res-stored').textContent = getStoredTotal();
  document.getElementById('res-storage').textContent = getMaxStorage();

  const mins = Math.floor(state.timeInCycle / 60);
  const secs = Math.floor(state.timeInCycle % 60);
  document.getElementById('time-badge').textContent =
    `${night ? 'Nacht' : 'Tag'} ${state.day} · ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} ${night ? '☾' : '☀'}`;

  if (state.selectedBuildingId) updateInspector();
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);