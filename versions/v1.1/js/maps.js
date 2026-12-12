/* ===================================================================
   GUNFORCE — 地图系统（6 张独立地图）
   每张地图包含：地形/地面、建筑掩体、道具、光照、出生点、机器人出生点
   =================================================================== */

const MAPS = [
  {
    id: 'dustyard', name: '黄沙废站', brief: '沙漠中的废弃补给站，长距对枪与侧翼通道',
    sky: 0xdfc9a3, fog: 0xd8c3a0, fogNear: 40, fogFar: 175,
    ground: 0xc2a678, ground2: 0xb29568, size: 96,
    ambient: 0.62, sunColor: 0xfff0d0, sunInt: 0.85, sunPos: [50, 90, 30],
    assets: 'dust', weather: 'dust'
  },
  {
    id: 'rustworks', name: '锈铁工场', brief: '密集厂房与管道，室内近战绞肉机',
    sky: 0x33383d, fog: 0x2b3034, fogNear: 25, fogFar: 120,
    ground: 0x54585c, ground2: 0x46494d, size: 86,
    ambient: 0.5, sunColor: 0xffd9a0, sunInt: 0.5, sunPos: [-40, 70, 20],
    assets: 'rust', weather: 'sparks'
  },
  {
    id: 'snowline', name: '雪线哨所', brief: '雪山军事哨所，低视野中距离交火',
    sky: 0xc8d8e8, fog: 0xcddae6, fogNear: 20, fogFar: 130,
    ground: 0xe8eef4, ground2: 0xd8e2ec, size: 92,
    ambient: 0.78, sunColor: 0xdce8ff, sunInt: 0.55, sunPos: [20, 80, -40],
    assets: 'snow', weather: 'snow'
  },
  {
    id: 'neonport', name: '霓虹码头', brief: '深夜集装箱码头，霓虹与阴影交错',
    sky: 0x0d1420, fog: 0x101a28, fogNear: 30, fogFar: 140,
    ground: 0x2a2e36, ground2: 0x232730, size: 90,
    ambient: 0.45, sunColor: 0x88aaff, sunInt: 0.35, sunPos: [-30, 60, -30],
    assets: 'neon', weather: 'rain'
  },
  {
    id: 'jungle', name: '丛林营地', brief: '热带密林中的叛军营地，植被掩护',
    sky: 0xc4d8b0, fog: 0xbdd2a8, fogNear: 18, fogFar: 105,
    ground: 0x6a8446, ground2: 0x5c7639, size: 94,
    ambient: 0.6, sunColor: 0xfff4cc, sunInt: 0.8, sunPos: [35, 85, -25],
    assets: 'jungle', weather: 'leaves'
  },
  {
    id: 'metro', name: '地下铁站', brief: '废弃地铁换乘站，狭窄通道与列车掩体',
    sky: 0x1a1c1f, fog: 0x181a1d, fogNear: 16, fogFar: 95,
    ground: 0x4c4e52, ground2: 0x3f4145, size: 80,
    ambient: 0.42, sunColor: 0xffe8b0, sunInt: 0.42, sunPos: [0, 50, 10],
    assets: 'metro', weather: 'dust'
  },
  {
    id: 'range', name: '战术靶场', brief: '15/20/25/30/40/50/60 米标准靶位，无限弹药训练场',
    sky: 0x9fc2d8, fog: 0xb9d0dc, fogNear: 60, fogFar: 260,
    ground: 0x9aa39a, ground2: 0x8e978e, size: 150,
    ambient: 0.82, sunColor: 0xfff6e0, sunInt: 0.75, sunPos: [30, 90, 40],
    assets: 'range', weather: 'none'
  },
  {
    id: 'vehiclepad', name: '载具体验场', brief: '六种载具自由试驾，武装直升机 / 战斗机 / 坦克 可发射导弹',
    sky: 0x8fb4cf, fog: 0xa8c4d4, fogNear: 70, fogFar: 340,
    ground: 0x7f8a78, ground2: 0x74806d, size: 220,
    ambient: 0.8, sunColor: 0xfff4dc, sunInt: 0.8, sunPos: [45, 100, 30],
    assets: 'pad', weather: 'none', noBots: true, noCover: true
  },
];

/* 待生成的地图构建结果（碰撞体 + 视觉） */
const MAP_BUILDERS = {};

/* 通用工具：创建一个带碰撞的方块 */
function solid(obstacles, w, h, d, color, x, y, z, opts = {}) {
  const m = box(w, h, d, color, x, y + h / 2, z, opts);
  obstacles.push({ minX: x - w / 2, maxX: x + w / 2, minY: y, maxY: y + h, minZ: z - d / 2, maxZ: z + d / 2 });
  return m;
}

