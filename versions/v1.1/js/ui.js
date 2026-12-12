/* ===================================================================
   GUNFORCE — 界面层：大厅 / 商店 / 改装 / 装备栏 / 预览
   =================================================================== */

const SAVE_KEY = 'gunforce_save_v1';

const DEFAULT_SAVE = {
  // 100 万兆 = 100 × 10^4 × 10^12 = 10^18
  cash: 1000000000000000000,
  level: 1,
  bestWave: 0,
  owned: { weapons: ['ar_vanguard', 'smg_wasp', 'pistol_sidearm', 'shotgun_hammer'], armors: ['armor_none', 'armor_light'], helmets: ['helmet_none'], nvgs: ['nvg_none'], skins: ['skin_default'] },
  attachments: [],            // 已购买的改装件 id
  loadout: {
    primary: 'ar_vanguard',
    secondary: 'pistol_sidearm',
    armor: 'armor_light',
    helmet: 'helmet_none',
    nvg: 'nvg_none',
    skin: 'skin_default',
  },
  mods: {},                   // { weaponId: { 槽位: 改装件id } }
  ammo: { rifle: 240, mg: 500, pistol: 120, shell: 60, special: 90, rocket: 12 },
  ammoBuys: {},               // { packId: 已购次数 }，每次购买单价 +500
  ammoTier: 'std',
  activeOptic: {},            // { weaponId: 'main' | 'side' }
  selectedMap: 'dustyard',
  difficulty: 1,
};

let SAVE = loadSave();

// 一次性资金调整：已有存档的玩家也把资金设为 100 万兆（保留已购装备/改装）
if (!SAVE.cashGranted1e18) {
  SAVE.cash = 1000000000000000000;
  SAVE.cashGranted1e18 = true;
  SAVE.cashGranted100k = true;
  persist();
}

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT_SAVE));
    const s = JSON.parse(raw);
    const merged = Object.assign(JSON.parse(JSON.stringify(DEFAULT_SAVE)), s);
    merged.owned = Object.assign({ weapons: [], armors: [], helmets: ['helmet_none'], nvgs: ['nvg_none'], skins: ['skin_default'] }, s.owned || {});
    if (!merged.owned.helmets) merged.owned.helmets = ['helmet_none'];
    if (!merged.owned.nvgs) merged.owned.nvgs = ['nvg_none'];
    if (!merged.owned.skins) merged.owned.skins = ['skin_default'];
    merged.loadout = Object.assign({}, DEFAULT_SAVE.loadout, s.loadout || {});
    merged.mods = s.mods || {};
    merged.ammo = Object.assign({}, DEFAULT_SAVE.ammo, s.ammo || {});
    merged.ammoBuys = s.ammoBuys || {};
    merged.activeOptic = s.activeOptic || {};
    return merged;
  } catch (e) {
    return JSON.parse(JSON.stringify(DEFAULT_SAVE));
  }
}
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { }
}

/* ---------- 数值计算 ---------- */
function getMods(weaponId) {
  // 载具体验场的改枪桌使用临时改装，绝不污染存档
  if (window.GAME && GAME.isPad && GAME.trialMods && GAME.trialMods[weaponId]) {
    return GAME.trialMods[weaponId];
  }
  return SAVE.mods[weaponId] || {};
}
function modList(weaponId) {
  const m = getMods(weaponId);
  // 专属配件只在对应武器上生效，老存档里错装的也会被忽略
  return Object.values(m).filter(Boolean).filter(id => {
    const a = ATTACHMENTS.find(x => x.id === id);
    return a && (!a.weapon || a.weapon === weaponId);
  });
}

/** 把基础武器 + 改装件合成实际数值 */
function resolveWeapon(weaponId) {
  const base = WEAPONS.find(w => w.id === weaponId);
  if (!base) return null;
  // modList 返回的是配件 id，必须映射回配件对象，否则所有改装数值都不会生效
  const allMods = modList(weaponId).map(id => ATTACHMENTS.find(a => a.id === id)).filter(Boolean);
  // 主镜与侧镜可以同时安装，但一次只有当前激活的那一个参与数值计算
  const cfg = getMods(weaponId);
  let useSide = (SAVE.activeOptic || {})[weaponId] === 'side' && !!cfg['侧瞄具'];
  // 只装了侧镜时默认激活侧镜
  if (!useSide && !cfg['瞄具'] && cfg['侧瞄具']) useSide = true;
  let activeOpticId = useSide ? cfg['侧瞄具'] : cfg['瞄具'];
  const activeObj = ATTACHMENTS.find(a => a.id === activeOpticId && (!a.weapon || a.weapon === weaponId));
  if (!activeObj) activeOpticId = null;
  const mods = allMods.filter(a =>
    (!a.weapon || a.weapon === weaponId) &&
    ((a.slot !== '瞄具' && a.slot !== '侧瞄具') || a.id === activeOpticId));
  const s = {
    ...base,
    dmgMul: 1, recoilMul: 1, spreadMul: 1, rangeMul: 1, magMul: 1, rpmMul: 1,
    hipFireMul: 1, reloadMul: 1, speedMul: 1, zoomMul: 1, pierceAdd: 0,
    suppressed: false, thermal: false, scopeZoom: 0,
  };
  mods.forEach(a => {
    if (a.scopeZoom) s.scopeZoom = a.scopeZoom;
    if (a.dmg) s.dmgMul *= (1 + a.dmg);
    if (a.recoil) s.recoilMul *= (1 + a.recoil);
    if (a.spread) s.spreadMul *= a.spread;
    if (a.range) s.rangeMul *= (1 + a.range);
    if (a.mag) s.magMul *= (1 + a.mag);
    if (a.rpm) s.rpmMul *= (1 + a.rpm);
    if (a.hipFire) s.hipFireMul *= (1 - a.hipFire);
    if (a.reload) s.reloadMul *= (1 + a.reload);
    if (a.speed) s.speedMul *= (1 + a.speed);
    if (a.zoom) s.zoomMul *= (1 + a.zoom);
    if (a.pierce) s.pierceAdd += a.pierce;
    if (a.noise) s.suppressed = true;
  });
  s.thermal = activeOpticId === 'optic_thermal';
  s.finalDmg = base.dmg * s.dmgMul;
  s.finalRpm = base.rpm * s.rpmMul;
  s.finalSpread = base.spread * s.spreadMul;
  s.finalRange = base.range * s.rangeMul;
  s.finalMag = Math.round(base.mag * s.magMul);
  s.finalReload = base.reload * s.reloadMul;
  s.finalSpeed = base.speed * s.speedMul;
  // 装上倍镜后使用绝对倍率；否则沿用武器原生倍率 × 瞄具倍率
  s.finalZoom = s.scopeZoom > 0 ? s.scopeZoom : Math.max(1.05, base.zoom * s.zoomMul);
  let finalPierce = (base.pierce || 0) + s.pierceAdd;
  // 弹药等级：伤害倍率 / 穿透加成
  const tier = ammoTier(SAVE.ammoTier);
  s.finalDmg *= tier.dmgMul;
  finalPierce += tier.pierceAdd;
  s.finalPierce = finalPierce;
  s.tracerColor = tier.color;
  s.activeOptic = useSide ? 'side' : 'main';
  s.opticName = activeObj ? activeObj.name : '机械瞄具';
  return s;
}

function resolveArmor(armorId) {
  return ARMORS.find(a => a.id === armorId) || ARMORS[0];
}
function resolveHelmet(id) {
  return HELMETS.find(h => h.id === id) || HELMETS[0];
}

function playerLoadout() {
  const primary = resolveWeapon(SAVE.loadout.primary) || resolveWeapon('ar_vanguard');
  const secondary = resolveWeapon(SAVE.loadout.secondary) || resolveWeapon('pistol_sidearm');
  const armor = resolveArmor(SAVE.loadout.armor);
  const helmet = resolveHelmet(SAVE.loadout.helmet);
  const nvg = resolveNvg(SAVE.loadout.nvg);
  return { primary, secondary, armor, helmet, nvg };
}