function rand(min, max) { return min + Math.random() * (max - min); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

/* ===================================================================
   出生区掩体：每张地图风格一致的入口结构
   =================================================================== */
function buildSpawnCover(g, obs, m) {
  const S = m.size;
  const half = S / 2;
  const zNear = half - 8;      // 玩家出生线
  const c = m.assets;

  const palettes = {
    dust: { a: 0xa8895f, b: 0x8a6b45, metal: 0x6b6a60 },
    rust: { a: 0x4c5257, b: 0x7a4a35, metal: 0x8a5a3b },
    snow: { a: 0xe4ecf3, b: 0x6f7a86, metal: 0x6b5340 },
    neon: { a: 0x2f353d, b: 0x3a404a, metal: 0x8b3a2e },
    jungle: { a: 0x6b5334, b: 0x4a6b3a, metal: 0x8a7038 },
    metro: { a: 0x5a5d62, b: 0x45484d, metal: 0x4a4e53 },
    range: { a: 0x9aa39a, b: 0x6f786f, metal: 0x4a5055 },
    pad: { a: 0x8a9384, b: 0x6a7264, metal: 0x4a5055 },
  };
  const p = palettes[c] || palettes.dust;

  // 左右两侧的对称掩体墙，形成"入口走廊"（高度控制在视线之下）
  [-1, 1].forEach(side => {
    const x = side * 11;
    g.add(solid(obs, 7, 2.6, 3.2, p.a, x, 0, zNear + 2));
    g.add(solid(obs, 7, 0.35, 3.4, p.b, x, 2.6, zNear + 2));
    // 前方错落的低掩体
    g.add(solid(obs, 4.5, 1.8, 4.5, p.b, x + side * 5, 0, zNear - 6));
  });

  // 中央：只放两侧的掩体柱，正中留出通道，保证出生视野开阔
  g.add(solid(obs, 3, 3.2, 3, p.b, -8.5, 0, zNear - 12));
  g.add(solid(obs, 3, 3.2, 3, p.b, 8.5, 0, zNear - 12));
  // 矮掩体错落在通道两侧
  g.add(solid(obs, 4, 1.4, 2.2, p.a, -13, 0, zNear - 20));
  g.add(solid(obs, 4, 1.4, 2.2, p.a, 13, 0, zNear - 20));

  // 顶部横梁（拱门感）—— 放在玩家身后，作为入口框，不挡前方视野
  g.add(solid(obs, 26, 1.2, 2.2, p.metal, 0, 5.4, zNear + 5));
  g.add(box(26.4, 0.3, 2.4, 0x2a2f34, 0, 6.6, zNear + 5));

  // 地面装饰：油桶 / 板条箱
  for (let i = 0; i < 6; i++) {
    const x = (i % 2 ? 1 : -1) * (13 + (i % 3) * 3);
    const z = zNear - 2 - i * 3.5;
    if (i % 2 === 0) {
      const b = cyl(0.55, 0.55, 1.5, i % 4 === 0 ? 0x7a4a2e : 0x4a5a3a, x, 0.75, z, 10);
      b.castShadow = true; g.add(b);
      obs.push({ minX: x - 0.6, maxX: x + 0.6, minY: 0, maxY: 1.5, minZ: z - 0.6, maxZ: z + 0.6 });
    } else {
      g.add(solid(obs, 1.8, 1.6, 1.8, p.metal, x, 0, z));
    }
  }
}

/* ===================================================================
   主构建函数
   =================================================================== */
function buildMap(mapData) {
  const group = new THREE.Group();
  const obstacles = [];
  const S = mapData.size;

  // ---------- 地面：方块拼贴的体素地砖 ----------
  const tile = 6;
  const n = Math.ceil(S / tile);
  const geo = new THREE.BoxGeometry(tile, 1, tile);
  const groundColors = [mapData.ground, mapData.ground2];

  // 用 InstancedMesh 提升性能
  const inst = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), n * n);
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const colorObj = new THREE.Color();
  let idx = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      dummy.position.set(-S / 2 + tile / 2 + i * tile, -0.5, -S / 2 + tile / 2 + j * tile);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      const base = new THREE.Color(groundColors[(i + j) % 2]);
      const v = 0.88 + Math.random() * 0.24;
      base.multiplyScalar(v);
      // 中心区域稍微提亮（出生点视野）
      inst.setColorAt(idx, colorObj.copy(base));
      idx++;
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  group.add(inst);

  // 外围高墙（防出界）
  const wallH = 14, wt = 4;
  const half = S / 2;
  const wallColor = mapData.ground2;
  const walls = [
    [S + wt * 2, wallH, wt, 0, 0, -half - wt / 2],
    [S + wt * 2, wallH, wt, 0, 0, half + wt / 2],
    [wt, wallH, S + wt * 2, -half - wt / 2, 0, 0],
    [wt, wallH, S + wt * 2, half + wt / 2, 0, 0],
  ];
  walls.forEach(([w, h, d, x, y, z]) => group.add(solid(obstacles, w, h, d, wallColor, x, y, z)));

  // ---------- 各地图差异化搭建 ----------
  const builder = MAP_BUILDERS[mapData.id];
  if (builder) builder(group, obstacles, mapData);

  // ---------- 出生区掩体 ----------
  // 靶场 / 载具场需要干净射界，不生成常规掩体
  if (mapData.id !== 'range' && mapData.id !== 'vehiclepad') buildSpawnCover(group, obstacles, mapData);
  // ---------- 光照 ----------
  const amb = new THREE.HemisphereLight(mapData.sky, mapData.ground, mapData.ambient);
  group.add(amb);
  const sun = new THREE.DirectionalLight(mapData.sunColor, mapData.sunInt);
  // 太阳跟随玩家，保证阴影范围始终覆盖视野
  const sunOffset = new THREE.Vector3(...mapData.sunPos).normalize().multiplyScalar(70);
  sun.userData.offset = sunOffset;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  // 收紧阴影相机范围，提升阴影精度
  sc.left = -52; sc.right = 52; sc.top = 52; sc.bottom = -52;
  sc.near = 1; sc.far = 200;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  group.add(sun);
  group.add(sun.target);

  // 霓虹地图额外点光源
  if (mapData.id === 'neonport') {
    const p1 = new THREE.PointLight(0xff3fa0, 2.2, 46, 2); p1.position.set(-24, 7, 20); group.add(p1);
    const p2 = new THREE.PointLight(0x35d8ff, 2.0, 46, 2); p2.position.set(26, 7, -18); group.add(p2);
    const p3 = new THREE.PointLight(0xffd166, 1.6, 40, 2); p3.position.set(0, 9, 0); group.add(p3);
  }
  if (mapData.id === 'metro') {
    const p1 = new THREE.PointLight(0xffd9a0, 1.5, 50, 2); p1.position.set(0, 6, 0); group.add(p1);
    const p2 = new THREE.PointLight(0x9ecbff, 1.2, 42, 2); p2.position.set(-22, 6, -20); group.add(p2);
    const p3 = new THREE.PointLight(0x9ecbff, 1.2, 42, 2); p3.position.set(22, 6, 20); group.add(p3);
  }
  if (mapData.id === 'rustworks') {
    const p1 = new THREE.PointLight(0xff8844, 2.0, 44, 2); p1.position.set(-18, 6, 12); group.add(p1);
    const p2 = new THREE.PointLight(0xffaa55, 1.6, 40, 2); p2.position.set(20, 6, -14); group.add(p2);
  }

  // ---------- 出生点 ----------
  // 玩家出生在地图入口处，正面朝向地图核心
  const spawn = new THREE.Vector3(0, 0, half - 8);
  const botSpawns = [
    new THREE.Vector3(0, 0, -half + 12),
    new THREE.Vector3(-half + 14, 0, -half + 14),
    new THREE.Vector3(half - 14, 0, -half + 14),
    new THREE.Vector3(-half + 14, 0, 4),
    new THREE.Vector3(half - 14, 0, -4),
    new THREE.Vector3(0, 0, -half + 30),
    new THREE.Vector3(-half * 0.5, 0, -half + 22),
    new THREE.Vector3(half * 0.5, 0, -half + 22),
    // 中场与近端刷新点，保证玩家不会干等
    new THREE.Vector3(-half * 0.55, 0, half * 0.28),
    new THREE.Vector3(half * 0.55, 0, half * 0.28),
    new THREE.Vector3(0, 0, half * 0.12),
    new THREE.Vector3(-half * 0.3, 0, -half * 0.15),
    new THREE.Vector3(half * 0.3, 0, -half * 0.15),
  ];

  return { group, obstacles, spawn, botSpawns, size: S };
}

/* ===================================================================
   地图 1：黄沙废站
   =================================================================== */
MAP_BUILDERS.dustyard = (g, obs, m) => {
  const sand = 0xbfa075, sandDark = 0x9c8158, rust = 0x8a5a3b, metal = 0x6b6a60;

  // 中央货柜堆
  g.add(solid(obs, 26, 4, 6, rust, 0, 0, 0));
  g.add(solid(obs, 6, 8, 6, 0x7a4a2e, -9, 0, 2));
  g.add(solid(obs, 6, 6.5, 6, 0x8d5b3c, 9, 0, 2));
  // 集装箱
  const contColors = [0x8b3a2e, 0x2e5c8b, 0x3a7a4a, 0x8a7a2e];
  const contPos = [[-26, -20, 0], [-26, -30, 0], [26, -20, 0], [26, -32, 0],
  [-14, -38, 0.4], [14, -38, 0], [-34, 8, 0], [34, 8, 0], [-34, 30, 0], [34, 30, 0]];
  contPos.forEach(([x, z, r], i) => {
    const c = contColors[i % 4];
    g.add(solid(obs, 12, 3.4, 5, c, x, 0, z));
    g.add(solid(obs, 12, 3.4, 5, c, x, 3.4, z));
    // 顶沿
    g.add(box(12.2, 0.2, 5.2, 0x333333, x, 6.9, z));
  });

  // 高塔（狙击位）
  g.add(solid(obs, 8, 9, 8, sandDark, -36, 0, -14));
  g.add(solid(obs, 9, 0.5, 9, metal, -36, 9, -14));
  g.add(box(8.6, 1, 0.4, metal, -36, 9.9, -18.2));
  g.add(solid(obs, 8, 9, 8, sandDark, 36, 0, -14));
  g.add(solid(obs, 9, 0.5, 9, metal, 36, 9, -14));

  // 低矮沙袋掩体
  for (let i = 0; i < 14; i++) {
    const x = rand(-38, 38), z = rand(-20, 34);
    if (Math.abs(x) < 16 && Math.abs(z) < 12) continue;
    const w = rand(4, 9);
    g.add(solid(obs, w, 1.5, 1.6, 0xa88b5e, x, 0, z));
    // 沙袋纹理
    for (let s = 0; s < w; s += 1.2) {
      g.add(box(1.0, 1.2, 1.7, 0xb89a6c, x - w / 2 + s + 0.5, 0.75, z));
    }
  }

  // 残破墙体（避开出生点正前方的通道）
  const wallsPos = [[-20, 20, 10, 4.5], [20, 24, 8, 5], [-17, 30, 12, 4], [-30, 40, 8, 6], [30, 40, 6, 5], [26, 14, 9, 4.2]];
  wallsPos.forEach(([x, z, w, h]) => {
    g.add(solid(obs, w, h, 0.8, 0xb0997a, x, 0, z));
    // 破口
    g.add(box(w * 0.4, h * 0.5, 0.85, 0x9a8467, x + w * 0.2, h * 0.75, z));
  });

  // 油桶点缀
  for (let i = 0; i < 8; i++) {
    const x = rand(-40, 40), z = rand(-40, 30);
    const b = cyl(0.55, 0.55, 1.5, i % 2 ? 0x7a4a2e : 0x4a5a3a, x, 0.75, z, 10);
    b.castShadow = true; g.add(b);
    obs.push({ minX: x - 0.6, maxX: x + 0.6, minY: 0, maxY: 1.5, minZ: z - 0.6, maxZ: z + 0.6 });
  }
};

/* ===================================================================
   地图 2：锈铁工场
   =================================================================== */