/* ---------- 统计条数值（归一化） ---------- */
function weaponStatBars(w) {
  const r = resolveWeapon(w.id);
  return [
    { label: '伤害', val: Math.min(100, r.finalDmg * (w.pellets > 1 ? w.pellets * 0.55 : 1) / 1.15) },
    { label: '射速', val: Math.min(100, r.finalRpm / 12.5) },
    { label: '精度', val: Math.max(4, 100 - r.finalSpread * 1100) },
    { label: '射程', val: Math.min(100, r.finalRange / 4.4) },
    { label: '弹匣', val: Math.min(100, r.finalMag * 1.05) },
    { label: '机动', val: r.finalSpeed * 72 },
  ];
}

/* ===================================================================
   地图缩略图（等距 2D 渲染，风格化示意）
   =================================================================== */
function drawMapThumb(canvas, mapData) {
  const w = canvas.width = 600, h = canvas.height = 236;
  const ctx = canvas.getContext('2d');
  const palettes = {
    dustyard: { sky: ['#e8d5af', '#d4b98d'], g1: '#c2a678', g2: '#ad9166', b: '#8a5a3b', b2: '#7a4a2e' },
    rustworks: { sky: ['#3e464d', '#242a2f'], g1: '#54585c', g2: '#46494d', b: '#7a4a35', b2: '#b05a28' },
    snowline: { sky: ['#dbe8f4', '#b8cde0'], g1: '#e8eef4', g2: '#d0dce8', b: '#6b5340', b2: '#6f7a86' },
    neonport: { sky: ['#121b28', '#080d14'], g1: '#2a2e36', g2: '#1e222a', b: '#8b3a2e', b2: '#2e5c8b' },
    jungle: { sky: ['#cfe0b8', '#9ab97f'], g1: '#6a8446', g2: '#5c7639', b: '#6b5334', b2: '#3e7a3a' },
    metro: { sky: ['#23262a', '#111315'], g1: '#4c4e52', g2: '#3f4145', b: '#5a5d62', b2: '#8a2e2e' },
    range: { sky: ['#a9c8dc', '#c8dbe4'], g1: '#9aa39a', g2: '#8e978e', b: '#e8e2cc', b2: '#d93a2a' },
    vehiclepad: { sky: ['#8fb4cf', '#c3d8e4'], g1: '#7f8a78', g2: '#74806d', b: '#4a5055', b2: '#d9a441' },
  };
  const p = palettes[mapData.id];

  const grd = ctx.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, p.sky[0]);
  grd.addColorStop(1, p.sky[1]);
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, w, h);

  // 伪 3D 地面
  const horizon = h * 0.42;
  ctx.fillStyle = p.g1;
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(w, h); ctx.lineTo(w, horizon); ctx.lineTo(0, horizon);
  ctx.fill();

  // 透视网格
  ctx.strokeStyle = 'rgba(0,0,0,0.09)';
  ctx.lineWidth = 1;
  for (let i = -10; i <= 10; i++) {
    ctx.beginPath();
    ctx.moveTo(w / 2 + i * 26, horizon);
    ctx.lineTo(w / 2 + i * 130, h);
    ctx.stroke();
  }
  for (let i = 0; i < 7; i++) {
    const y = horizon + Math.pow(i / 7, 2.1) * (h - horizon);
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  // 随机方块建筑
  const rng = mulberry(mapData.id.split('').reduce((a, c) => a + c.charCodeAt(0), 7));
  const blocks = [];
  for (let i = 0; i < 34; i++) {
    const t = rng();
    const depthN = Math.pow(rng(), 0.7);
    const y = horizon + depthN * (h - horizon) * 0.95;
    const scale = 0.3 + depthN * 1.5;
    const x = rng() * w;
    if (y > h - 8) continue;
    blocks.push({ x, y, scale, c: rng() > 0.55 ? p.b : p.b2, hgt: 10 + rng() * 42 * scale });
  }
  blocks.sort((a, b) => a.y - b.y);
  blocks.forEach(b => {
    const bw = 16 * b.scale, bh = b.hgt;
    ctx.fillStyle = b.c;
    ctx.fillRect(b.x, b.y - bh, bw, bh);
    // 顶面
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(b.x, b.y - bh, bw, Math.max(2, 3 * b.scale));
    // 侧面阴影
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(b.x + bw * 0.68, b.y - bh, bw * 0.32, bh);
  });

  // 霓虹地图额外光晕
  if (mapData.id === 'neonport') {
    ['#ff3fa0', '#35d8ff', '#ffd166'].forEach((c, i) => {
      const g2 = ctx.createRadialGradient(120 + i * 190, horizon + 40, 0, 120 + i * 190, horizon + 40, 110);
      g2.addColorStop(0, c + '55');
      g2.addColorStop(1, c + '00');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, h);
    });
  }

  // 暗角
  const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(6,9,11,0.55)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
}

function mulberry(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* ===================================================================
   枪械预览器（独立 three.js 小场景）
   =================================================================== */
const Preview = {
  init() {
    const cv = document.getElementById('previewCanvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    this.camera.position.set(2.6, 1.5, 3.4);
    this.camera.lookAt(0, 0, 0);

    this.scene.add(new THREE.HemisphereLight(0xf0f6ff, 0x4a5460, 2.1));
    const d1 = new THREE.DirectionalLight(0xffffff, 2.4);
    d1.position.set(3, 5, 4); this.scene.add(d1);
    const d2 = new THREE.DirectionalLight(0x9fc8ff, 1.5);
    d2.position.set(-4, 2, -3); this.scene.add(d2);
    const d3 = new THREE.DirectionalLight(0xffc070, 0.9);
    d3.position.set(0, -3, 2); this.scene.add(d3);
    const d4 = new THREE.DirectionalLight(0xffffff, 1.1);
    d4.position.set(0, 4, -5); this.scene.add(d4);

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);

    // 展示底座格线
    const grid = new THREE.GridHelper(6, 12, 0x2f3a44, 0x1e262d);
    grid.position.y = -0.55;
    this.scene.add(grid);

    this.gun = null;
    this.rotY = -0.5;
    this.rotX = 0.25;
    this.dist = 4.6;
    this.autoSpin = true;

    const onDown = (e) => {
      this.dragging = true; this.autoSpin = false;
      this.px = e.clientX; this.py = e.clientY;
      cv.setPointerCapture(e.pointerId);
    };
    const onMove = (e) => {
      if (!this.dragging) return;
      this.rotY += (e.clientX - this.px) * 0.011;
      this.rotX += (e.clientY - this.py) * 0.009;
      this.rotX = Math.max(-0.9, Math.min(1.0, this.rotX));
      this.px = e.clientX; this.py = e.clientY;
    };
    const onUp = () => { this.dragging = false; };
    cv.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.dist = Math.max(2.6, Math.min(8, this.dist + e.deltaY * 0.0035));
    }, { passive: false });

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.loop();
  },

  resize() {
    const cv = this.renderer.domElement;
    const r = cv.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    this.renderer.setSize(r.width, r.height, false);
    this.camera.aspect = r.width / r.height;
    this.camera.updateProjectionMatrix();
  },

  show(weaponId) {
    if (this.gun) { this.pivot.remove(this.gun); }
    const mods = modList(weaponId);
    const model = buildGunModel(WEAPONS.find(w => w.id === weaponId), mods);
    const bb = new THREE.Box3().setFromObject(model);
    const center = bb.getCenter(new THREE.Vector3());
    const size = bb.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    const s = 2.3 / maxDim;
    model.scale.setScalar(s);
    model.position.set(-center.x * s, -center.y * s, -center.z * s);
    model.rotation.y = Math.PI * 0.5;
    // 预览中的模型使用明亮材质，保证细节清晰
    model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = false;
      o.receiveShadow = false;
      if (o.material && o.material.color) {
        o.material = o.material.clone();
        // 深色枪身（如 0x3d4750）经乘法提亮后仍偏暗，这里加一点自发光补足
        o.material.color.multiplyScalar(1.75);
        if (o.material.emissive) {
          o.material.emissive.copy(o.material.color).multiplyScalar(0.22);
        }
      }
    });
    this.gun = model;
    this.pivot.add(model);
    this.resize();
  },

  loop() {
    requestAnimationFrame(() => this.loop());
    if (this.autoSpin) this.rotY += 0.0038;
    this.pivot.rotation.y = this.rotY;
    this.pivot.rotation.x = this.rotX;
    this.camera.position.set(
      Math.sin(0) * this.dist, 0.6, this.dist
    );
    this.camera.lookAt(0, 0, 0);
    this.renderer.render(this.scene, this.camera);
  }
};