MAP_BUILDERS.rustworks = (g, obs, m) => {
  const steel = 0x4c5257, darkSteel = 0x35393d, rust = 0x7a4a35, orange = 0xb05a28;

  // 主厂房
  g.add(solid(obs, 40, 9, 3, darkSteel, 0, 0, -20));
  g.add(solid(obs, 3, 9, 30, darkSteel, -19, 0, -5));
  g.add(solid(obs, 3, 9, 30, darkSteel, 19, 0, -5));
  // 厂房顶部
  g.add(box(42, 0.6, 34, 0x2e3236, 0, 9.3, -6));
  // 厂房内部隔断
  g.add(solid(obs, 12, 5, 1.2, rust, -8, 0, -8));
  g.add(solid(obs, 10, 5, 1.2, rust, 9, 0, -14));
  g.add(solid(obs, 1.2, 5, 8, rust, 0, 0, -10));
  // 厂房入口柱
  g.add(solid(obs, 2, 9, 2, steel, -8, 0, 8));
  g.add(solid(obs, 2, 9, 2, steel, 8, 0, 8));

  // 管道桥
  for (let i = 0; i < 3; i++) {
    const p = cyl(0.5, 0.5, 60, 0x6b5240, 0, 5 + i * 0.1, -2 - i * 1.2, 8);
    p.rotation.z = Math.PI / 2; p.castShadow = true; g.add(p);
  }
  // 管道支架
  g.add(solid(obs, 1, 5.5, 1, steel, -14, 0, -3));
  g.add(solid(obs, 1, 5.5, 1, steel, 14, 0, -3));

  // 高炉
  const furnace = new THREE.Mesh(new THREE.CylinderGeometry(5, 6.5, 14, 14), mat(0x4a3a32));
  furnace.position.set(-30, 7, -30); furnace.castShadow = true; g.add(furnace);
  obs.push({ minX: -36, maxX: -24, minY: 0, maxY: 14, minZ: -36, maxZ: -24 });
  // 熔炉红光
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.1, 2, 14),
    new THREE.MeshBasicMaterial({ color: 0xff5522, transparent: true, opacity: 0.45 }));
  glow.position.set(-30, 8, -30); g.add(glow);

  const f2 = furnace.clone(); f2.position.set(30, 7, -30); g.add(f2);
  obs.push({ minX: 24, maxX: 36, minY: 0, maxY: 14, minZ: -36, maxZ: -24 });

  // 堆叠钢卷 / 钢板
  for (let i = 0; i < 10; i++) {
    const x = rand(-36, 36), z = rand(-2, 34);
    const w = rand(3, 7), h = rand(1.2, 2.6), d = rand(3, 6);
    g.add(solid(obs, w, h, d, i % 2 ? 0x5a5f63 : 0x6b4a3a, x, 0, z));
  }

  // 龙门架
  [-34, 34].forEach(x => {
    g.add(solid(obs, 1.4, 11, 1.4, orange, x, 0, 6));
    g.add(solid(obs, 1.4, 11, 1.4, orange, x, 0, -8));
    g.add(box(1.4, 1.2, 16, orange, x, 11.6, -1));
  });

  // 车斗 / 拖车
  g.add(solid(obs, 14, 2.6, 5, 0x4a6b3a, 0, 0, 22));
  g.add(solid(obs, 14, 1.6, 5, 0x3d5a30, 0, 2.6, 22));
  g.add(box(14.4, 0.3, 0.3, 0x2a2e31, 0, 4.6, 19.5));
};

/* ===================================================================
   地图 3：雪线哨所
   =================================================================== */
MAP_BUILDERS.snowline = (g, obs, m) => {
  const snow = 0xdfe9f2, rock = 0x6f7a86, wood = 0x6b5340, white = 0xe8eef4;

  // 木屋群
  const houses = [[-26, -22, 12, 7, 12], [24, -26, 10, 6, 10], [0, -34, 14, 7, 10], [-32, 12, 10, 6, 9], [32, 14, 10, 6, 9]];
  houses.forEach(([x, z, w, h, d], i) => {
    // 墙
    g.add(solid(obs, w, h, 0.8, wood, x, 0, z - d / 2));
    g.add(solid(obs, w, h, 0.8, wood, x, 0, z + d / 2));
    g.add(solid(obs, 0.8, h, d, wood, x - w / 2, 0, z));
    g.add(solid(obs, 0.8, h, d, wood, x + w / 2, 0, z));
    // 屋顶
    const roof = box(w + 1.6, 0.7, d + 1.6, white, x, h + 0.35, z);
    g.add(roof);
    g.add(box(w * 0.8, 0.6, d * 0.8, 0xc8d4de, x, h + 1.1, z));
    // 门洞开在朝向中央的一侧
    const doorZ = z + (z < 0 ? d / 2 : -d / 2);
    g.add(box(2, 3.4, 1.1, 0x2a2a2a, x, 1.7, doorZ));
  });

  // 瞭望塔
  g.add(solid(obs, 2, 12, 2, wood, -18, 0, 0));
  g.add(solid(obs, 2, 12, 2, wood, -12, 0, 0));
  g.add(solid(obs, 2, 12, 2, wood, -18, 0, -6));
  g.add(solid(obs, 2, 12, 2, wood, -12, 0, -6));
  g.add(solid(obs, 8, 0.6, 8, wood, -15, 12, -3));
  g.add(box(8, 1.2, 0.4, 0xa89078, -15, 12.9, -7));
  g.add(box(0.4, 1.2, 8, 0xa89078, -19, 12.9, -3));
  g.add(box(0.4, 1.2, 8, 0xa89078, -11, 12.9, -3));

  // 岩石
  for (let i = 0; i < 18; i++) {
    const x = rand(-40, 40), z = rand(-14, 36);
    const w = rand(2, 6), h = rand(1.5, 4), d = rand(2, 6);
    if (Math.abs(x) < 8 && z > 20) continue;
    g.add(solid(obs, w, h, d, i % 3 ? rock : 0x5f6a76, x, 0, z));
    // 雪帽
    g.add(box(w * 0.9, 0.4, d * 0.9, 0xf0f6fa, x, h + 0.2, z));
  }

  // 松树
  for (let i = 0; i < 22; i++) {
    const x = rand(-44, 44), z = rand(-40, 40);
    if (Math.abs(x) < 20 && Math.abs(z) < 20) continue;
    const hh = rand(4, 8);
    g.add(solid(obs, 0.8, hh * 0.35, 0.8, 0x4a3b2a, x, 0, z));
    for (let l = 0; l < 3; l++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2 - l * 0.55, 2.6, 7), mat(l === 0 ? 0x2f5a3a : 0x366a44));
      cone.position.set(x, hh * 0.35 + 1.2 + l * 1.5, z);
      cone.castShadow = true; g.add(cone);
    }
    // 顶部积雪
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.2, 7), mat(0xeef6fb));
    cap.position.set(x, hh * 0.35 + 1.2 + 3 * 1.5 - 0.2, z);
    g.add(cap);
  }

  // 雪堆掩体
  for (let i = 0; i < 12; i++) {
    const x = rand(-36, 36), z = rand(-6, 34);
    if (Math.abs(x) < 10 && z > 24) continue;
    g.add(solid(obs, rand(4, 8), rand(0.8, 1.6), rand(2, 3), 0xf2f8fc, x, 0, z));
  }
};