/* ===================================================================
   UI 主控
   =================================================================== */
const UI = {
  currentGun: 'ar_vanguard',
  armoryFilter: 'ALL',
  pickerMode: null,

  init() {
    this.cache();
    this.buildMaps();
    this.buildDifficulty();
    this.buildArmoryFilter();
    this.bindTabs();
    this.bindFoot();
    this.buildSkills();
    this.buildLoadout();
    this.buildArmory();
    this.buildAmmoTierPicker();
    this.buildAmmo();
    this.buildRangeWeaponPicker();
    this.buildSkinPicker();
    this.bindPadModPicker();
    this.buildModsPanel();
    this.refreshWallet();
    Preview.init();
    Preview.show(this.currentGun);
    this.buildGunSelector();
    this.updateGunStats();

    window.addEventListener('resize', () => Preview.resize());
  },

  cache() {
    this.el = {
      lobbyCash: document.getElementById('lobbyCash'),
      hudCash: document.getElementById('hudCash'),
      mapList: document.getElementById('mapList'),
      armoryGrid: document.getElementById('armoryGrid'),
      armoryFilter: document.getElementById('armoryFilter'),
      modsRight: document.getElementById('modsRight'),
      gunSelector: document.getElementById('gunSelector'),
      gunStats: document.getElementById('gunStats'),
      loadoutStats: document.getElementById('loadoutStats'),
      picker: document.getElementById('picker'),
      pickerGrid: document.getElementById('pickerGrid'),
      pickerTitle: document.getElementById('pickerTitle'),
    };
  },

  refreshWallet() {
    this.el.lobbyCash.textContent = SAVE.cash.toLocaleString();
    document.getElementById('lobbyLevel').textContent = SAVE.level;
    document.getElementById('lobbyBest').textContent = SAVE.bestWave;
    const da = document.getElementById('deployAmmo');
    if (da) da.innerHTML = '仓库备弹 · ' + Object.keys(AMMO_LABEL).map(k =>
      `${AMMO_LABEL[k]} <b>${SAVE.ammo[k] || 0}</b>`).join('　·　');
  },

  bindTabs() {
    document.querySelectorAll('.tab').forEach(t => {
      t.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(x => x.classList.remove('active'));
        document.querySelectorAll('.pane').forEach(x => x.classList.remove('active'));
        t.classList.add('active');
        document.getElementById('pane-' + t.dataset.tab).classList.add('active');
        if (t.dataset.tab === 'mods') { Preview.resize(); }
      });
    });
  },

  bindFoot() {
    document.getElementById('deployBtn').addEventListener('click', () => {
      if (window.GAME) window.GAME.start(SAVE.selectedMap, SAVE.difficulty);
    });
  },

  /* ---------------- 地图 ---------------- */
  buildMaps() {
    const wrap = this.el.mapList;
    wrap.innerHTML = '';
    // 副标题跟随实际地图数量，避免新增地图后文案对不上
    const sub = document.getElementById('mapSubtitle');
    if (sub) sub.textContent = `${MAPS.length} 张战区，各自的地形与节奏。每局坚持越久，收益越高。`;
    MAPS.forEach(m => {
      const card = document.createElement('div');
      card.className = 'map-card' + (SAVE.selectedMap === m.id ? ' sel' : '');
      card.dataset.map = m.id;
      const tagMap = { dustyard: '沙漠', rustworks: '工业', snowline: '雪地', neonport: '夜战', jungle: '雨林', metro: '地下', range: '靶场', vehiclepad: '载具' };
      card.innerHTML = `
        <div class="map-thumb"><canvas></canvas></div>
        <div class="map-meta">
          <div class="map-name">${m.name}<span class="map-tag">${tagMap[m.id] || ''}</span></div>
          <div class="map-brief">${m.brief}</div>
        </div>`;
      wrap.appendChild(card);
      drawMapThumb(card.querySelector('canvas'), m);
      card.addEventListener('click', () => {
        SAVE.selectedMap = m.id; persist();
        wrap.querySelectorAll('.map-card').forEach(c => c.classList.remove('sel'));
        card.classList.add('sel');
      });
    });
  },

  buildDifficulty() {
    const wrap = document.getElementById('diffPicker');
    const diffs = [
      { v: 0, n: '新兵' },
      { v: 1, n: '老兵' },
      { v: 2, n: '精锐' },
      { v: 3, n: '噩梦' },
    ];
    wrap.innerHTML = '';
    diffs.forEach(d => {
      const b = document.createElement('button');
      b.className = 'diff-opt' + (SAVE.difficulty === d.v ? ' active' : '');
      b.textContent = d.n;
      b.addEventListener('click', () => {
        SAVE.difficulty = d.v; persist();
        wrap.querySelectorAll('.diff-opt').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
      });
      wrap.appendChild(b);
    });
  },

  /* ---------------- 商店 ---------------- */
  buildArmoryFilter() {
    const cats = ['ALL', ...new Set(WEAPONS.map(w => w.cat)), '护甲', '头盔', '夜视仪', '皮肤'];
    const wrap = this.el.armoryFilter;
    wrap.innerHTML = '';
    cats.forEach(c => {
      const b = document.createElement('button');
      b.className = 'filter-chip' + (this.armoryFilter === c ? ' active' : '');
      b.textContent = c === 'ALL' ? '全部' : (CAT[c] || c);
      b.addEventListener('click', () => {
        this.armoryFilter = c;
        wrap.querySelectorAll('.filter-chip').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        this.buildArmory();
      });
      wrap.appendChild(b);
    });
  },

  buildArmory() {
    const g = this.el.armoryGrid;
    g.innerHTML = '';
    const f = this.armoryFilter;

    if (f === 'ALL' || f === '护甲') {
      ARMORS.filter(a => a.price > 0).forEach(a => {
        const owned = SAVE.owned.armors.includes(a.id);
        const equipped = SAVE.loadout.armor === a.id;
        const card = document.createElement('div');
        card.className = 'item-card' + (owned ? ' owned' : '');
        card.innerHTML = `
          <div class="item-head">
            <div>
              <div class="item-name">${a.name}</div>
              <div class="item-cat">护甲</div>
            </div>
            <span class="tier-badge">减伤 ${Math.round(a.dr * 100)}%</span>
          </div>
          <div class="item-desc">伤害减免 ${Math.round(a.dr * 100)}%${a.hp ? `，额外生命 +${a.hp}` : ''}${a.speed ? `，移速 ${(a.speed * 100).toFixed(0)}%` : ''}</div>
          <div class="stat-bars">
            ${this.sb('防护', a.dr * 180)}
            ${this.sb('机动', 100 + a.speed * 400)}
          </div>
          <div class="item-foot">
            ${owned ? '' : `<span class="price">$${a.price}</span>`}
            <button class="btn-buy" ${owned ? 'style="display:none"' : ''}>购买</button>
            <button class="btn-equip ${equipped ? 'on' : ''}" ${owned ? '' : 'style="display:none"'}>${equipped ? '已装备' : '装备'}</button>
          </div>`;
        const buy = card.querySelector('.btn-buy');
        const eq = card.querySelector('.btn-equip');
        buy.addEventListener('click', () => {
          // 防重复购买：旧卡片节点在重建后仍可能触发点击
          if (SAVE.owned.armors.includes(a.id)) return this.flash(card, '#6ee7a0');
          if (SAVE.cash < a.price) return this.flash(card);
          SAVE.cash -= a.price;
          SAVE.owned.armors.push(a.id);
          persist(); this.refreshWallet(); this.buildArmory(); this.buildLoadout();
        });
        eq.addEventListener('click', () => {
          SAVE.loadout.armor = a.id; persist();
          this.buildArmory(); this.buildLoadout();
        });
        g.appendChild(card);
      });
    }

    if (f === 'ALL' || f === '头盔') {
      HELMETS.filter(h => h.price > 0).forEach(h => {
        const owned = SAVE.owned.helmets.includes(h.id);
        const equipped = SAVE.loadout.helmet === h.id;
        const card = document.createElement('div');
        card.className = 'item-card' + (owned ? ' owned' : '');
        card.innerHTML = `
          <div class="item-head">
            <div>
              <div class="item-name">${h.name}</div>
              <div class="item-cat">头盔</div>
            </div>
            <span class="tier-badge">爆头 -${Math.round(h.headDR * 100)}%</span>
          </div>
          <div class="item-desc">爆头伤害减免 ${Math.round(h.headDR * 100)}%${h.hp ? `，额外生命 +${h.hp}` : ''}</div>
          <div class="stat-bars">
            ${this.sb('爆头防护', h.headDR * 160)}
            ${this.sb('生命加成', h.hp * 2.5)}
          </div>
          <div class="item-foot">
            ${owned ? '' : `<span class="price">$${h.price}</span>`}
            <button class="btn-buy" ${owned ? 'style="display:none"' : ''}>购买</button>
            <button class="btn-equip ${equipped ? 'on' : ''}" ${owned ? '' : 'style="display:none"'}>${equipped ? '已装备' : '装备'}</button>
          </div>`;
        const buy = card.querySelector('.btn-buy');
        const eq = card.querySelector('.btn-equip');
        buy.addEventListener('click', () => {
          if (SAVE.owned.helmets.includes(h.id)) return this.flash(card, '#6ee7a0');
          if (SAVE.cash < h.price) return this.flash(card);
          SAVE.cash -= h.price;
          SAVE.owned.helmets.push(h.id);
          persist(); this.refreshWallet(); this.buildArmory(); this.buildLoadout();
        });
        eq.addEventListener('click', () => {
          SAVE.loadout.helmet = h.id; persist();
          this.buildArmory(); this.buildLoadout();
        });
        g.appendChild(card);
      });
    }

    if (f === 'ALL' || f === '夜视仪') {
      NVGS.filter(n => n.price > 0).forEach(n => {
        const ownedNvg = SAVE.owned.nvgs || ['nvg_none'];
        const owned = ownedNvg.includes(n.id);
        const equipped = SAVE.loadout.nvg === n.id;
        const card = document.createElement('div');
        card.className = 'item-card' + (owned ? ' owned' : '');
        card.innerHTML = `
          <div class="item-head">
            <div>
              <div class="item-name">${n.name}</div>
              <div class="item-cat">夜视仪 · GEN ${n.gen}</div>
            </div>
            <span class="tier-badge">${n.range} m</span>
          </div>
          <div class="item-desc">增亮 ${Math.round(n.gain * 100)}%，有效识别距离 ${n.range} 米${n.gen === 4 ? '，热融合成像可穿透烟雾' : ''}</div>
          <div class="stat-bars">
            ${this.sb('增亮', n.gain * 100)}
            ${this.sb('识别距离', n.range * 1.25)}
          </div>
          <div class="item-foot">
            ${owned ? '' : `<span class="price">$${n.price}</span>`}
            <button class="btn-buy" ${owned ? 'style="display:none"' : ''}>购买</button>
            <button class="btn-equip ${equipped ? 'on' : ''}" ${owned ? '' : 'style="display:none"'}>${equipped ? '已装备' : '装备'}</button>
          </div>`;
        const buy = card.querySelector('.btn-buy');
        const eq = card.querySelector('.btn-equip');
        buy.addEventListener('click', () => {
          const cur = SAVE.owned.nvgs || ['nvg_none'];
          if (cur.includes(n.id)) return this.flash(card, '#6ee7a0');
          if (SAVE.cash < n.price) return this.flash(card);
          SAVE.cash -= n.price;
          SAVE.owned.nvgs = cur.concat(n.id);
          persist(); this.refreshWallet(); this.buildArmory(); this.buildLoadout();
        });
        eq.addEventListener('click', () => {
          SAVE.loadout.nvg = n.id; persist();
          this.buildArmory(); this.buildLoadout();
        });
        g.appendChild(card);
      });
    }

    if (f === 'ALL' || f === '皮肤') {
      SKINS.filter(s => s.price > 0).forEach(s => {
        const ownedSkins = SAVE.owned.skins || ['skin_default'];
        const owned = ownedSkins.includes(s.id);
        const equipped = SAVE.loadout.skin === s.id;
        const target = WEAPONS.find(x => x.id === s.weapon);
        const [cMain, cSub, cGlow, cAccent] = s.palette;
        const card = document.createElement('div');
        card.className = 'item-card skin-card' + (owned ? ' owned' : '');
        card.dataset.skin = s.id;
        card.innerHTML = `
          <div class="skin-preview" style="--skin-main:#${cMain.toString(16).padStart(6,'0')};--skin-sub:#${cSub.toString(16).padStart(6,'0')};--skin-glow:#${cGlow.toString(16).padStart(6,'0')};--skin-accent:#${cAccent.toString(16).padStart(6,'0')}">
            <div class="skin-glow-bar"></div><div class="skin-core"></div><div class="skin-ring"></div>
          </div>
          <div class="item-head">
            <div>
              <div class="item-name">${s.name}</div>
              <div class="item-cat">皮肤 · ${target ? target.name : '通用'}</div>
            </div>
            <span class="tier-badge">${equipped ? '使用中' : (owned ? '已拥有' : 'L 装配')}</span>
          </div>
          <div class="item-desc">${s.desc}</div>
          <div class="item-foot">
            ${owned ? '' : `<span class="price">$${s.price.toLocaleString()}</span>`}
            <button class="btn-buy" ${owned ? 'style="display:none"' : ''}>购买</button>
            <button class="btn-equip ${equipped ? 'on' : ''}" ${owned ? '' : 'style="display:none"'}>${equipped ? '已装备' : '装备'}</button>
          </div>`;
        const buy = card.querySelector('.btn-buy');
        const eq = card.querySelector('.btn-equip');
        buy.addEventListener('click', () => {
          const cur = SAVE.owned.skins || ['skin_default'];
          if (cur.includes(s.id)) return this.flash(card, '#6ee7a0');
          if (SAVE.cash < s.price) return this.flash(card);
          SAVE.cash -= s.price;
          SAVE.owned.skins = cur.concat(s.id);
          persist(); this.refreshWallet(); this.buildArmory(); this.buildSkinPicker();
          this.flash(card, '#6ee7a0');
        });
        eq.addEventListener('click', () => {
          if (!(SAVE.owned.skins || ['skin_default']).includes(s.id)) return;
          SAVE.loadout.skin = s.id; persist();
          this.buildArmory(); this.buildSkinPicker();
          if (window.GAME && GAME.running) GAME.refreshSkin();
        });
        g.appendChild(card);
      });
    }

    if (f !== '护甲' && f !== '头盔' && f !== '夜视仪' && f !== '皮肤') {
      WEAPONS.filter(w => f === 'ALL' || w.cat === f).forEach(w => {
        const owned = SAVE.owned.weapons.includes(w.id);
        const bars = weaponStatBars(w);
        const card = document.createElement('div');
        card.className = 'item-card' + (owned ? ' owned' : '');
        card.innerHTML = `
          <div class="item-head">
            <div>
              <div class="item-name">${w.name}</div>
              <div class="item-cat">${CAT[w.cat]}</div>
            </div>
            <span class="tier-badge">T${w.tier}</span>
          </div>
          <div class="item-desc">${w.desc}</div>
          <div class="stat-bars">
            ${bars.map(b => this.sb(b.label, b.val)).join('')}
          </div>
          <div class="item-foot">
            ${owned ? '' : `<span class="price ${w.price === 0 ? 'free' : ''}">${w.price === 0 ? '免费' : '$' + w.price}</span>`}
            <button class="btn-buy" ${owned ? 'style="display:none"' : ''} ${w.price === 0 ? 'disabled' : ''}>购买</button>
            <button class="btn-equip ${owned ? '' : 'style="display:none"'}">装备</button>
          </div>`;
        const buy = card.querySelector('.btn-buy');
        const eq = card.querySelector('.btn-equip');
        if (buy) buy.addEventListener('click', () => {
          // 防重复购买：旧卡片节点在重建后仍可能触发点击
          if (SAVE.owned.weapons.includes(w.id)) return this.flash(card, '#6ee7a0');
          if (SAVE.cash < w.price) return this.flash(card);
          SAVE.cash -= w.price;
          SAVE.owned.weapons.push(w.id);
          persist(); this.refreshWallet(); this.buildArmory(); this.buildGunSelector();
        });
        if (eq) eq.addEventListener('click', () => {
          if (!SAVE.owned.weapons.includes(w.id)) return;
          // 自动放进合适的槽位
          if (w.cat === 'PISTOL') SAVE.loadout.secondary = w.id;
          else SAVE.loadout.primary = w.id;
          persist(); this.buildLoadout(); this.buildArmory();
          this.flash(card, '#6ee7a0');
        });
        g.appendChild(card);
      });
    }
  },

  /* ---------------- 弹药补给 ---------------- */
  buildAmmoTierPicker() {
    const wrap = document.getElementById('ammoTierPicker');
    if (!wrap) return;
    wrap.innerHTML = '';
    AMMO_TIERS.forEach(t => {
      const b = document.createElement('button');
      b.className = 'ammo-tier' + (SAVE.ammoTier === t.id ? ' active' : '');
      b.innerHTML = `${t.name}<small>${t.desc} · 价格 ×${t.priceMul}</small>`;
      b.addEventListener('click', () => {
        SAVE.ammoTier = t.id; persist();
        this.refreshWallet(); this.buildAmmoTierPicker(); this.buildAmmo();
        this.buildLoadout(); this.buildModsPanel(); this.updateGunStats();
      });
      wrap.appendChild(b);
    });
  },

  buildAmmo() {
    SAVE.ammo = SAVE.ammo || JSON.parse(JSON.stringify(DEFAULT_SAVE.ammo));
    SAVE.ammoBuys = SAVE.ammoBuys || {};
    const stock = document.getElementById('ammoStock');
    if (stock) {
      stock.innerHTML = Object.keys(AMMO_LABEL).map(k => {
        const n = SAVE.ammo[k] || 0;
        return `<div class="ammo-chip${n < 30 ? ' low' : ''}"><span>${AMMO_LABEL[k]}</span><b>${n.toLocaleString()}</b></div>`;
      }).join('');
    }
    const g = document.getElementById('ammoGrid');
    if (!g) return;
    g.innerHTML = '';
    const tier = ammoTier(SAVE.ammoTier);
    AMMO_PACKS.forEach(pack => {
      const buys = SAVE.ammoBuys[pack.id] || 0;
      const basePrice = Math.round(pack.price * tier.priceMul);
      const price = basePrice + buys * AMMO_PRICE_STEP;
      const nextPrice = price + AMMO_PRICE_STEP;
      const card = document.createElement('div');
      card.className = 'item-card';
      card.innerHTML = `
        <div class="item-head">
          <div><div class="item-name">${pack.name}</div><div class="item-cat">${tier.name}</div></div>
          <span class="tier-badge">+${pack.amount}</span>
        </div>
        <div class="item-desc">${pack.desc} · 伤害 ×${tier.dmgMul.toFixed(2)}${tier.pierceAdd ? ' · 穿透 +' + tier.pierceAdd : ''}</div>
        <div class="ammo-pack-qty">无限供应 · 当前库存：${(SAVE.ammo[pack.type] || 0).toLocaleString()}</div>
        <div class="ammo-price-rise">已补 ${buys} 次 · 下次涨价至 $${nextPrice.toLocaleString()}</div>
        <div class="item-foot">
          <span class="price">$${price.toLocaleString()}</span>
          <button class="btn-buy">补充</button>
        </div>`;
      card.querySelector('.btn-buy').addEventListener('click', () => {
        // 每次补充后该补给永久涨价 500，可无限购买
        if (SAVE.cash < price) return this.flash(card);
        SAVE.cash -= price;
        SAVE.ammo[pack.type] = (SAVE.ammo[pack.type] || 0) + pack.amount;
        SAVE.ammoBuys[pack.id] = buys + 1;
        persist(); this.refreshWallet(); this.buildAmmo();
        this.flash(card, '#6ee7a0');
      });
      g.appendChild(card);
    });
  },

  sb(label, val) {
    const pct = Math.max(2, Math.min(100, val));
    return `<div class="sb"><span>${label}</span><div class="sb-track"><div class="sb-fill" style="width:${pct}%"></div></div><span class="sb-val">${Math.round(pct)}</span></div>`;
  },

  flash(el, color = '#ff4d4d') {
    el.style.transition = 'none';
    el.style.borderColor = color;
    setTimeout(() => {
      el.style.transition = 'border-color .5s';
      el.style.borderColor = '';
    }, 90);
  },

  /* ---------------- 装备栏 ---------------- */
  buildLoadout() {
    const lo = playerLoadout();
    // 主武器
    document.getElementById('slotPrimary').innerHTML = this.gunBlock(lo.primary, SAVE.loadout.primary);
    document.getElementById('slotSecondary').innerHTML = this.gunBlock(lo.secondary, SAVE.loadout.secondary);

    const a = lo.armor;
    document.getElementById('slotArmor').innerHTML = `
      <div class="slot-gun-name">${a.name}</div>
      <div class="slot-gun-cat">伤害减免 ${Math.round(a.dr * 100)}%</div>
      <div class="mini-stats">
        <div class="mini-stat"><span>减伤</span><b>${Math.round(a.dr * 100)}%</b></div>
        <div class="mini-stat"><span>额外生命</span><b>+${a.hp}</b></div>
        <div class="mini-stat"><span>移速</span><b>${a.speed >= 0 ? '+' : ''}${Math.round(a.speed * 100)}%</b></div>
        <div class="mini-stat"><span>耐久</span><b>∞</b></div>
      </div>`;

    const h = lo.helmet;
    document.getElementById('slotHelmet').innerHTML = `
      <div class="slot-gun-name">${h.name}</div>
      <div class="slot-gun-cat">爆头减伤 ${Math.round(h.headDR * 100)}%</div>
      <div class="mini-stats">
        <div class="mini-stat"><span>爆头减伤</span><b>${Math.round(h.headDR * 100)}%</b></div>
        <div class="mini-stat"><span>额外生命</span><b>+${h.hp}</b></div>
        <div class="mini-stat"><span>身体防护</span><b>由护甲提供</b></div>
        <div class="mini-stat"><span>耐久</span><b>∞</b></div>
      </div>`;

    document.getElementById('slotGear').innerHTML = `
      <div class="slot-gun-name">战术补给包</div>
      <div class="slot-gun-cat">携带上限</div>
      <div class="mini-stats">
        <div class="mini-stat"><span>医疗包</span><b>3</b></div>
        <div class="mini-stat"><span>口粮</span><b>3</b></div>
        <div class="mini-stat"><span>备用弹匣</span><b>4</b></div>
        <div class="mini-stat"><span>手雷</span><b>2</b></div>
      </div>
      <div style="font-size:10.5px;color:#5c6874;margin-top:10px;line-height:1.5">
        战场上按 <b style="color:#ffb020">F</b> 拾取敌人掉落的补给。
      </div>`;

    // 夜视仪
    const nv = lo.nvg;
    const nvgEl = document.getElementById('slotNvg');
    if (nvgEl) nvgEl.innerHTML = `
      <div class="slot-gun-name">${nv.name}</div>
      <div class="slot-gun-cat">${nv.gen === 0 ? '未装备夜视设备' : `第 ${nv.gen} 代 · 有效 ${nv.range} m`}</div>
      <div class="mini-stats">
        <div class="mini-stat"><span>代数</span><b>${nv.gen === 0 ? '—' : 'GEN ' + nv.gen}</b></div>
        <div class="mini-stat"><span>增亮</span><b>${nv.gen === 0 ? '—' : Math.round(nv.gain * 100) + '%'}</b></div>
        <div class="mini-stat"><span>作用距离</span><b>${nv.gen === 0 ? '—' : nv.range + ' m'}</b></div>
        <div class="mini-stat"><span>战场热键</span><b>N</b></div>
      </div>
      <div style="font-size:10.5px;color:#5c6874;margin-top:10px;line-height:1.5">
        战区中按 <b style="color:#7bff9a">N</b> 开关夜视。配合红外瞄准镜可在夜间穿透烟雾识别目标。
      </div>`;

    // 汇总
    const avgDmg = lo.primary.finalDmg * (lo.primary.pellets > 1 ? lo.primary.pellets * 0.55 : 1);
    const ttk = (100 * (1 - a.dr)) / Math.max(1, avgDmg) * (60 / lo.primary.finalRpm) * 1000;
    this.el.loadoutStats.innerHTML = `
      <div class="mini-stat"><span>主武器单发伤害</span><b>${avgDmg.toFixed(0)}</b></div>
      <div class="mini-stat"><span>理论击杀耗时</span><b>${ttk.toFixed(0)} ms</b></div>
      <div class="mini-stat"><span>移动速度</span><b>${(5.6 * lo.armor.speed >= 0 ? (5.6 + 5.6 * lo.armor.speed).toFixed(2) : (5.6 + 5.6 * lo.armor.speed).toFixed(2))} m/s</b></div>
      <div class="mini-stat"><span>身体减伤</span><b>${Math.round(a.dr * 100)}%</b></div>
      <div class="mini-stat"><span>爆头减伤</span><b>${Math.round(h.headDR * 100)}%</b></div>
      <div class="mini-stat"><span>主武器改装件</span><b>${modList(SAVE.loadout.primary).length} / ${new Set(ATTACHMENTS.map(a => a.slot)).size}</b></div>
      <div class="mini-stat"><span>背包负重</span><b>${(3.2 + a.dr * 6).toFixed(1)} kg</b></div>`;

    document.querySelectorAll('[data-pick]').forEach(btn => {
      btn.onclick = () => this.openPicker(btn.dataset.pick);
    });
  },

  gunBlock(w, id) {
    return `
      <div class="slot-gun-name">${w.name}</div>
      <div class="slot-gun-cat">${CAT[w.cat]} · T${w.tier}</div>
      <div class="mini-stats">
        <div class="mini-stat"><span>伤害</span><b>${w.finalDmg.toFixed(0)}</b></div>
        <div class="mini-stat"><span>射速</span><b>${Math.round(w.finalRpm)}</b></div>
        <div class="mini-stat"><span>弹匣</span><b>${w.finalMag}</b></div>
        <div class="mini-stat"><span>精度</span><b>${(100 - w.finalSpread * 1100).toFixed(0)}</b></div>
      </div>`;
  },

  openPicker(slot) {
    this.pickerMode = slot;
    const grid = this.el.pickerGrid;
    grid.innerHTML = '';
    let list = [];
    if (slot === 'primary') list = WEAPONS.filter(w => SAVE.owned.weapons.includes(w.id) && w.cat !== 'PISTOL');
    else if (slot === 'secondary') list = WEAPONS.filter(w => SAVE.owned.weapons.includes(w.id) && (w.cat === 'PISTOL' || w.cat === 'SMG' || w.cat === 'SHOTGUN'));
    else if (slot === 'helmet') {
      this.el.pickerTitle.textContent = '选择头盔';
      SAVE.owned.helmets.forEach(hid => {
        const h = HELMETS.find(x => x.id === hid);
        if (!h) return;
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `<div class="item-name">${h.name}</div>
          <div class="item-cat">爆头减伤 ${Math.round(h.headDR * 100)}%</div>
          <div class="item-desc">额外生命 +${h.hp}</div>`;
        card.onclick = () => {
          SAVE.loadout.helmet = h.id; persist();
          this.buildLoadout(); this.buildArmory(); this.closePicker();
        };
        grid.appendChild(card);
      });
      this.el.picker.classList.remove('hidden');
      return;
    }
    else if (slot === 'armor') {
      this.el.pickerTitle.textContent = '选择护甲';
      SAVE.owned.armors.forEach(aid => {
        const a = ARMORS.find(x => x.id === aid);
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `<div class="item-name">${a.name}</div>
          <div class="item-cat">减伤 ${Math.round(a.dr * 100)}%</div>
          <div class="item-desc">额外生命 +${a.hp} · 移速 ${Math.round(a.speed * 100)}%</div>`;
        card.onclick = () => {
          SAVE.loadout.armor = a.id; persist();
          this.buildLoadout(); this.buildArmory(); this.closePicker();
        };
        grid.appendChild(card);
      });
      this.el.picker.classList.remove('hidden');
      return;
    }

    else if (slot === 'nvg') {
      this.el.pickerTitle.textContent = '选择夜视仪';
      const ownedNvg = SAVE.owned.nvgs || ['nvg_none'];
      NVGS.forEach(n => {
        const have = ownedNvg.includes(n.id);
        const card = document.createElement('div');
        card.className = 'item-card' + (have ? '' : ' locked');
        const equipped = SAVE.loadout.nvg === n.id;
        card.innerHTML = `
          <div class="item-head">
            <div><div class="item-name">${n.name}</div>
              <div class="item-cat">${n.gen === 0 ? '不携带夜视设备' : `GEN ${n.gen} · ${n.range} m`}</div></div>
            <span class="tier-badge">${equipped ? '已装备' : have ? '已拥有' : '$' + n.price.toLocaleString()}</span>
          </div>
          <div class="item-desc">${n.gen === 0 ? '夜间完全依赖环境光，视野受限。'
            : `增亮 ${Math.round(n.gain * 100)}% · 有效识别距离 ${n.range} 米${n.gen === 4 ? ' · 热融合成像' : ''}`}</div>`;
        card.onclick = () => {
          if (!have) {
            if (SAVE.cash < n.price) { UI.toast && UI.toast('资金不足'); return; }
            SAVE.cash -= n.price;
            if (!SAVE.owned.nvgs) SAVE.owned.nvgs = ['nvg_none'];
            SAVE.owned.nvgs.push(n.id);
          }
          SAVE.loadout.nvg = n.id;
          persist();
          this.refreshWallet();
          this.buildLoadout(); this.buildArmory(); this.closePicker();
        };
        grid.appendChild(card);
      });
      this.el.picker.classList.remove('hidden');
      return;
    }

    this.el.pickerTitle.textContent = slot === 'primary' ? '选择主武器' : '选择副武器';
    list.forEach(w => {
      const r = resolveWeapon(w.id);
      const card = document.createElement('div');
      card.className = 'item-card';
      card.innerHTML = `
        <div class="item-head">
          <div><div class="item-name">${w.name}</div><div class="item-cat">${CAT[w.cat]}</div></div>
          <span class="tier-badge">T${w.tier}</span>
        </div>
        <div class="item-desc">${w.desc}</div>
        <div class="stat-bars">
          ${weaponStatBars(w).slice(0, 4).map(b => this.sb(b.label, b.val)).join('')}
        </div>`;
      card.onclick = () => {
        SAVE.loadout[slot] = w.id; persist();
        this.buildLoadout(); this.closePicker();
      };
      grid.appendChild(card);
    });
    this.el.picker.classList.remove('hidden');
  },

  closePicker() {
    this.el.picker.classList.add('hidden');
  },

  /* ---------------- 靶场：免费体验全部武器 ---------------- */
  buildRangeWeaponPicker() {
    const modal = document.getElementById('rangePicker');
    const grid = document.getElementById('rangeWeaponGrid');
    if (!modal || !grid) return;
    grid.innerHTML = WEAPONS.map(w => {
      const r = resolveWeapon(w.id);
      return `<div class="item-card" data-rw="${w.id}">
        <div class="item-head">
          <div><div class="item-name">${w.name}</div><div class="item-cat">${CAT[w.cat]} · T${w.tier}</div></div>
          <span class="tier-badge">免费</span>
        </div>
        <div class="item-desc">${w.desc}</div>
        <div class="stat-bars">
          ${weaponStatBars(w).slice(0, 4).map(bar => this.sb(bar.label, bar.val)).join('')}
        </div>
        <div class="ammo-pack-qty">伤害 ${r.finalDmg.toFixed(0)} · 射速 ${Math.round(r.finalRpm)} RPM</div>
      </div>`;
    }).join('');
    grid.querySelectorAll('[data-rw]').forEach(card => {
      card.addEventListener('click', () => {
        if (window.GAME && GAME.testMap) GAME.setRangeWeapon(card.dataset.rw);
        this.closeRangeWeaponPicker();
      });
    });
    const close = document.getElementById('rangePickerClose');
    if (close && !close.dataset.bound) {
      close.dataset.bound = '1';
      close.addEventListener('click', () => this.closeRangeWeaponPicker());
    }
  },

  openRangeWeaponPicker() {
    // 每次打开时刷新文案（靶场 / 载具体验场不同）
    const tip = document.getElementById('rangeModalTip');
    const title = document.querySelector('#rangePicker .range-modal-head h2');
    const pad = !!(window.GAME && GAME.isPad);
    if (tip) tip.textContent = pad
      ? `全部 ${WEAPONS.length} 把武器免费试用，无限弹药。仅限载具体验场，不会带入其他战区，也不会写入存档。改装请到左边的改装枪械台。`
      : `全部 ${WEAPONS.length} 把武器免费试用，无限弹药。仅限本张靶场地图，不会带入其他战区，也不会写入存档。`;
    if (title) title.textContent = pad ? '载具体验场 · 选择体验武器' : '靶场 · 选择体验武器';
    document.getElementById('rangePicker').classList.remove('hidden');
    if (window.GAME) GAME.openRangePicker();
  },
  closeRangeWeaponPicker() {
    document.getElementById('rangePicker').classList.add('hidden');
    if (window.GAME) GAME.closeRangePicker();
  },

  /* ---------------- 皮肤装配（L 键） ---------------- */
  buildSkinPicker() {
    const grid = document.getElementById('skinPickerGrid');
    if (!grid) return;
    const owned = SAVE.owned.skins || ['skin_default'];
    grid.innerHTML = SKINS.map(s => {
      const has = owned.includes(s.id);
      const on = SAVE.loadout.skin === s.id;
      const target = WEAPONS.find(x => x.id === s.weapon);
      const [cMain, cSub, cGlow, cAccent] = s.palette;
      return `<div class="item-card skin-card ${has ? 'owned' : ''} ${on ? 'on' : ''}" data-skin="${s.id}">
        <div class="skin-preview" style="--skin-main:#${cMain.toString(16).padStart(6,'0')};--skin-sub:#${cSub.toString(16).padStart(6,'0')};--skin-glow:#${cGlow.toString(16).padStart(6,'0')};--skin-accent:#${cAccent.toString(16).padStart(6,'0')}">
          <div class="skin-glow-bar"></div><div class="skin-core"></div><div class="skin-ring"></div>
        </div>
        <div class="item-head">
          <div><div class="item-name">${s.name}</div><div class="item-cat">${target ? target.name : '通用'}</div></div>
          <span class="tier-badge">${on ? '使用中' : (has ? '已拥有' : '未购买')}</span>
        </div>
        <div class="item-desc">${s.desc}</div>
        <div class="item-foot">${has ? `<button class="btn-equip ${on ? 'on' : ''}">${on ? '使用中' : '装配'}</button>` : `<span class="price">$${s.price.toLocaleString()}</span><span class="skin-hint">军械库购买</span>`}</div>
      </div>`;
    }).join('');
    grid.querySelectorAll('[data-skin]').forEach(card => {
      const btn = card.querySelector('.btn-equip');
      if (!btn) return;
      btn.onclick = () => {
        SAVE.loadout.skin = card.dataset.skin;
        persist();
        this.buildSkinPicker(); this.buildArmory();
        if (window.GAME && GAME.running) GAME.refreshSkin();
      };
    });
    const close = document.getElementById('skinPickerClose');
    if (close) close.onclick = () => this.closeSkinPicker();
  },

  openSkinPicker() {
    const modal = document.getElementById('skinPicker');
    if (!modal) return;
    this.buildSkinPicker();
    modal.classList.remove('hidden');
    if (window.GAME && GAME.running && !window.GAME.paused) {
      window.GAME.paused = true;
      window.GAME.mouseDown = false;
      window.GAME.rmb = false;
      if (document.pointerLockElement) document.exitPointerLock();
    }
  },
  closeSkinPicker() {
    const modal = document.getElementById('skinPicker');
    if (modal) modal.classList.add('hidden');
    if (window.GAME && GAME.running && window.GAME.paused) window.GAME.paused = false;
  },

  /* ---------------- 载具体验场：改枪桌（全部配件免费 · 临时） ---------------- */
  bindPadModPicker() {
    const close = document.getElementById('padModClose');
    if (close) close.onclick = () => this.closePadModPicker();
    const equip = document.getElementById('padModEquip');
    if (equip) equip.onclick = () => this.equipPadModWeapon();
  },

  buildPadModPicker() {
    const modal = document.getElementById('padModPicker');
    if (!modal) return;
    if (!this.padModWeapon || !WEAPONS.find(w => w.id === this.padModWeapon)) {
      this.padModWeapon = (window.GAME && GAME.trialWeapon) || 'ar_m7';
    }
    const wid = this.padModWeapon;

    // 武器选择 chips（全部 25 把，不限拥有）
    const chips = document.getElementById('padModGunChips');
    if (chips) {
      chips.innerHTML = WEAPONS.map(w =>
        `<button class="gun-chip ${w.id === wid ? 'active' : ''}" data-wid="${w.id}">${w.name}</button>`
      ).join('');
      chips.querySelectorAll('[data-wid]').forEach(b => {
        b.onclick = () => {
          this.padModWeapon = b.dataset.wid;
          this.buildPadModPicker();
        };
      });
    }

    // 槽位 + 配件（全部免费）
    const wrap = document.getElementById('padModSlots');
    if (wrap) {
      const cur = (window.GAME && GAME.trialMods && GAME.trialMods[wid]) || {};
      const slots = [...new Set(ATTACHMENTS.map(a => a.slot))];
      wrap.innerHTML = slots.map(slot => {
        const opts = ATTACHMENTS.filter(a => a.slot === slot && (!a.weapon || a.weapon === wid));
        const curObj = ATTACHMENTS.find(a => a.id === cur[slot]);
        return `<div class="mod-slot">
          <div class="mod-slot-head">
            <span><b>${slot}</b> 位</span>
            <span class="mod-current">${curObj ? '已装：' + curObj.name : '空'}</span>
          </div>
          <div class="mod-opts">
            <div class="mod-opt ${!cur[slot] ? 'on' : ''}" data-att="">
              <div class="mod-opt-top"><span class="mod-opt-name">不使用</span><span class="mod-opt-cost owned">—</span></div>
              <div class="mod-opt-desc">保持该位置空置</div>
            </div>
            ${opts.map(a => `<div class="mod-opt ${cur[slot] === a.id ? 'on' : ''}" data-att="${a.id}">
              <div class="mod-opt-top"><span class="mod-opt-name">${a.name}</span><span class="mod-opt-cost owned">免费</span></div>
              <div class="mod-opt-desc">${a.desc}</div>
            </div>`).join('')}
          </div>
        </div>`;
      }).join('');
      wrap.querySelectorAll('[data-att]').forEach(el => {
        el.onclick = () => {
          const slot = el.closest('.mod-slot').querySelector('.mod-slot-head b').textContent;
          if (window.GAME) GAME.setTrialMod(wid, slot, el.dataset.att || null);
          this.buildPadModPicker();
        };
      });
    }

    // 实时数值
    const stats = document.getElementById('padModStats');
    if (stats) {
      const r = resolveWeapon(wid);
      const w = WEAPONS.find(x => x.id === wid);
      if (r) {
        stats.innerHTML = `
          <div class="pad-stat"><span>伤害</span><b>${r.finalDmg.toFixed(1)}</b></div>
          <div class="pad-stat"><span>DPS</span><b>${Math.round(r.finalDmg * r.finalRpm / 60)}</b></div>
          <div class="pad-stat"><span>射速</span><b>${Math.round(r.finalRpm)} RPM</b></div>
          <div class="pad-stat"><span>弹匣</span><b>${r.finalMag} 发</b></div>
          <div class="pad-stat"><span>射程</span><b>${Math.round(r.finalRange)} m</b></div>
          <div class="pad-stat"><span>开镜</span><b>${r.finalZoom.toFixed(2)}×</b></div>
          <div class="pad-stat"><span>穿透</span><b>${r.finalPierce} 层</b></div>
          <div class="pad-stat"><span>散布</span><b>${(r.finalSpread * 1000).toFixed(1)} ‰</b></div>`;
      }
    }
    const who = document.getElementById('padModWeaponName');
    if (who) {
      const w = WEAPONS.find(x => x.id === wid);
      who.textContent = w ? w.name : '';
    }
  },

  openPadModPicker() {
    const modal = document.getElementById('padModPicker');
    if (!modal) return;
    this.buildPadModPicker();
    modal.classList.remove('hidden');
    if (window.GAME) GAME.openPadModPicker();
  },
  closePadModPicker() {
    const modal = document.getElementById('padModPicker');
    if (modal) modal.classList.add('hidden');
    if (window.GAME) GAME.closePadModPicker();
  },

  /** 把当前改装好的武器拿到手上 */
  equipPadModWeapon() {
    const wid = this.padModWeapon;
    if (!wid || !window.GAME) return;
    GAME.setRangeWeapon(wid);
    this.closePadModPicker();
  },

  /* ---------------- 改装 ---------------- */
  buildGunSelector() {
    const wrap = this.el.gunSelector;
    wrap.innerHTML = '';
    WEAPONS.forEach(w => {
      const owned = SAVE.owned.weapons.includes(w.id);
      const b = document.createElement('button');
      b.className = 'gun-chip' + (this.currentGun === w.id ? ' active' : '') + (owned ? '' : ' locked');
      b.textContent = w.name;
      b.onclick = () => {
        if (!owned) return;
        this.currentGun = w.id;
        this.buildGunSelector();
        this.buildModsPanel();
        this.updateGunStats();
        Preview.show(w.id);
      };
      wrap.appendChild(b);
    });
  },

  buildModsPanel() {
    const w = WEAPONS.find(x => x.id === this.currentGun);
    const curMods = getMods(w.id);
    // 清掉老存档里不属于这把枪的专属配件
    Object.keys(curMods).forEach(k => {
      const a = ATTACHMENTS.find(x => x.id === curMods[k]);
      if (a && a.weapon && a.weapon !== w.id) { delete curMods[k]; persist(); }
    });
    const slots = [...new Set(ATTACHMENTS.map(a => a.slot))];
    const wrap = this.el.modsRight;
    wrap.innerHTML = '';

    slots.forEach(slot => {
      const opts = ATTACHMENTS.filter(a => a.slot === slot && (!a.weapon || a.weapon === w.id));
      const cur = curMods[slot];
      const curObj = ATTACHMENTS.find(a => a.id === cur);
      const div = document.createElement('div');
      div.className = 'mod-slot';
      div.innerHTML = `
        <div class="mod-slot-head">
          <span><b>${slot}</b> 位</span>
          <span class="mod-current">${curObj ? '已装：' + curObj.name : '空'}</span>
        </div>
        <div class="mod-opts"></div>`;
      const optsWrap = div.querySelector('.mod-opts');

      // 空槽选项
      const empty = document.createElement('div');
      empty.className = 'mod-opt' + (!cur ? ' on' : '');
      empty.innerHTML = `<div class="mod-opt-top"><span class="mod-opt-name">不使用</span><span class="mod-opt-cost owned">—</span></div>
        <div class="mod-opt-desc">保持该位置空置</div>`;
      empty.onclick = () => {
        if (curMods[slot]) delete curMods[slot];
        SAVE.mods[w.id] = curMods; persist();
        this.buildModsPanel(); this.updateGunStats(); Preview.show(this.currentGun);
      };
      optsWrap.appendChild(empty);

      opts.forEach(a => {
        const purchased = SAVE.attachments.includes(a.id + '@' + w.id) || SAVE.attachments.includes(a.id);
        const o = document.createElement('div');
        o.className = 'mod-opt' + (cur === a.id ? ' on' : '');
        const costLabel = purchased ? '已拥有' : '$' + a.price;
        o.innerHTML = `
          <div class="mod-opt-top">
            <span class="mod-opt-name">${a.name}</span>
            <span class="mod-opt-cost ${purchased ? 'owned' : ''}">${costLabel}</span>
          </div>
          <div class="mod-opt-desc">${a.desc}</div>`;
        o.onclick = () => {
          // 实时校验是否已拥有（purchased 是渲染时的快照，节点重建后可能过期）
          const ownedNow = SAVE.attachments.includes(a.id + '@' + w.id) || SAVE.attachments.includes(a.id);
          if (!ownedNow) {
            if (SAVE.cash < a.price) { this.flash(o); return; }
            SAVE.cash -= a.price;
            SAVE.attachments.push(a.id);
            this.refreshWallet();
          }
          curMods[slot] = a.id;
          SAVE.mods[w.id] = curMods;
          persist();
          this.buildModsPanel(); this.updateGunStats(); Preview.show(this.currentGun);
          // 同步商店（如果当前装备的枪受影响）
          if (SAVE.loadout.primary === w.id || SAVE.loadout.secondary === w.id) this.buildLoadout();
        };
        optsWrap.appendChild(o);
      });
      wrap.appendChild(div);
    });
  },

  updateGunStats() {
    const w = WEAPONS.find(x => x.id === this.currentGun);
    const r = resolveWeapon(this.currentGun);
    const rows = [
      ['单发伤害', r.finalDmg.toFixed(1) + (w.pellets > 1 ? ` ×${w.pellets}` : '')],
      ['理论 DPS', Math.round(r.finalDmg * (w.pellets > 1 ? w.pellets * 0.62 : 1) * r.finalRpm / 60)],
      ['射速', Math.round(r.finalRpm) + ' rpm'],
      ['弹匣容量', r.finalMag + ' 发'],
      ['换弹时间', r.finalReload.toFixed(2) + ' s'],
      ['有效射程', Math.round(r.finalRange) + ' m'],
      ['散布', (r.finalSpread * 1000).toFixed(1) + ' ‰'],
      ['开镜倍率', r.finalZoom.toFixed(2) + ' ×'],
      ['后坐力', (w.recoil * r.recoilMul).toFixed(2)],
      ['穿透', r.finalPierce + ' 层'],
      ['弹药种类', AMMO_LABEL[weaponAmmoType(w)]],
      ['弹药等级', ammoTier(SAVE.ammoTier).name],
      ['当前瞄具', r.opticName],
    ];
    if (w.spinup) rows.push(['枪管预热', `${w.spinup}s · ${w.minRpm}→${w.rpm} RPM`]);
    if (w.volley) rows.push(['单次齐射', `${w.volley} 枚火箭`]);
    if (w.explode) rows.push(['爆炸半径', `${w.explode} m`]);
    this.el.gunStats.innerHTML = rows.map(([k, v]) =>
      `<div class="mini-stat" style="font-size:11.5px"><span>${k}</span><b>${v}</b></div>`).join('') +
      `<div style="font-size:10.5px;color:#5c6874;margin-top:4px;border-top:1px solid #2a343d;padding-top:7px">
        ${modList(this.currentGun).length} 个改装件已安装</div>`;
  },

  buildSkills() {
    const wrap = document.getElementById('skillList');
    wrap.innerHTML = SKILLS.map(s => `
      <div class="skill-card">
        <span class="skill-key">${s.key}</span>
        <h3>${s.name}</h3>
        <p>${s.desc}</p>
        <div class="skill-cd">冷却 ${s.cd} 秒</div>
      </div>`).join('');
  },

  /* ---------------- 战斗内 HUD 同步 ---------------- */
  syncHUD(p) {
    document.getElementById('hpFill').style.width = Math.max(0, p.hp / p.maxHp * 100) + '%';
    document.getElementById('hpText').textContent = Math.ceil(Math.max(0, p.hp));
    document.getElementById('armorFill').style.width = (p.armorDR * 100) + '%';
    document.getElementById('armorText').textContent = Math.round(p.armorDR * 100) + '%';
    document.getElementById('helmetFill').style.width = Math.round((p.helmetDR || 0) * 100) + '%';
    document.getElementById('helmetText').textContent = Math.round((p.helmetDR || 0) * 100) + '%';
    document.getElementById('foodFill').style.width = Math.max(0, p.food) + '%';
    document.getElementById('foodText').textContent = Math.ceil(Math.max(0, p.food));
    document.getElementById('hudCash').textContent = Math.round(p.cash).toLocaleString();

    document.getElementById('hpFill').parentElement.classList.toggle('low', p.hp / p.maxHp < 0.3);
    document.getElementById('foodFill').parentElement.classList.toggle('low', p.food < 25);
  },
};