/* ===================================================================
   地图 4：霓虹码头
   =================================================================== */
MAP_BUILDERS.neonport = (g, obs, m) => {
  const steel = 0x3a404a, dark = 0x262b33;
  const neonColors = [0xff3fa0, 0x35d8ff, 0xffd166, 0x9b6bff];

  // 集装箱阵列
  const layout = [
    [-26, -24, 12, 3], [-26, -16, 12, 3], [-14, -30, 12, 3],
    [26, -22, 12, 3], [26, -14, 12, 3], [14, -30, 12, 3],
    [-34, 6, 6, 12], [34, 6, 6, 12],
    [-8, -6, 12, 3], [8, -6, 12, 3],
    [-20, 20, 12, 3], [20, 20, 12, 3],
    [0, -20, 12, 3],
  ];
  layout.forEach(([x, z, w, d], i) => {
    const c = [0x8b3a2e, 0x2e5c8b, 0x3a7a4a, 0x8a7a2e][i % 4];
    const layers = 1 + (i % 2);
    for (let l = 0; l < layers; l++) g.add(solid(obs, w, 3.2, d, c, x, l * 3.2, z));
    // 霓虹边条
    const nc = neonColors[i % 4];
    const strip = box(w + 0.1, 0.12, d + 0.1,
      nc, x, layers * 3.2 + 0.06, z, { emissive: nc });
    strip.material = new THREE.MeshBasicMaterial({ color: nc });
    g.add(strip);
  });

  // 起重吊机
  g.add(solid(obs, 2.5, 26, 2.5, 0xb05a28, -38, 0, -34));
  g.add(solid(obs, 2.5, 26, 2.5, 0xb05a28, -38, 0, -20));
  g.add(box(3, 2, 18, 0xb05a28, -38, 26, -27));
  g.add(box(26, 1.6, 2, 0xb05a28, -28, 26, -27));

  // 仓库
  g.add(solid(obs, 30, 10, 3, dark, 26, 0, 36));
  g.add(solid(obs, 3, 10, 14, dark, 11, 0, 30));
  g.add(solid(obs, 3, 10, 14, dark, 41, 0, 30));
  g.add(box(34, 0.7, 18, 0x1c2026, 26, 10.4, 28));
  // 仓库霓虹招牌
  const sign = box(12, 1.6, 0.3, 0xff3fa0, 26, 7, 26.6);
  sign.material = new THREE.MeshBasicMaterial({ color: 0xff3fa0 });
  g.add(sign);

  // 货箱
  for (let i = 0; i < 14; i++) {
    const x = rand(-38, 38), z = rand(-34, 32);
    if (Math.abs(x) < 14 && Math.abs(z) < 10) continue;
    g.add(solid(obs, rand(1.6, 2.4), rand(1.4, 2.2), rand(1.6, 2.4), 0x6b5340, x, 0, z));
  }

  // 地面霓虹线条（灯带）
  for (let i = 0; i < 5; i++) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(70, 0.06, 0.4),
      new THREE.MeshBasicMaterial({ color: neonColors[i % 4], transparent: true, opacity: 0.65 }));
    line.position.set(0, 0.04, -22 + i * 11);
    g.add(line);
  }
};

/* ===================================================================
   地图 5：丛林营地
   =================================================================== */
MAP_BUILDERS.jungle = (g, obs, m) => {
  const wood = 0x6b5334, leaf = 0x3e7a3a, leaf2 = 0x4f8f42, dirt = 0x8a6b45;

  // 营地木屋
  const huts = [[-24, -20, 10, 5], [22, -24, 10, 5], [0, -36, 14, 6]];
  huts.forEach(([x, z, w, h]) => {
    g.add(solid(obs, w, h, 0.7, wood, x, 0, z - 4));
    g.add(solid(obs, w, h, 0.7, wood, x, 0, z + 4));
    g.add(solid(obs, 0.7, h, 8, wood, x - w / 2, 0, z));
    g.add(solid(obs, 0.7, h, 8, wood, x + w / 2, 0, z));
    // 茅草顶
    const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.85, 4, 4), mat(0x8a7038));
    roof.position.set(x, h + 1.8, z); roof.rotation.y = Math.PI / 4; roof.castShadow = true;
    g.add(roof);
    // 门洞
    g.add(box(2.2, 3.2, 0.9, 0x1a1a1a, x, 1.6, z + 4));
  });

  // 竹制瞭望台
  g.add(solid(obs, 1, 10, 1, 0x9a8a5a, -18, 0, 4));
  g.add(solid(obs, 1, 10, 1, 0x9a8a5a, -13, 0, 4));
  g.add(solid(obs, 1, 10, 1, 0x9a8a5a, -18, 0, -1));
  g.add(solid(obs, 1, 10, 1, 0x9a8a5a, -13, 0, -1));
  g.add(solid(obs, 6, 0.5, 6, 0x8a7a4a, -15.5, 10, 1.5));
  g.add(box(6, 1.2, 0.3, 0x7a6a3a, -15.5, 10.9, -1.4));
  g.add(box(0.3, 1.2, 6, 0x7a6a3a, -18.4, 10.9, 1.5));

  // 大树
  for (let i = 0; i < 26; i++) {
    const x = rand(-44, 44), z = rand(-42, 40);
    if (Math.abs(x) < 18 && Math.abs(z) < 18) continue;
    const hh = rand(6, 11);
    g.add(solid(obs, 1.2, hh, 1.2, 0x5a4326, x, 0, z));
    const crown = new THREE.Mesh(new THREE.SphereGeometry(rand(2.6, 4), 7, 6),
      mat(i % 3 === 0 ? leaf2 : leaf));
    crown.position.set(x, hh + 1.2, z);
    crown.scale.y = 0.85;
    crown.castShadow = true;
    g.add(crown);
  }

  // 灌木
  for (let i = 0; i < 30; i++) {
    const x = rand(-42, 42), z = rand(-42, 42);
    if (Math.abs(x) < 6 && z > 26) continue;
    const bush = new THREE.Mesh(new THREE.SphereGeometry(rand(1, 2), 6, 5), mat(0x35682f));
    bush.position.set(x, rand(0.6, 1.1), z);
    bush.castShadow = true;
    g.add(bush);
  }

  // 木箱与沙袋
  for (let i = 0; i < 12; i++) {
    const x = rand(-30, 30), z = rand(-14, 32);
    g.add(solid(obs, rand(1.6, 2.4), rand(1.4, 2), rand(1.6, 2.4), wood, x, 0, z));
  }

  // 篝火
  const fire = new THREE.PointLight(0xff8844, 2.0, 26, 2);
  fire.position.set(0, 2, 6); g.add(fire);
  const logs = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.4, 8), mat(0x3a2e1e));
  logs.position.set(0, 0.2, 6); g.add(logs);
};

/* ===================================================================
   地图 6：地下铁站
   =================================================================== */
MAP_BUILDERS.metro = (g, obs, m) => {
  const conc = 0x5a5d62, darkConc = 0x45484d, tile = 0x7a7e84, steel = 0x4a4e53;

  // 站台地面抬高
  g.add(solid(obs, 70, 0.7, 12, tile, 0, 0, -18));
  g.add(solid(obs, 70, 0.7, 12, tile, 0, 0, 18));
  // 轨道沟（视觉）
  const track = new THREE.Mesh(new THREE.BoxGeometry(76, 0.5, 14), mat(0x24262a));
  track.position.set(0, -0.1, 0); g.add(track);
  // 铁轨
  [-4, 4].forEach(x => {
    const r = box(74, 0.2, 0.3, 0x8a8d92, 0, 0.22, x);
    g.add(r);
  });

  // 立柱
  for (let i = -3; i <= 3; i++) {
    [-26, 26].forEach(z => {
      g.add(solid(obs, 1.6, 8, 1.6, conc, i * 10, 0, z));
      g.add(box(2.4, 0.3, 2.4, darkConc, i * 10, 8, z));
    });
  }

  // 列车车厢（中央掩体）
  const carColors = [0x8a2e2e, 0x2e5c8a, 0x8a7a2e];
  [[-22, 0], [14, 0]].forEach(([z, _], i) => {
    const x = i === 0 ? -10 : 12;
    g.add(solid(obs, 24, 3.6, 5, carColors[i], x, 0.7, -22 + i * 44));
    // 车窗
    for (let win = -10; win < 11; win += 3.4) {
      const wm = box(2.2, 1.1, 5.1, 0x1a2028, x + win, 2.3, -22 + i * 44);
      g.add(wm);
    }
    g.add(box(24.2, 0.4, 5.2, 0x33373c, x, 4.3, -22 + i * 44));
  });

  // 闸机通道
  g.add(solid(obs, 1.2, 1.2, 6, steel, -12, 0, 26));
  g.add(solid(obs, 1.2, 1.2, 6, steel, -6, 0, 26));
  g.add(solid(obs, 12, 2, 1, steel, -9, 0, 33));

  // 售票亭
  g.add(solid(obs, 6, 3.4, 5, darkConc, 20, 0, 26));
  g.add(box(6.4, 0.4, 5.4, 0x9aa0a6, 20, 3.6, 26));

  // 长椅 / 箱子
  for (let i = 0; i < 10; i++) {
    const x = rand(-32, 32), z = pick([-18, 18]);
    g.add(solid(obs, rand(2.5, 4), 1.1, 1.2, 0x6b5340, x, 0.7, z));
  }

  // 隧道口
  g.add(solid(obs, 14, 6, 2, darkConc, 0, 0, -36));
  g.add(solid(obs, 14, 6, 2, darkConc, 0, 0, 36));
  g.add(box(8, 4, 2.2, 0x0a0b0d, 0, 2, -35.4));

  // 顶灯
  for (let i = -2; i <= 2; i++) {
    const lamp = box(6, 0.25, 1.2, 0xfff4d0, i * 14, 7.8, 0);
    lamp.material = new THREE.MeshBasicMaterial({ color: 0xfff4d0 });
    g.add(lamp);
  }
};

/* ===================================================================
   地图 7：战术靶场（无限弹药 / 无波次 / 标准距离靶）
   =================================================================== */
MAP_BUILDERS.range = (g, obs, m) => {
  const half = m.size / 2;              // 75
  const firingLine = half - 8;          // 67，出生点
  const concrete = 0x8f9793, stripe = 0xd8d2b8, steel = 0x4c555a;

  // 射位台：平整的水泥坪
  g.add(box(46, 0.12, firingLine + 12, concrete, 0, 0.01, (firingLine - 10) / 2));

  // 武器体验桌：靠近按 F 可免费试用全部武器（仅限靶场）
  // 摆在射击线右后方并侧转，避免挡住正前方靶位视野
  const deskX = 7.6, deskZ = firingLine - 1.6;
  g.add(solid(obs, 3.6, 0.18, 1.5, 0x6b5334, deskX, 0.92, deskZ));
  [-1.55, 1.55].forEach(dx => {
    [-0.55, 0.55].forEach(dz => g.add(solid(obs, 0.16, 0.92, 0.16, 0x4a3826, deskX + dx, 0, deskZ + dz)));
  });
  const deskSign = makeTextSprite('选择武器', '#ffb020', 60);
  deskSign.scale.set(1.7, 0.85, 1);
  deskSign.position.set(deskX - 0.15, 2.62, deskZ + 0.12);
  deskSign.rotation.y = -Math.PI * 0.62;
  g.add(deskSign);
  const deskTip = makeTextSprite('按 F 打开 · 仅限靶场', '#7ff0ff', 34);
  deskTip.scale.set(1.85, 0.62, 1);
  deskTip.position.set(deskX - 0.15, 2.14, deskZ + 0.12);
  deskTip.rotation.y = -Math.PI * 0.62;
  g.add(deskTip);
  ['ar_phoenix', 'heavy_minigun', 'heavy_rpg'].forEach((wid, i) => {
    const w = WEAPONS.find(x => x.id === wid);
    const model = buildGunModel(w, []);
    const bb = new THREE.Box3().setFromObject(model);
    const sz = bb.getSize(new THREE.Vector3()).length();
    model.scale.setScalar(1.5 / sz);
    model.position.set(deskX + (i - 1) * 1.0, 1.52, deskZ);
    model.rotation.y = Math.PI * 0.5;
    g.add(model);
  });

  // 地面白色车道线（仅视觉，不参与碰撞）
  RANGE_LANES.forEach(x => {
    g.add(box(0.09, 0.02, firingLine - 4, stripe, x - 2.7, 0.09, (firingLine - 4) / 2 - 2));
    g.add(box(0.09, 0.02, firingLine - 4, stripe, x + 2.7, 0.09, (firingLine - 4) / 2 - 2));
  });

  // 射击线（地面黄线 + 两侧护栏）
  g.add(box(46, 0.03, 0.35, 0xffb020, 0, 0.1, firingLine - 2));
  [-1, 1].forEach(side => {
    g.add(solid(obs, 1.2, 1.3, firingLine + 4, steel, side * 23.5, 0, (firingLine - 4) / 2));
  });

  // 射击线右端的指示牌：箭头指向体验桌方向，不遮挡正前方靶位
  {
    const signPost = makeTextSprite('武器体验桌 →', '#ffb020', 44);
    signPost.scale.set(1.7, 0.6, 1);
    signPost.position.set(10.5, 2.3, firingLine - 9.5);
    signPost.rotation.y = -Math.PI * 0.35;
    g.add(signPost);
    g.add(solid(obs, 0.1, 2.4, 0.1, 0x3f4a46, 10.5, 0, firingLine - 9.5));
  }

  // 靶场尽头挡弹墙
  g.add(solid(obs, 50, 9, 2.5, 0x6f7874, 0, 0, -8));
  g.add(box(50.4, 0.3, 2.8, 0x3a413e, 0, 9.2, -8));

  // 遮阳棚骨架（远端，不遮挡射界）
  for (let i = 0; i < 5; i++) {
    const z = firingLine - 8 - i * 13;
    g.add(box(0.25, 5.5, 0.25, steel, -23, 2.75, z));
    g.add(box(0.25, 5.5, 0.25, steel, 23, 2.75, z));
    g.add(box(46.5, 0.25, 0.25, steel, 0, 5.5, z));
  }

  // 靶位基座（靶子实体由引擎生成）
  RANGE_DISTANCES.forEach((d, i) => {
    const x = RANGE_LANES[i];
    const z = firingLine - Math.sqrt(Math.max(1, d * d - x * x));
    g.add(box(2.8, 0.12, 1.2, 0xb5aa8e, x, 0.1, z));
  });
};

/* ===================================================================
   载具体验场：六块独立停机坪 / 车库，中央开阔跑道
   载具实体由引擎在 buildMap 之后调用 spawnVehicles() 生成
   =================================================================== */
const VEHICLE_PAD_LAYOUT = [
  // { 载具 id, 停机坪坐标, 朝向 }
  { id: 'heli_ah',    x: -34, z: -34, rot: 0.0,  label: '武装直升机', pad: 15, c: 0x3d4a3a },
  { id: 'heli_light', x: 0,   z: -46, rot: 0.0,  label: '轻型直升机', pad: 13, c: 0x3a4650 },
  { id: 'jet_f22',    x: 36,  z: -34, rot: 0.0,  label: '战斗机',     pad: 18, c: 0x424a52 },
  { id: 'tank_mb',    x: -34, z: 6,   rot: 0.0,  label: '主战坦克',   pad: 13, c: 0x4a4f3c },
  { id: 'atv',        x: 0,   z: 10,  rot: 0.0,  label: '全地形车',   pad: 8,  c: 0x5a4a2e },
  { id: 'bike',       x: 30,  z: 10,  rot: 0.0,  label: '摩托车',     pad: 7,  c: 0x8a3a2e },
];

MAP_BUILDERS.vehiclepad = (g, obs, m) => {
  const half = m.size / 2;              // 110
  const asphalt = 0x6f7a70, line = 0xe8e2c8, steel = 0x4a5055;

  // 中央主跑道：一条贯穿全场的沥青带
  g.add(box(34, 0.08, m.size - 20, asphalt, 0, 0.04, 0));
  // 跑道中线虚线
  for (let i = 0; i < 18; i++) {
    g.add(box(0.5, 0.02, 5.5, line, 0, 0.09, -half + 16 + i * 11));
  }
  // 跑道两侧边线
  [-1, 1].forEach(s => g.add(box(0.35, 0.02, m.size - 20, line, s * 16.6, 0.09, 0)));

  // 六块停机坪
  VEHICLE_PAD_LAYOUT.forEach(p => {
    g.add(box(p.pad, 0.1, p.pad, asphalt, p.x, 0.06, p.z));
    // 停机坪外圈黄黑警示边
    const h = p.pad / 2;
    [[0, -h, p.pad, 0.5], [0, h, p.pad, 0.5], [-h, 0, 0.5, p.pad], [h, 0, 0.5, p.pad]].forEach(([dx, dz, w, d]) => {
      g.add(box(w, 0.03, d, 0xd9a441, p.x + dx, 0.12, p.z + dz));
    });
    // 中心 H 标（直升机）/ 十字标
    if (p.id.startsWith('heli')) {
      g.add(box(p.pad * 0.42, 0.02, 0.7, line, p.x, 0.13, p.z));
      [-1, 1].forEach(s => g.add(box(0.7, 0.02, p.pad * 0.42, line, p.x + s * p.pad * 0.18, 0.13, p.z)));
    } else {
      g.add(box(p.pad * 0.3, 0.02, 0.4, line, p.x, 0.13, p.z));
      g.add(box(0.4, 0.02, p.pad * 0.3, line, p.x, 0.13, p.z));
    }
    // 停机坪旁的载具名牌（近距离自动缩小，避免糊住屏幕）
    const tag = makeTextSprite(p.label, '#ffe9a8', 52);
    tag.scale.set(2.2, 1.1, 1);
    tag.position.set(p.x, 3.6, p.z + p.pad * 0.5 + 1.2);
    tag.userData.maxDist = 30;
    g.add(tag);
    g.add(solid(obs, 0.1, 3.4, 0.1, steel, p.x - 1.0, 0, p.z + p.pad * 0.5 + 1.2));
    g.add(solid(obs, 0.1, 3.4, 0.1, steel, p.x + 1.0, 0, p.z + p.pad * 0.5 + 1.2));
  });

  // 远处的山体 / 塔台，提供空间参照，避免空旷
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    const r = half - 14;
    const hgt = 8 + (i % 4) * 5;
    g.add(solid(obs, 12 + (i % 3) * 5, hgt, 12, 0x5c6656,
      Math.cos(a) * r, 0, Math.sin(a) * r));
  }
  // 塔台
  const twX = -half + 20, twZ = -half + 20;
  g.add(solid(obs, 6, 16, 6, 0x5a6260, twX, 0, twZ));
  g.add(box(8, 2.2, 8, 0x2f383a, twX, 17.1, twZ));
  g.add(box(8.2, 0.4, 8.2, 0x1d2426, twX, 18.3, twZ));

  // 起降引导灯（发光小方块）
  for (let i = 0; i < 12; i++) {
    const z = -half + 20 + i * ((m.size - 40) / 11);
    [-1, 1].forEach(s => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5),
        new THREE.MeshBasicMaterial({ color: 0x7ff0ff }));
      lamp.position.set(s * 17.6, 0.14, z);
      g.add(lamp);
    });
  }

  // 弹药/维修台（靠近出生点，仅装饰 + 碰撞）
  const bx = -13, bz = half - 14;
  g.add(solid(obs, 5, 0.2, 1.6, 0x5a4a34, bx, 0.9, bz));
  [-2.2, 2.2].forEach(dx => [-0.6, 0.6].forEach(dz =>
    g.add(solid(obs, 0.18, 0.9, 0.18, 0x3a2f22, bx + dx, 0, bz + dz))));
  const benchTag = makeTextSprite('载具整备台', '#7ff0ff', 42);
  benchTag.scale.set(2.0, 1.0, 1);
  benchTag.position.set(bx, 2.5, bz);
  benchTag.userData.maxDist = 22;
  g.add(benchTag);

  // ---- 试玩工作台：改枪桌在左、武器桌在右（面向 -Z 时的左右）----
  // 武器桌：和靶场一样，按 F 免费试用全部武器（仅限本图）
  const wz = half - 14, wx = 8;
  g.add(solid(obs, 3.6, 0.18, 1.5, 0x6b5334, wx, 0.92, wz));
  [-1.55, 1.55].forEach(dx => [-0.55, 0.55].forEach(dz =>
    g.add(solid(obs, 0.16, 0.92, 0.16, 0x4a3826, wx + dx, 0, wz + dz))));
  const wSign = makeTextSprite('选择武器', '#ffb020', 56);
  wSign.scale.set(1.7, 0.85, 1);
  wSign.position.set(wx, 2.62, wz);
  wSign.userData.maxDist = 26;
  g.add(wSign);
  const wTip = makeTextSprite('按 F · 全部武器免费试用', '#7ff0ff', 32);
  wTip.scale.set(2.0, 0.62, 1);
  wTip.position.set(wx, 2.14, wz);
  wTip.userData.maxDist = 26;
  g.add(wTip);
  ['ar_m7', 'anti_barrett', 'sniper_ssnm'].forEach((wid, i) => {
    const w = WEAPONS.find(x => x.id === wid);
    if (!w) return;
    const model = buildGunModel(w, []);
    const bb = new THREE.Box3().setFromObject(model);
    const sz = bb.getSize(new THREE.Vector3()).length();
    model.scale.setScalar(1.5 / sz);
    model.position.set(wx + (i - 1) * 1.0, 1.52, wz);
    model.rotation.y = Math.PI * 0.5;
    g.add(model);
  });

  // 改枪桌：武器桌左边，按 F 自由改装全部配件（临时，不写存档）
  const gx = 2, gz = half - 14;
  g.add(solid(obs, 3.2, 0.18, 1.5, 0x3f4a52, gx, 0.92, gz));
  [-1.4, 1.4].forEach(dx => [-0.55, 0.55].forEach(dz =>
    g.add(solid(obs, 0.16, 0.92, 0.16, 0x242b30, gx + dx, 0, gz + dz))));
  // 桌上小工具箱 + 台灯，做出"工作台"感
  g.add(box(0.7, 0.34, 0.5, 0x8a5a22, gx - 0.85, 1.2, gz));
  g.add(box(0.55, 0.06, 0.4, 0xc8ccd0, gx + 0.3, 1.11, gz));
  const gSign = makeTextSprite('改装枪械', '#c9a0ff', 56);
  gSign.scale.set(1.7, 0.85, 1);
  gSign.position.set(gx, 2.62, gz);
  gSign.userData.maxDist = 26;
  g.add(gSign);
  const gTip = makeTextSprite('按 F · 全部配件自由改装', '#7ff0ff', 32);
  gTip.scale.set(2.0, 0.62, 1);
  gTip.position.set(gx, 2.14, gz);
  gTip.userData.maxDist = 26;
  g.add(gTip);
};

