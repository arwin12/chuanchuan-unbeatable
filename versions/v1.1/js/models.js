/* ===================================================================
   GUNFORCE — 程序化 3D 建模：枪械 / 手臂 / 敌人 / 拾取物
   方块低多边形风格，但加入分层机匣、导轨齿、散热孔、握把纹路等细节
   无外部资源依赖
   =================================================================== */

const MAT_CACHE = new Map();
function mat(color, opts = {}) {
  const key = color + '|' + JSON.stringify(opts);
  if (MAT_CACHE.has(key)) return MAT_CACHE.get(key);
  const m = new THREE.MeshLambertMaterial(Object.assign({ color }, opts));
  MAT_CACHE.set(key, m);
  return m;
}

/* 颜色明暗微调，用于给同一块机匣做出分层板件 */
function shade(hex, f) {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((hex & 255) * f)));
  return (r << 16) | (g << 8) | b;
}

function box(w, h, d, color, x = 0, y = 0, z = 0, opts = {}) {
  const g = new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(g, mat(color, opts));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = false;
  return m;
}
function cyl(r1, r2, h, color, x, y, z, seg = 8) {
  const g = new THREE.CylinderGeometry(r1, r2, h, seg);
  const m = new THREE.Mesh(g, mat(color));
  m.position.set(x, y, z);
  return m;
}

/* 细节件：皮卡汀尼导轨齿 */
function railTeeth(root, y, zFrom, zTo, teeth, width = 0.1) {
  const steps = Math.max(2, teeth | 0);
  for (let i = 0; i < steps; i++) {
    const z = zFrom + (zTo - zFrom) * (i + 0.5) / steps;
    root.add(box(width, 0.016, 0.026, 0x292e33, 0, y + 0.016, z));
  }
}

/* 细节件：护木两侧散热孔 */
function ventRow(root, x, y, zFrom, zTo, count) {
  for (let i = 0; i < count; i++) {
    const z = zFrom + (zTo - zFrom) * (i + 0.5) / count;
    root.add(box(0.01, 0.042, 0.05, 0x0b0d0f, x, y, z));
  }
}

/* 细节件：弹匣/握把上的防滑纹 */
function gripRidges(root, y, z, count, w = 0.102) {
  for (let i = 0; i < count; i++) {
    root.add(box(w, 0.012, 0.012, 0x0d0f11, 0, y - i * 0.037, z));
  }
}

/* 圆润几何体：皮肤用，模拟现代游戏的流线型枪身（低多边形 → 高分段曲面） */
function roundedBox(w, h, d, radius = 0.03, seg = 3) {
  // 用缩放球体模拟圆角盒的柔和轮廓，避免方块棱角
  const g = new THREE.SphereGeometry(0.5, 12 * seg, 8 * seg);
  g.scale(w, h, d);
  return g;
}
function capsule(r, len, seg = 12) {
  return new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 6, seg);
}
/* 半透明发光材质（皮肤的能量层） */
function energyMat(color, opacity = 0.35) {
  return new THREE.MeshBasicMaterial({
    color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide
  });
}

/* -------------------------------------------------------------
   构建一把枪的 3D 模型。枪口朝 -Z，原点在握把位置
   ------------------------------------------------------------- */
function buildGunModel(w, attachments = [], skinId = null) {
  const root = new THREE.Group();
  let c1 = w.color, c2 = w.color2;
  const metal = 0x1b1e21, darkBlack = 0x0e1012;
  const cat = w.cat;
  const has = id => attachments.includes(id);

  // 皮肤：取配色板并覆盖基础色；发光材质单独在分支里使用
  const sid = skinId || (typeof skinForWeapon === 'function' ? skinForWeapon(w.id) : 'skin_default');
  const skin = (typeof SKINS !== 'undefined' ? SKINS.find(s => s.id === sid) : null) || null;
  const pal = skin ? skin.palette : null;
  if (pal && sid !== 'skin_default') {
    c1 = pal[0];          // 主色
    c2 = pal[1];          // 副色
  }
  const glowColor = pal ? pal[2] : 0xffffff;
  const accentColor = pal ? pal[3] : 0xffffff;
  const glowMat = color => new THREE.MeshBasicMaterial({ color, toneMapped: false });

  // 新世代步枪 / 反器材 / 榴弹狙使用更精细的分件建模
  const HD = ['ar_m7', 'ar_h12', 'sniper_awm', 'anti_barrett', 'sniper_ssnm'].includes(w.id);

  // ---- 机匣尺寸
  const bodyLen = cat === 'SNIPER' ? 1.55 : cat === 'ANTI' ? 1.75 : cat === 'HEAVY' ? 1.4 : cat === 'LMG' ? 1.35
    : cat === 'PISTOL' ? 0.5 : 1.05;
  const bodyH = cat === 'PISTOL' ? 0.14 : 0.19;

  // 下层机匣 + 上层机匣 + 两侧可分离的护板，形成"多层板件"而不是单个方块
  root.add(box(0.15, bodyH, bodyLen, c1, 0, 0.02, -bodyLen * 0.5));
  root.add(box(0.126, bodyH * 0.55, bodyLen * 0.94, shade(c1, 1.14), 0, 0.02 + bodyH * 0.42, -bodyLen * 0.5));
  root.add(box(0.012, bodyH * 0.66, bodyLen * 0.8, shade(c1, 0.7), 0.079, 0.005, -bodyLen * 0.5));
  root.add(box(0.012, bodyH * 0.66, bodyLen * 0.8, shade(c1, 0.7), -0.079, 0.005, -bodyLen * 0.5));
  // 机匣前段/后段接缝
  root.add(box(0.158, bodyH * 0.86, 0.018, shade(c1, 0.58), 0, 0.02, -bodyLen * 0.84));
  root.add(box(0.158, bodyH * 0.86, 0.018, shade(c1, 0.58), 0, 0.02, -bodyLen * 0.16));
  // 扳机护圈
  if (cat !== 'PISTOL') root.add(box(0.06, 0.02, 0.14, metal, 0, -0.105, -0.13));

  // 顶部导轨：底座 + 齿
  const railY = 0.02 + bodyH * 0.5 + 0.012;
  root.add(box(0.086, 0.02, bodyLen * 0.82, metal, 0, railY, -bodyLen * 0.52));
  railTeeth(root, railY + 0.01, -bodyLen * 0.9, -bodyLen * 0.12, 12);

  // 抛壳窗 + 拉机柄（右侧）
  root.add(box(0.015, 0.062, 0.22, 0x050607, 0.086, 0.05, -bodyLen * 0.37));
  root.add(box(0.022, 0.016, 0.11, shade(c1, 1.35), 0.095, 0.072, -bodyLen * 0.37));
  root.add(box(0.032, 0.032, 0.035, metal, 0.105, 0.072, -bodyLen * 0.31));
  // 弹匣释放钮 / 保险拨片
  root.add(box(0.02, 0.022, 0.022, metal, 0.093, -0.035, -bodyLen * 0.56));
  root.add(box(0.018, 0.03, 0.06, metal, 0.09, -0.01, -0.06));

  // ---- 枪管
  let barrelLen = cat === 'SNIPER' ? 1.5 : cat === 'ANTI' ? 1.62 : cat === 'HEAVY' ? 1.25 : cat === 'LMG' ? 1.15
    : cat === 'PISTOL' ? 0.28 : cat === 'SHOTGUN' ? 0.85 : cat === 'SMG' ? 0.5 : 0.9;
  let bR = cat === 'LMG' || cat === 'SNIPER' ? 0.055 : cat === 'ANTI' ? 0.068 : cat === 'PISTOL' ? 0.032 : 0.042;
  if (has('barrel_heavy')) { bR *= 1.22; }
  if (has('barrel_short')) { barrelLen *= 0.78; }
  if (has('muzzle_long')) barrelLen *= 1.22;
  const bLen = barrelLen;
  const barrelZ = -bodyLen - bLen * 0.5 + 0.02;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(bR, bR, bLen, 10), mat(metal));
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.06, barrelZ);
  root.add(barrel);
  // 枪管根部的加粗节套
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(bR * 1.45, bR * 1.45, 0.1, 10), mat(shade(c1, 0.85)));
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.06, -bodyLen + 0.02);
  root.add(collar);
  // 枪管上的两道箍
  for (let i = 0; i < 2; i++) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(bR * 1.25, bR * 1.25, 0.026, 10), mat(0x14171a));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.06, -bodyLen - bLen * (0.22 + i * 0.3));
    root.add(ring);
  }

  // 护木：分段 + 散热孔 + 下导轨
  if (cat !== 'PISTOL') {
    const hgLen = bLen * 0.58;
    const hgZ = -bodyLen - hgLen * 0.5 + 0.05;
    root.add(box(0.132, 0.112, hgLen, c2, 0, 0.055, hgZ));
    root.add(box(0.136, 0.016, hgLen * 0.96, shade(c2, 1.3), 0, 0.116, hgZ));
    for (let i = 0; i < 5; i++) {
      const z = hgZ - hgLen * 0.34 + i * hgLen * 0.17;
      root.add(box(0.11, 0.014, 0.024, 0x121518, 0, 0.126, z));
    }
    ventRow(root, 0.069, 0.06, hgZ - hgLen * 0.38, hgZ + hgLen * 0.38, 5);
    ventRow(root, -0.069, 0.06, hgZ - hgLen * 0.38, hgZ + hgLen * 0.38, 5);
    root.add(box(0.07, 0.014, hgLen * 0.9, metal, 0, -0.005, hgZ));
    railTeeth(root, -0.012, hgZ - hgLen * 0.36, hgZ + hgLen * 0.36, 6, 0.074);
  }

  // 枪口轴向位置（HD 区块与枪口装置都要用，提前声明）
  const muzzleZ = -bodyLen - bLen + 0.02;

  // =============================================================
  // 高精度分件建模（仅 M7 / H12 / AWM / 巴雷特 / S-SNM）
  // 在通用骨架上追加：双层护木、枪管卡箍、折叠两脚架、
  // 弹匣井倒角、拉机柄球头、防尘盖、机械瞄具翻折、榴弹发射器
  // =============================================================
  if (HD) {
    const isSniper = cat === 'SNIPER' || cat === 'ANTI';
    const railTop = railY + 0.012;

    // --- 上下机匣分型线：一道深色缝隙 + 销钉，让机匣不再是一整块
    root.add(box(0.152, 0.008, bodyLen * 0.92, darkBlack, 0, 0.02 + bodyH * 0.1, -bodyLen * 0.5));
    for (let i = 0; i < 4; i++) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 6), mat(shade(c1, 1.5)));
      pin.rotation.z = Math.PI / 2;
      pin.position.set(0.078, 0.02 - bodyH * 0.18, -bodyLen * (0.2 + i * 0.22));
      root.add(pin);
    }
    // 侧面减重槽
    [-1, 1].forEach(s => {
      root.add(box(0.008, 0.05, bodyLen * 0.3, shade(c1, 0.55), s * 0.077, 0.035, -bodyLen * 0.55));
    });

    // --- 抛壳窗防尘盖（关闭状态），带铰链
    root.add(box(0.012, 0.055, 0.2, shade(c1, 0.9), 0.083, 0.052, -bodyLen * 0.37));
    root.add(box(0.016, 0.014, 0.21, metal, 0.086, 0.08, -bodyLen * 0.37));

    // --- 拉机柄：杆 + 球形头（栓动枪做成直拉栓柄）
    if (isSniper) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.1, 6), mat(0x3a4046));
      bolt.rotation.z = Math.PI / 2;
      bolt.position.set(0.125, 0.06, -bodyLen * 0.34);
      root.add(bolt);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), mat(0x9aa3ab));
      knob.position.set(0.175, 0.06, -bodyLen * 0.34);
      root.add(knob);
      // 枪机尾帽
      root.add(box(0.05, 0.05, 0.04, 0x2b3136, 0, 0.055, 0.01));
    } else {
      root.add(box(0.034, 0.02, 0.05, 0x3a4046, 0.1, 0.075, -bodyLen * 0.3));
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), mat(0x9aa3ab));
      knob.position.set(0.118, 0.075, -bodyLen * 0.3);
      root.add(knob);
    }

    // --- 弹匣井：外扩喇叭口 + 倒角，比原来的直筒弹匣更立体
    const wellZ = -bodyLen * 0.52;
    root.add(box(0.155, 0.075, 0.128, shade(c1, 0.8), 0, -0.075, wellZ));
    root.add(box(0.168, 0.018, 0.14, shade(c1, 0.6), 0, -0.108, wellZ));
    root.add(box(0.14, 0.05, 0.1, darkBlack, 0, -0.055, wellZ));

    // --- 护木双层结构：外框 + 内衬 + 前端封盖
    if (cat !== 'PISTOL') {
      const hgLen2 = bLen * 0.58;
      const hgZ2 = -bodyLen - hgLen2 * 0.5 + 0.05;
      // 外框（比内层略大一圈的板件）
      root.add(box(0.148, 0.03, hgLen2 * 1.02, shade(c2, 1.45), 0, 0.112, hgZ2));
      root.add(box(0.148, 0.03, hgLen2 * 1.02, shade(c2, 0.75), 0, -0.002, hgZ2));
      [-1, 1].forEach(s => {
        root.add(box(0.012, 0.09, hgLen2 * 1.02, shade(c2, 1.15), s * 0.071, 0.055, hgZ2));
      });
      // 前端封盖 + 内六角螺丝
      root.add(box(0.15, 0.12, 0.02, shade(c2, 0.6), 0, 0.055, hgZ2 - hgLen2 * 0.5 - 0.005));
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2 + Math.PI / 4;
        const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6), mat(0x1d2226));
        screw.rotation.x = Math.PI / 2;
        screw.position.set(Math.cos(a) * 0.05, 0.055 + Math.sin(a) * 0.04, hgZ2 - hgLen2 * 0.5 - 0.012);
        root.add(screw);
      }
      // M-LOK 开槽
      for (let i = 0; i < 4; i++) {
        const z = hgZ2 - hgLen2 * 0.3 + i * hgLen2 * 0.2;
        [-1, 1].forEach(s => {
          root.add(box(0.006, 0.03, 0.075, 0x0a0c0e, s * 0.078, 0.055, z));
        });
      }
      // 护木顶部与机匣导轨接续
      root.add(box(0.09, 0.018, hgLen2 * 0.96, metal, 0, railTop + 0.004, hgZ2));
      railTeeth(root, railTop + 0.014, hgZ2 - hgLen2 * 0.44, hgZ2 + hgLen2 * 0.44, 7, 0.078);
    }

    // --- 枪管：导气箍 + 折叠两脚架 + 散热槽
    const gasZ = -bodyLen - bLen * 0.62;
    if (!isSniper) {
      root.add(box(0.11, 0.09, 0.07, shade(c1, 0.85), 0, 0.09, gasZ));
      root.add(box(0.03, 0.06, 0.03, metal, 0, 0.145, gasZ));
    }
    // 枪管散热槽（沿轴向的浅槽）
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      const flute = new THREE.Mesh(new THREE.CylinderGeometry(bR * 0.16, bR * 0.16, bLen * 0.4, 4), mat(0x0c0e10));
      flute.rotation.x = Math.PI / 2;
      flute.position.set(Math.cos(a) * bR * 0.92, 0.06 + Math.sin(a) * bR * 0.92, -bodyLen - bLen * 0.42);
      root.add(flute);
    }
    // 折叠两脚架（狙击/反器材默认收起，贴在护木下方）
    if (isSniper) {
      const bpZ = -bodyLen - bLen * 0.5;
      root.add(box(0.05, 0.04, 0.05, metal, 0, -0.02, bpZ));
      [-1, 1].forEach(s => {
        const leg = box(0.018, 0.018, 0.28, 0x2b3136, s * 0.05, -0.02, bpZ + 0.13);
        leg.rotation.x = 0.06;
        leg.rotation.y = s * 0.22;
        root.add(leg);
      });
    }

    // --- 机械瞄具：可翻折的准星与照门（狙击枪不装，走光学科）
    if (!isSniper) {
      const fsZ = -bodyLen - bLen * 0.9;
      root.add(box(0.045, 0.016, 0.05, metal, 0, railTop + 0.02, fsZ));
      root.add(box(0.012, 0.055, 0.012, 0x1a1d20, 0, railTop + 0.05, fsZ));
      [-1, 1].forEach(s => {
        root.add(box(0.01, 0.05, 0.01, 0x1a1d20, s * 0.022, railTop + 0.048, fsZ));
      });
      const rsZ = -bodyLen * 0.14;
      root.add(box(0.07, 0.014, 0.06, metal, 0, railTop + 0.02, rsZ));
      root.add(box(0.05, 0.035, 0.012, 0x1a1d20, 0, railTop + 0.045, rsZ));
      root.add(box(0.014, 0.018, 0.014, 0x05070a, 0, railTop + 0.05, rsZ));
    }

    // --- 选择钮 / 空仓挂机柄 / 快慢机刻度
    root.add(box(0.014, 0.03, 0.05, metal, -0.078, -0.01, -bodyLen * 0.18));
    root.add(box(0.026, 0.014, 0.02, 0x9aa3ab, -0.082, -0.01, -bodyLen * 0.18 - 0.02));
    root.add(box(0.02, 0.012, 0.07, metal, 0.082, -0.06, -bodyLen * 0.2));

    // --- S-SNM 下挂榴弹发射器：独立枪管 + 弹轮 + 扳机护圈
    if (w.id === 'sniper_ssnm') {
      const gz = -bodyLen - bLen * 0.42;
      const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.42, 10), mat(0x252a2e));
      gl.rotation.x = Math.PI / 2;
      gl.position.set(0, -0.085, gz);
      root.add(gl);
      const glTip = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.06, 10), mat(0x14181b));
      glTip.rotation.x = Math.PI / 2;
      glTip.position.set(0, -0.085, gz - 0.23);
      root.add(glTip);
      // 弹轮
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.1, 10), mat(shade(c2, 1.2)));
      cyl.rotation.z = Math.PI / 2;
      cyl.position.set(0, -0.085, gz + 0.1);
      root.add(cyl);
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * Math.PI * 2;
        const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.104, 6), mat(0x08090b));
        hole.rotation.z = Math.PI / 2;
        hole.position.set(0, -0.085 + Math.sin(a) * 0.04, gz + 0.1 + Math.cos(a) * 0.04);
        root.add(hole);
      }
      // 榴弹发射器扳机护圈 + 挂载桥
      root.add(box(0.04, 0.02, 0.12, metal, 0, -0.14, gz + 0.14));
      root.add(box(0.05, 0.05, 0.08, metal, 0, -0.03, gz + 0.06));
      root.add(box(0.05, 0.05, 0.08, metal, 0, -0.03, gz - 0.12));
    }

    // --- 巴雷特：巨大的方形制退器 + 弹匣井加固肋
    if (w.id === 'anti_barrett') {
      root.add(box(0.145, 0.145, 0.3, 0x2e3338, 0, 0.06, muzzleZ + 0.11));
      for (let i = 0; i < 3; i++) {
        root.add(box(0.185, 0.03, 0.035, darkBlack, 0, 0.06, muzzleZ + 0.02 + i * 0.075));
      }
      root.add(box(0.05, 0.05, 0.31, darkBlack, 0, 0.06, muzzleZ + 0.11));
      [-1, 1].forEach(s => {
        root.add(box(0.012, 0.09, 0.2, shade(c1, 1.3), s * 0.08, -0.03, -bodyLen * 0.52));
      });
    }
  }

  // ---- 枪口装置
  if (has('muzzle_supp')) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.46, 10), mat(0x24282c));
    s.rotation.x = Math.PI / 2; s.position.set(0, 0.06, muzzleZ + 0.19); root.add(s);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.012, 10), mat(0x111316));
      ring.rotation.x = Math.PI / 2; ring.position.set(0, 0.06, muzzleZ + 0.06 + i * 0.13); root.add(ring);
    }
  } else if (has('muzzle_comp') || has('muzzle_brake') || has('muzzle_heavy')) {
    const big = has('muzzle_heavy');
    root.add(box(big ? 0.13 : 0.11, big ? 0.13 : 0.11, 0.24, 0x30353a, 0, 0.06, muzzleZ + 0.08));
    for (let i = 0; i < 3; i++) {
      root.add(box(0.17, 0.026, 0.03, darkBlack, 0, 0.06, muzzleZ + 0.02 + i * 0.065));
    }
    if (big) root.add(box(0.155, 0.03, 0.03, darkBlack, 0, 0.135, muzzleZ + 0.08));
  } else if (has('muzzle_flash')) {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.075, 0.16, 10), mat(0x22272b));
    f.rotation.x = Math.PI / 2; f.position.set(0, 0.06, muzzleZ + 0.06); root.add(f);
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2;
      root.add(box(0.018, 0.018, 0.11, 0x0a0c0e, Math.cos(a) * 0.05, 0.06 + Math.sin(a) * 0.05, muzzleZ + 0.06));
    }
  } else if (HD) {
    // HD 枪械的默认枪口：多层制退器（HD 区块里巴雷特已画过，这里只给其余三把）
    if (w.id !== 'anti_barrett') {
      const isSniper2 = cat === 'SNIPER' || cat === 'ANTI';
      root.add(box(isSniper2 ? 0.115 : 0.098, isSniper2 ? 0.115 : 0.098, 0.16, 0x33383d, 0, 0.06, muzzleZ + 0.06));
      for (let i = 0; i < 3; i++) {
        root.add(box(isSniper2 ? 0.14 : 0.12, 0.022, 0.026, darkBlack, 0, 0.06, muzzleZ + 0.01 + i * 0.045));
      }
      root.add(box(isSniper2 ? 0.08 : 0.07, isSniper2 ? 0.08 : 0.07, 0.03, 0x0a0c0e, 0, 0.06, muzzleZ - 0.01));
    }
  } else {
    root.add(box(0.09, 0.09, 0.11, 0x2a2e33, 0, 0.06, muzzleZ + 0.045));
  }

  // ---- 弹匣
  const magLen = cat === 'LMG' ? 0.42 : cat === 'PISTOL' ? 0.16 : 0.3;
  const hasDrum = has('mag_drum');
  const hasBelt = has('mag_belt');
  if (hasDrum) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.16, 14), mat(c2));
    drum.rotation.z = Math.PI / 2;
    drum.position.set(0, -0.12, -bodyLen * 0.55);
    root.add(drum);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.18, 10), mat(0x111316));
    hub.rotation.z = Math.PI / 2; hub.position.copy(drum.position); root.add(hub);
  } else if (hasBelt) {
    root.add(box(0.22, 0.2, 0.32, shade(c2, 0.85), 0.02, -0.19, -bodyLen * 0.55));
    root.add(box(0.23, 0.025, 0.33, metal, 0.02, -0.09, -bodyLen * 0.55));
    for (let i = 0; i < 4; i++) root.add(box(0.225, 0.012, 0.015, metal, 0.02, -0.145 - i * 0.03, -bodyLen * 0.55));
  } else {
    const magH = magLen * (has('mag_ext') ? 1.55 : 1);
    const mag = box(0.13, magH, 0.1, c2, 0, -0.09 - magH * 0.5, -bodyLen * 0.52);
    mag.rotation.x = cat === 'PISTOL' ? 0 : -0.09;
    root.add(mag);
    // 弹匣底板 + 观察孔
    root.add(box(0.145, 0.024, 0.112, metal, 0, -0.09 - magH - 0.005, -bodyLen * 0.52));
    for (let i = 0; i < 3; i++) {
      root.add(box(0.008, 0.014, 0.014, 0x0b0d0f, 0.07, -0.14 - i * 0.055, -bodyLen * 0.52));
    }
  }

  // ---- 握把（带防滑纹）
  const grip = box(0.11, 0.28, 0.13, 0x1a1c1f, 0, -0.2, -0.02);
  grip.rotation.x = 0.22;
  root.add(grip);
  gripRidges(root, -0.14, 0.052, 5);
  root.add(box(0.115, 0.028, 0.135, 0x0c0e10, 0, -0.34, -0.02));

  // ---- 枪托：骨架 / 托腮 / 橡胶托底
  if (cat !== 'PISTOL') {
    const stockLen = has('stock_light') || has('stock_folding') ? 0.52 : 0.7;
    if (cat === 'SNIPER' || cat === 'ANTI') {
      root.add(box(0.1, 0.09, stockLen, c2, 0, 0.02, stockLen * 0.5));
      root.add(box(0.13, 0.26, 0.16, c2, 0, -0.1, stockLen - 0.03));
      root.add(box(0.11, 0.045, 0.54, shade(c2, 1.2), 0, 0.17, stockLen * 0.42));
      root.add(box(0.14, 0.28, 0.05, 0x111417, 0, -0.09, stockLen + 0.06));
    } else if (cat === 'LMG') {
      root.add(box(0.14, 0.16, stockLen, c2, 0, 0.0, stockLen * 0.5));
      root.add(box(0.16, 0.24, 0.14, 0x14171a, 0, -0.04, stockLen + 0.02));
      root.add(box(0.12, 0.05, stockLen * 0.7, shade(c2, 1.18), 0, 0.1, stockLen * 0.45));
    } else {
      root.add(box(0.12, 0.15, stockLen, c2, 0, 0.0, stockLen * 0.5));
      root.add(box(0.14, 0.2, 0.1, 0x14171a, 0, -0.02, stockLen + 0.01));
      root.add(box(0.1, 0.04, stockLen * 0.65, shade(c2, 1.2), 0, 0.09, stockLen * 0.43));
      if (has('stock_tactical')) {
        root.add(box(0.16, 0.16, 0.05, 0x111417, 0, -0.02, stockLen + 0.07));
        root.add(box(0.06, 0.11, 0.14, metal, 0, 0.1, stockLen * 0.18));
      }
      if (has('stock_folding')) {
        root.add(box(0.03, 0.2, 0.16, metal, 0.08, -0.02, stockLen * 0.35));
      }
    }
  }

  // ---- 棱镜攻势 · M7：三角洲同款棱面极光渐变皮肤
  if (w.id === 'ar_m7' && sid === 'skin_m7_prism' && pal) {
    // 极光 S 色带：冰蓝 → 深蓝 → 紫 → 品红 → 香槟金 → 薄荷绿
    const prismStops = [0x39e3ff, 0x4d7dff, 0x9d5cff, 0xff62c8, 0xffb765, 0x66ffd0]
      .map(h => new THREE.Color(h));
    const auroraColor = t => {
      const f = Math.max(0, Math.min(0.9999, t)) * (prismStops.length - 1);
      const i = Math.floor(f);
      return prismStops[i].clone().lerp(prismStops[i + 1], f - i).getHex();
    };
    const facetMat = color => new THREE.MeshPhongMaterial({
      color, emissive: 0x0a2450, emissiveIntensity: 0.45,
      shininess: 120, specular: 0xffffff, flatShading: true,
      transparent: true, opacity: 0.96, side: THREE.DoubleSide
    });
    // 六棱柱：用低多边形棱面替代原厂方块机匣
    const prismGeo = (fw, fh, len) => {
      const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1);
      g.rotateX(Math.PI / 2);
      g.scale(fw, fh, len);
      return g;
    };
    const addPrism = (fw, fh, len, color, x, y, z, rotX = 0) => {
      const m = new THREE.Mesh(prismGeo(fw, fh, len), facetMat(color));
      m.position.set(x, y, z);
      m.rotation.x = rotX;
      root.add(m);
      return m;
    };
    // 竖直六棱柱（弹匣）
    const addVPrism = (fw, h, fd, color, x, y, z, rotX = 0) => {
      const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1);
      g.scale(fw, h, fd);
      const m = new THREE.Mesh(g, facetMat(color));
      m.position.set(x, y, z);
      m.rotation.x = rotX;
      root.add(m);
      return m;
    };
    const addLine = (r, len, color, x, y, z) => {
      const m = new THREE.Mesh(capsule(r, len, 8), glowMat(color));
      m.rotation.x = Math.PI / 2;
      m.position.set(x, y, z);
      root.add(m);
      return m;
    };

    // 机匣：六段棱面沿枪身从蓝到金渐变
    const pSeg = 6, pLen = bodyLen * 1.03 / pSeg;
    for (let i = 0; i < pSeg; i++) {
      addPrism(0.198, 0.24, pLen * 1.015, auroraColor(i / (pSeg - 1)),
        0, 0.032, -bodyLen * 0.5 + (i - (pSeg - 1) / 2) * pLen);
    }
    const shellAura = new THREE.Mesh(prismGeo(0.218, 0.262, bodyLen * 1.045), energyMat(glowColor, 0.13));
    shellAura.position.set(0, 0.032, -bodyLen * 0.5);
    root.add(shellAura);

    // 护木：四段独立棱面，颜色继续向品红过渡
    const pHgLen = bLen * 0.58;
    const pHgZ = -bodyLen - pHgLen * 0.5 + 0.05;
    for (let i = 0; i < 4; i++) {
      addPrism(0.158, 0.132, pHgLen / 4 * 1.02, auroraColor(0.12 + i * 0.22),
        0, 0.055, pHgZ - pHgLen * 0.5 + (i + 0.5) * pHgLen / 4);
    }
    // 枪管：六段极光管 + 半透明能量套筒
    for (let i = 0; i < 6; i++) {
      const seg = bLen / 6;
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(bR * 1.36, bR * 1.36, seg * 1.02, 6),
        facetMat(auroraColor(0.04 + i * 0.18)));
      tube.rotation.x = Math.PI / 2;
      tube.position.set(0, 0.06, muzzleZ + (i + 0.5) * seg);
      root.add(tube);
    }
    const barrelHalo = new THREE.Mesh(capsule(bR * 2.3, bLen * 0.96, 8), energyMat(glowColor, 0.2));
    barrelHalo.rotation.x = Math.PI / 2;
    barrelHalo.position.set(0, 0.06, -bodyLen - bLen * 0.5 + 0.02);
    root.add(barrelHalo);

    // 弹匣：竖直棱面 + 发光观察窗
    const pMagH = 0.3 * (has('mag_ext') ? 1.55 : 1);
    const pMagZ = -bodyLen * 0.52, pMagY = -0.09 - pMagH * 0.5;
    for (let i = 0; i < 3; i++) {
      addVPrism(0.152, pMagH / 3 * 1.02, 0.118, auroraColor(0.22 + i * 0.28),
        0, pMagY + (i - 1) * pMagH / 3, pMagZ, -0.09);
    }
    for (let i = 0; i < 3; i++) {
      root.add(box(0.012, 0.016, 0.026, glowMat(auroraColor(0.3 + i * 0.25)),
        0.08, pMagY + 0.04 - i * 0.06, pMagZ - 0.02));
    }

    // 枪托：三段渐变棱面 + 两侧荧光骨架
    const pStockLen = has('stock_light') || has('stock_folding') ? 0.52 : 0.7;
    for (let i = 0; i < 3; i++) {
      addPrism(0.138, 0.172, pStockLen / 3 * 1.02, auroraColor(0.35 + i * 0.3),
        0, 0, (i + 0.5) * pStockLen / 3);
    }
    [-1, 1].forEach((s, i) => {
      addLine(0.01, pStockLen * 0.9, i ? 0xffd46b : glowColor, s * 0.075, 0.065, pStockLen * 0.45);
    });

    // 握把：棱面外壳 + 能量缠绕环
    const pGrip = addVPrism(0.126, 0.29, 0.142, auroraColor(0.62), 0, -0.2, -0.02, 0.22);
    pGrip.castShadow = true;
    for (let i = 0; i < 4; i++) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.009, 6, 12),
        glowMat(i % 2 ? accentColor : glowColor));
      band.position.set(0, -0.13 - i * 0.045, -0.02);
      band.rotation.x = Math.PI / 2;
      root.add(band);
    }

    // 两侧菱形棱镜贴片：模拟钻石切面纹样
    [-1, 1].forEach(s => {
      [0.2, 0.5, 0.78].forEach((t, i) => {
        const decal = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 0),
          glowMat(i === 1 ? accentColor : auroraColor(t)));
        decal.scale.set(0.18, 1, 1.7);
        decal.position.set(s * 0.112, 0.042, -bodyLen * t);
        root.add(decal);
      });
      for (let i = 0; i < 5; i++) {
        const len = bodyLen * 0.84 / 5;
        addLine(0.008, len, auroraColor(i / 4), s * 0.108, 0.092,
          -bodyLen * 0.5 + (i - 2) * len);
      }
    });
    addLine(0.018, bodyLen * 0.8, 0xffd46b, 0, railY + 0.04, -bodyLen * 0.52);

    // 能量核心：八面体 + 光晕 + 旋转六边环
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), glowMat(glowColor));
    core.position.set(0.12, -0.13, -bodyLen * 0.54);
    root.add(core);
    root.userData.skinCore = core;
    const coreGlow = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), energyMat(accentColor, 0.5));
    coreGlow.position.copy(core.position);
    root.add(coreGlow);
    root.userData.skinCoreGlow = coreGlow;
    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 6), glowMat(0xffd46b));
    coreRing.position.copy(core.position);
    coreRing.rotation.y = Math.PI / 2;
    root.add(coreRing);
    root.userData.skinCoreRing = coreRing;

    // 枪口：三层旋转六边棱镜环
    const muzzleRings = new THREE.Group();
    [0.095, 0.12, 0.145].forEach((r, i) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 6),
        glowMat(i === 1 ? accentColor : auroraColor(i / 2)));
      ring.position.set(0, 0.06, muzzleZ + 0.04 - i * 0.025);
      muzzleRings.add(ring);
    });
    root.add(muzzleRings);
    root.userData.skinMuzzleRings = muzzleRings;

    // 悬浮棱镜碎片：围绕枪身分布，随时间脉动旋转
    const shards = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.017 + (i % 3) * 0.006, 0),
        glowMat(i % 3 === 0 ? accentColor : auroraColor(t)));
      const a = i / 16 * Math.PI * 4;
      shard.position.set(Math.cos(a) * (0.14 + (i % 2) * 0.03), 0.05 + Math.sin(a) * 0.17,
        -bodyLen * (0.12 + t * 0.78));
      shard.rotation.set(a, a * 0.7, 0);
      shards.add(shard);
    }
    root.add(shards);
    root.userData.skinDust = shards;

    root.userData.skinAnimated = true;
    root.userData.skinColors = [glowColor, accentColor, 0xffd46b];
  }

  // ---- 重武器专属造型
  if (w.id === 'heavy_minigun') {
    const isSkin = sid === 'skin_minigun_prism' && !!pal;
    const spinGroup = new THREE.Group();
    const barrelZ = -bodyLen - bLen * 0.5 + 0.02;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      // 皮肤：六管按彩虹色相逐个着色，形成旋转时的流光残影
      const tubeColor = isSkin
        ? new THREE.Color().setHSL((i / 6 + 0.52) % 1, 0.95, 0.6).getHex()
        : 0x2b2f28;
      const bb = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, bLen, 6),
        isSkin ? glowMat(tubeColor) : mat(tubeColor));
      bb.rotation.x = Math.PI / 2;
      bb.position.set(Math.cos(a) * 0.085, 0.06 + Math.sin(a) * 0.085, barrelZ);
      spinGroup.add(bb);
      if (isSkin) {
        // 每根枪管外圈的能量光带
        const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, bLen * 0.92, 6),
          new THREE.MeshBasicMaterial({ color: tubeColor, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        halo.rotation.x = Math.PI / 2;
        halo.position.copy(bb.position);
        spinGroup.add(halo);
      }
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 10),
      isSkin ? glowMat(glowColor) : mat(0x1b1e1a));
    hub.rotation.x = Math.PI / 2;
    hub.position.set(0, 0.06, -bodyLen - 0.08);
    spinGroup.add(hub);
    if (isSkin) {
      // 旋转轮盘外环 + 发光刻度
      const disc = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.018, 6, 24), glowMat(accentColor));
      disc.position.set(0, 0.06, -bodyLen - 0.14);
      spinGroup.add(disc);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2;
        const tick = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.012, 0.012), glowMat(glowColor));
        tick.position.set(Math.cos(a) * 0.145, 0.06 + Math.sin(a) * 0.145, -bodyLen - 0.14);
        tick.rotation.z = a;
        spinGroup.add(tick);
      }
    }
    root.add(spinGroup);
    root.userData.spinGroup = spinGroup;
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.13, 12),
      isSkin ? glowMat(c2) : mat(c2));
    drum.rotation.z = Math.PI / 2;
    drum.position.set(0.14, -0.16, -bodyLen * 0.45);
    root.add(drum);
    root.add(box(0.09, 0.3, 0.14, 0x14171a, 0, -0.27, -0.14));
    root.add(box(0.18, 0.14, 0.5, c2, 0, -0.02, 0.42));
    // 电机外壳与散热片
    root.add(box(0.2, 0.2, 0.38, shade(c2, 1.1), 0, 0.02, -bodyLen * 0.25));
    for (let i = 0; i < 4; i++) root.add(box(0.21, 0.012, 0.03, 0x0d1012, 0, 0.125, -bodyLen * 0.36 + i * 0.07));

    if (isSkin) {
      // ===== 棱镜风暴 PRO：圆润曲面机身 + 多层能量流 + 粒子星尘 =====
      // 用平滑胶囊/球体覆盖原有方块机匣，形成流线型外壳
      const smoothShell = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 24, 16),
        new THREE.MeshPhongMaterial({
          color: c1, emissive: 0x2a0a55, emissiveIntensity: 0.55,
          shininess: 95, specular: 0xc9a0ff, transparent: true, opacity: 0.94
        })
      );
      smoothShell.scale.set(0.19, 0.26, bodyLen * 1.02);
      smoothShell.position.set(0, 0.035, -bodyLen * 0.5);
      root.add(smoothShell);

      // 外壳外的半透明能量场（更大一圈，柔和辉光）
      const aura = new THREE.Mesh(roundedBox(0.25, 0.32, bodyLen * 1.1, 0.06, 4), energyMat(glowColor, 0.16));
      aura.position.set(0, 0.035, -bodyLen * 0.5);
      root.add(aura);

      // 机匣两侧：多条平行霓虹流线（圆滑胶囊，不是方块）
      [-1, 1].forEach(s => {
        [0.055, 0.015, -0.025].forEach((y, j) => {
          const strip = new THREE.Mesh(capsule(0.011, bodyLen * 0.82, 10),
            glowMat(j === 1 ? accentColor : glowColor));
          strip.rotation.x = Math.PI / 2;
          strip.position.set(s * 0.098, y, -bodyLen * 0.5);
          root.add(strip);
        });
      });

      // 顶部能量脊：圆滑胶囊
      const spine = new THREE.Mesh(capsule(0.026, bodyLen * 0.78, 12), glowMat(accentColor));
      spine.rotation.x = Math.PI / 2;
      spine.position.set(0, railY + 0.035, -bodyLen * 0.52);
      root.add(spine);

      // 脉冲核心：三层嵌套球体 + 旋转光环
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 16), glowMat(glowColor));
      core.position.set(0.235, -0.16, -bodyLen * 0.45);
      root.add(core);
      root.userData.skinCore = core;
      const coreGlow = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), energyMat(accentColor, 0.4));
      coreGlow.position.copy(core.position);
      root.add(coreGlow);
      root.userData.skinCoreGlow = coreGlow;
      const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.014, 10, 28), glowMat(accentColor));
      coreRing.position.copy(core.position);
      coreRing.rotation.y = Math.PI / 2;
      root.add(coreRing);
      root.userData.skinCoreRing = coreRing;

      // 弹鼓：圆润外壳 + 发光环带
      const drumShell = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14),
        new THREE.MeshPhongMaterial({ color: c2, emissive: 0x1a0840, emissiveIntensity: 0.6, shininess: 80, specular: glowColor }));
      drumShell.scale.set(0.22, 0.4, 0.4);
      drumShell.position.set(0.14, -0.16, -bodyLen * 0.45);
      root.add(drumShell);
      for (let i = 0; i < 3; i++) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 8, 24), glowMat(i % 2 ? accentColor : glowColor));
        band.position.set(0.14 + (i - 1) * 0.06, -0.16, -bodyLen * 0.45);
        band.rotation.y = Math.PI / 2;
        root.add(band);
      }

      // 六管外层的能量套筒（半透明胶囊，旋转时形成光轨）
      spinGroup.children.filter(o => o.isMesh && o.geometry.type === 'CylinderGeometry' && o.geometry.parameters.radiusTop === 0.032)
        .forEach(bb => {
          const sleeve = new THREE.Mesh(capsule(0.045, bLen * 0.9, 10), energyMat(0xff5ce0, 0.22));
          sleeve.rotation.x = Math.PI / 2;
          sleeve.position.copy(bb.position);
          spinGroup.add(sleeve);
        });

      // 旋转轮盘：双层发光圆盘 + 刻度点
      const disc2 = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 10, 32), glowMat(accentColor));
      disc2.position.set(0, 0.06, -bodyLen - 0.16);
      spinGroup.add(disc2);
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2;
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), glowMat(glowColor));
        dot.position.set(Math.cos(a) * 0.16, 0.06 + Math.sin(a) * 0.16, -bodyLen - 0.16);
        spinGroup.add(dot);
      }

      // 握把能量缠绕（圆滑环带）
      for (let i = 0; i < 4; i++) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 8, 16),
          glowMat(i % 2 ? glowColor : accentColor));
        band.position.set(0, -0.17 - i * 0.085, -0.14);
        band.rotation.x = Math.PI / 2;
        root.add(band);
      }

      // 枪托尾部：双推进器（球形喷口 + 光锥）
      [-1, 1].forEach(s => {
        const nozzle = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), glowMat(glowColor));
        nozzle.position.set(s * 0.06, -0.02, 0.68);
        root.add(nozzle);
        const plume = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 12), energyMat(accentColor, 0.45));
        plume.rotation.x = -Math.PI / 2;
        plume.position.set(s * 0.06, -0.02, 0.78);
        root.add(plume);
      });

      // 枪口能量环：三层同心环
      [0.13, 0.16, 0.19].forEach((r, i) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.014 - i * 0.003, 10, 28),
          glowMat(i % 2 ? accentColor : glowColor));
        ring.position.set(0, 0.06, -bodyLen - bLen + 0.02 - i * 0.02);
        spinGroup.add(ring);
      });

      // 星尘粒子：环绕枪身的发光小球（静态分布，旋转时形成流动感）
      const dust = new THREE.Group();
      for (let i = 0; i < 22; i++) {
        const a = i / 22 * Math.PI * 2;
        const z = -bodyLen * (0.15 + (i % 5) * 0.18);
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008 + (i % 3) * 0.003, 6, 5),
          glowMat(i % 3 === 0 ? accentColor : glowColor));
        dot.position.set(Math.cos(a) * 0.16, 0.05 + Math.sin(a) * 0.18, z);
        dust.add(dot);
      }
      root.add(dust);
      root.userData.skinDust = dust;

      // 标记：用于动画
      root.userData.skinAnimated = true;
      root.userData.skinColors = [glowColor, accentColor, glowColor];
    }
  } else if (w.id === 'heavy_rpg') {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 1.85, 12), mat(c1));
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.05, -0.9);
    root.add(tube);
    const warhead = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 12), mat(0x9c3b2a));
    warhead.rotation.x = Math.PI / 2;
    warhead.position.set(0, 0.05, -1.86);
    root.add(warhead);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.018, 12), mat(0x1b1f22));
      ring.rotation.x = Math.PI / 2; ring.position.set(0, 0.05, -0.35 - i * 0.5); root.add(ring);
    }
    root.add(box(0.05, 0.16, 0.05, 0x1a1d20, 0, -0.16, -0.5));
    root.add(box(0.05, 0.16, 0.05, 0x1a1d20, 0, -0.16, -1.2));
    root.add(box(0.08, 0.13, 0.18, 0x14171a, 0, -0.15, -0.8));
    root.add(box(0.06, 0.09, 0.2, 0x2a2f33, 0, 0.19, -0.55));
    root.add(box(0.13, 0.1, 0.2, shade(c1, 0.7), 0, 0.14, 0.12));
  } else if (w.id === 'heavy_quad') {
    [[-0.12, 0.17], [0.12, 0.17], [-0.12, -0.07], [0.12, -0.07]].forEach(([x, y]) => {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 1.15, 10), mat(c1));
      t.rotation.x = Math.PI / 2;
      t.position.set(x, y, -0.75);
      root.add(t);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.1, 10), mat(0x1b1f22));
      tip.rotation.x = Math.PI / 2;
      tip.position.set(x, y, -1.35);
      root.add(tip);
      const rear = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10), mat(0x101316));
      rear.rotation.x = Math.PI / 2; rear.position.set(x, y, -0.15); root.add(rear);
    });
    root.add(box(0.45, 0.09, 0.18, c2, 0, 0.05, -0.35));
    root.add(box(0.1, 0.24, 0.14, 0x14171a, 0, -0.24, -0.3));
    root.add(box(0.2, 0.16, 0.42, c2, 0, -0.03, 0.35));
  } else if (cat === 'HEAVY') {
    // MG3 / PKM：弹箱 + 两脚架 + 带散热槽的粗枪管护罩
    root.add(box(0.2, 0.3, 0.3, c2, 0.1, -0.24, -bodyLen * 0.5));
    root.add(box(0.21, 0.02, 0.31, metal, 0.1, -0.09, -bodyLen * 0.5));
    root.add(box(0.06, 0.38, 0.06, metal, -0.08, -0.26, -bodyLen - bLen * 0.4));
    root.add(box(0.06, 0.38, 0.06, metal, 0.08, -0.26, -bodyLen - bLen * 0.4));
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, bLen * 0.72, 10), mat(c2));
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.06, -bodyLen - bLen * 0.38);
    root.add(shroud);
    for (let i = 0; i < 5; i++) {
      root.add(box(0.14, 0.014, 0.022, darkBlack, 0, 0.135, -bodyLen - bLen * (0.16 + i * 0.12)));
    }
    // 弹链
    for (let i = 0; i < 6; i++) {
      root.add(box(0.05, 0.03, 0.045, 0xb08b3e, 0.1, -0.07 - i * 0.01, -bodyLen * 0.5 - i * 0.035));
    }
  }

  // ---- 主瞄具
  const mainId = attachments.find(a => MAIN_SCOPE_IDS.includes(a));
  if (mainId) {
    const thermal = mainId === 'optic_thermal';
    const zl = 0.38 + Math.min(8, SCOPE_ZOOM[mainId] || 1) * 0.022;
    const scZ = -bodyLen * 0.6 - 0.02;
    const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, zl, 12), mat(0x15181b));
    sc.rotation.x = Math.PI / 2;
    sc.position.set(0, 0.24, scZ);
    root.add(sc);
    // 镜筒上的调节旋钮与变倍环
    root.add(box(0.04, 0.055, 0.04, 0x30363b, 0, 0.3, scZ));
    root.add(box(0.05, 0.03, 0.05, 0x30363b, 0.08, 0.24, scZ));
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.071, 0.071, 0.06, 12), mat(0x0a0c0e));
    ring.rotation.x = Math.PI / 2; ring.position.set(0, 0.24, scZ + zl * 0.22); root.add(ring);
    // 镜座
    root.add(box(0.06, 0.1, 0.08, metal, 0, 0.155, scZ));
    root.add(box(0.1, 0.02, 0.16, metal, 0, 0.115, scZ));
    // 镜片：热成像用绿色，其余蓝色
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.062, 14),
      thermal ? mat(0x39d98a, { emissive: 0x0d5a38, transparent: true, opacity: 0.92 })
        : mat(0x2a6fa8, { transparent: true, opacity: 0.85 })
    );
    lens.position.set(0, 0.24, scZ + zl * 0.5 + 0.002);
    root.add(lens);
    if (thermal) root.add(box(0.1, 0.08, 0.14, 0x232a26, 0, 0.24, scZ - zl * 0.5 - 0.06));
  } else if (has('optic_holo')) {
    root.add(box(0.1, 0.1, 0.14, 0x1a1d20, 0, 0.19, -bodyLen * 0.45));
    const frame = box(0.13, 0.12, 0.02, 0x0d0f11, 0, 0.25, -bodyLen * 0.45 - 0.05);
    root.add(frame);
    root.add(box(0.11, 0.008, 0.008, 0x20262b, 0, 0.25, -bodyLen * 0.45 - 0.065));
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.012, 8), mat(0xff4444, { emissive: 0xff2222 }));
    dot.position.set(0, 0.25, -bodyLen * 0.45 - 0.062);
    root.add(dot);
  } else if (has('optic_red')) {
    root.add(box(0.09, 0.06, 0.11, 0x1a1d20, 0, 0.17, -bodyLen * 0.5));
    const frame = box(0.11, 0.1, 0.015, 0x0d0f11, 0, 0.23, -bodyLen * 0.5);
    root.add(frame);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.014, 8), mat(0xff3333, { emissive: 0xff1111 }));
    dot.position.set(0, 0.23, -bodyLen * 0.5 - 0.01);
    root.add(dot);
  } else if (cat !== 'PISTOL' && cat !== 'SNIPER') {
    // 机械瞄具：准星两侧护翼 + 缺口照门
    root.add(box(0.03, 0.06, 0.03, metal, 0, 0.25, -bodyLen * 0.85 - bLen * 0.3));
    root.add(box(0.012, 0.05, 0.012, metal, -0.025, 0.25, -bodyLen * 0.85 - bLen * 0.3));
    root.add(box(0.012, 0.05, 0.012, metal, 0.025, 0.25, -bodyLen * 0.85 - bLen * 0.3));
    root.add(box(0.06, 0.045, 0.03, metal, 0, 0.25, -bodyLen * 0.6));
  }

  // ---- 侧置战术瞄具（与主镜共存，按 V / HUD 按钮切换）
  const canted = attachments.find(a => CANTED_IDS.includes(a));
  if (canted) {
    const ox = 0.115, oy = 0.23, oz = -bodyLen * 0.42;
    root.add(box(0.05, 0.06, 0.1, 0x1a1d20, ox, oy - 0.05, oz));
    root.add(box(0.06, 0.014, 0.14, metal, ox, 0.135, oz));
    if (canted === 'canted_2x' || canted === 'canted_3x') {
      const len = canted === 'canted_3x' ? 0.34 : 0.28;
      const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, len, 10), mat(0x15181b));
      sc.rotation.x = Math.PI / 2;
      sc.position.set(ox, oy + 0.03, oz - 0.04);
      root.add(sc);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.042, 12), mat(0x2a6fa8, { transparent: true, opacity: 0.85 }));
      lens.position.set(ox, oy + 0.03, oz + len * 0.5 - 0.03);
      root.add(lens);
    } else if (canted === 'canted_holo') {
      root.add(box(0.11, 0.11, 0.13, 0x1a1d20, ox, oy, oz - 0.03));
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.014, 8), mat(0xff4444, { emissive: 0xff2222 }));
      dot.position.set(ox, oy, oz - 0.1);
      root.add(dot);
    } else {
      root.add(box(0.09, 0.07, 0.11, 0x1a1d20, ox, oy, oz - 0.02));
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.013, 8), mat(0xff3333, { emissive: 0xff1111 }));
      dot.position.set(ox, oy, oz - 0.08);
      root.add(dot);
    }
  }

  // ---- 下挂
  if (has('laser_tac')) {
    root.add(box(0.06, 0.06, 0.16, 0x1a1d20, 0, -0.03, -bodyLen - bLen * 0.35));
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.004, 6, 4),
      new THREE.MeshBasicMaterial({ color: 0xff2244, transparent: true, opacity: 0.5 })
    );
    beam.rotation.x = Math.PI / 2;
    beam.position.set(0, -0.03, -bodyLen - bLen * 0.35 - 3);
    root.add(beam);
  }
  if (has('ub_light')) {
    root.add(box(0.07, 0.07, 0.19, 0x20252a, 0.11, -0.015, -bodyLen - bLen * 0.25));
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.032, 12),
      mat(0xfff2c4, { emissive: 0xffe6a0, emissiveIntensity: 0.6 }));
    lamp.rotation.y = Math.PI;
    lamp.position.set(0.11, -0.015, -bodyLen - bLen * 0.25 - 0.1);
    root.add(lamp);
  }
  if (has('foregrip_bipod') || has('grip_vert') || has('grip_ang') || has('grip_heavy') || has('grip_pro')) {
    const z = -bodyLen - bLen * 0.3;
    if (has('foregrip_bipod')) {
      root.add(box(0.07, 0.06, 0.07, 0x1a1d20, 0, -0.12, z));
      root.add(box(0.02, 0.24, 0.02, metal, -0.07, -0.22, z));
      root.add(box(0.02, 0.24, 0.02, metal, 0.07, -0.22, z));
    } else {
      const heavy = has('grip_heavy');
      root.add(box(heavy ? 0.1 : 0.07, heavy ? 0.24 : 0.2, 0.08, 0x1a1d20, 0, -0.13, z));
      if (has('grip_ang')) root.add(box(0.075, 0.05, 0.14, 0x1a1d20, 0, -0.2, z - 0.05));
      if (heavy) gripRidges(root, -0.07, z - 0.042, 3, 0.095);
    }
  }

  // ---- 武器专属配件：金色铭牌 + 各槽位专属造型，安装后第一人称和预览都能看到
  const gold = 0xd9a441, brass = 0xb08b3e;
  attachments.filter(id => id.startsWith('ex_')).forEach(id => {
    const def = ATTACHMENTS.find(a => a.id === id);
    const slot = def ? def.slot : '';

    if (id === 'ex_minigun_drum') {
      // 加特林专属巨型弹鼓 + 六条供弹链
      const bigDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.26, 16), mat(0x2b3024));
      bigDrum.rotation.z = Math.PI / 2;
      bigDrum.position.set(0.2, -0.2, -bodyLen * 0.5);
      root.add(bigDrum);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.28, 12), mat(brass));
      cap.rotation.z = Math.PI / 2; cap.position.copy(bigDrum.position); root.add(cap);
      for (let i = 0; i < 6; i++) {
        const belt = box(0.035, 0.035, 0.34, brass, 0.16, -0.05 + i * 0.035, -bodyLen * 0.5 - 0.12 + i * 0.012);
        belt.rotation.x = 0.12 * i;
        root.add(belt);
      }
      root.add(box(0.18, 0.05, 0.34, gold, 0.2, 0.12, -bodyLen * 0.5));
      return;
    }
    if (id === 'ex_minigun_motor') {
      root.add(box(0.24, 0.22, 0.42, shade(c2, 1.2), 0, 0.02, -bodyLen * 0.22));
      for (let i = 0; i < 6; i++) root.add(box(0.25, 0.012, 0.028, gold, 0, 0.14, -bodyLen * 0.36 + i * 0.06));
      return;
    }
    if (id === 'ex_minigun_ammo') {
      for (let i = 0; i < 8; i++) root.add(box(0.06, 0.03, 0.05, brass, 0.14, -0.08 - i * 0.02, -bodyLen * 0.5 - i * 0.03));
      return;
    }
    if (id === 'ex_rpg_warhead') {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 12), mat(0xd94a2a, { emissive: 0x3a0d05 }));
      tip.rotation.x = -Math.PI / 2;
      tip.position.set(0, 0.05, -2.02);
      root.add(tip);
      return;
    }
    if (id === 'ex_quad_rack') {
      root.add(box(0.52, 0.06, 0.5, gold, 0, 0.25, -0.7));
      root.add(box(0.52, 0.06, 0.5, gold, 0, -0.2, -0.7));
      return;
    }
    if (id === 'ex_spec_rail') {
      for (let i = 0; i < 4; i++) {
        const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 10),
          mat(0x9b6bff, { emissive: 0x4a20a0 }));
        coil.rotation.x = Math.PI / 2;
        coil.position.set(0, 0.06, -bodyLen - bLen * (0.2 + i * 0.2));
        root.add(coil);
      }
      return;
    }
    if (id === 'ex_spec_plasma') {
      const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 10),
        mat(0x35d8ff, { emissive: 0x0a6a8a }));
      cell.position.set(0.13, -0.12, -bodyLen * 0.5);
      root.add(cell);
      return;
    }

    // 其余专属件：按槽位给出可辨识的金色造型
    if (slot === '枪管') {
      [0.25, 0.55].forEach(f => {
        const r = new THREE.Mesh(new THREE.CylinderGeometry(bR * 1.55, bR * 1.55, 0.035, 10), mat(gold));
        r.rotation.x = Math.PI / 2;
        r.position.set(0, 0.06, -bodyLen - bLen * f);
        root.add(r);
      });
    } else if (slot === '枪口') {
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2;
        root.add(box(0.02, 0.02, 0.14, gold,
          Math.cos(a) * 0.075, 0.06 + Math.sin(a) * 0.075, muzzleZ + 0.07));
      }
    } else if (slot === '弹匣') {
      root.add(box(0.16, 0.035, 0.12, gold, 0, -0.36, -bodyLen * 0.52));
      root.add(box(0.012, 0.18, 0.02, brass, 0.075, -0.24, -bodyLen * 0.52));
    } else if (slot === '瞄具') {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.03, 12), mat(gold));
      r.rotation.x = Math.PI / 2;
      r.position.set(0, 0.24, -bodyLen * 0.6 + 0.12);
      root.add(r);
    } else if (slot === '侧瞄具') {
      root.add(box(0.04, 0.05, 0.12, gold, 0.15, 0.23, -bodyLen * 0.42));
    } else if (slot === '握把') {
      root.add(box(0.012, 0.16, 0.06, gold, 0.06, -0.25, 0.04));
    } else if (slot === '下挂') {
      root.add(box(0.08, 0.07, 0.14, gold, 0.11, -0.06, -bodyLen - bLen * 0.28));
    } else if (slot === '枪托') {
      const sl = has('stock_light') || has('stock_folding') ? 0.52 : 0.7;
      root.add(box(0.15, 0.22, 0.03, gold, 0, -0.02, sl + 0.09));
    } else if (slot === '弹药') {
      root.add(box(0.13, 0.12, 0.16, brass, -0.13, -0.06, 0.18));
      root.add(box(0.135, 0.015, 0.17, gold, -0.13, 0.01, 0.18));
    }
  });

  root.traverse(o => { if (o.isMesh) o.castShadow = true; });

  root.userData.muzzleZ = muzzleZ;
  // 枪口锚点：放在枪管最前端，供第一人称火焰特效精确定位
  // 加特林 / 转管武器用旋转轮盘中心，普通枪用枪口制退器前端
  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(0, 0.06, muzzleZ - (w.id === 'heavy_minigun' ? 0.02 : 0.12));
  root.add(muzzleAnchor);
  root.userData.muzzleAnchor = muzzleAnchor;
  return root;
}

/* 文字精灵：靶场距离牌 / 伤害数字共用 */
function makeTextSprite(text, color = '#ffb020', size = 72) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.font = `bold ${size}px "Noto Sans SC", system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.strokeText(text, 128, 64);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 64);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthTest: false, depthWrite: false
  }));
  spr.userData.texture = tex;
  return spr;
}

/* 靶场靶子：方板 + 同心环 + 支架 */
function buildTarget() {
  const g = new THREE.Group();
  const faceMat = new THREE.MeshLambertMaterial({ color: 0xf2ede2 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.0, 0.16), faceMat);
  board.position.set(0, 1.35, 0);
  board.castShadow = true;
  g.add(board);
  const rings = [
    { r: 0.82, c: 0x2f5c8a }, { r: 0.58, c: 0xffffff },
    { r: 0.38, c: 0xd93a2a }, { r: 0.18, c: 0xffffff },
  ];
  rings.forEach(({ r, c }) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.08, r, 20),
      new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
    ring.position.set(0, 1.35, -0.09);
    g.add(ring);
  });
  const bull = new THREE.Mesh(new THREE.CircleGeometry(0.08, 16),
    new THREE.MeshBasicMaterial({ color: 0xd93a2a, side: THREE.DoubleSide }));
  bull.position.set(0, 1.35, -0.1);
  g.add(bull);
  g.add(box(0.12, 0.45, 0.12, 0x3a3f42, 0, 0.22, 0));
  g.add(box(1.2, 0.08, 0.5, 0x33383b, 0, 0.04, 0));
  g.userData.faceMat = faceMat;
  return g;
}

/* -------------------------------------------------------------
   第一人称手臂（持枪）
   ------------------------------------------------------------- */
function buildArms() {
  const g = new THREE.Group();
  const skin = 0xd4a074, sleeve = 0x2f3a44, glove = 0x1b2227;

  const rArm = new THREE.Group();
  rArm.add(box(0.1, 0.1, 0.3, sleeve, 0, 0, 0.15));
  rArm.add(box(0.095, 0.095, 0.11, glove, 0, -0.01, -0.03));
  rArm.position.set(0.085, -0.15, 0.1);
  rArm.rotation.set(-0.3, 0.1, 0);
  g.add(rArm);

  const lArm = new THREE.Group();
  lArm.add(box(0.1, 0.1, 0.34, sleeve, 0.15, -0.13, 0.28));
  lArm.add(box(0.095, 0.095, 0.12, glove, 0.085, -0.075, 0.0));
  lArm.position.set(-0.14, 0.0, 0);
  g.add(lArm);
  g.userData.leftArm = lArm;

  return g;
}

/* -------------------------------------------------------------
   敌人：方块人 + 装备
   ------------------------------------------------------------- */
const BOT_PALETTES = [
  { body: 0x8e3f3f, head: 0xc46a4a, pants: 0x2f2f35, accent: 0xff6b3d },
  { body: 0x2f5f8e, head: 0x9aa7b5, pants: 0x22262b, accent: 0x4fc3f7 },
  { body: 0x3f6b3f, head: 0x6b7a52, pants: 0x2a2f26, accent: 0x9ccc65 },
  { body: 0x5a3f7a, head: 0xb0a0c8, pants: 0x2a2233, accent: 0xba68c8 },
];

function buildBot(pal, scale = 1) {
  const g = new THREE.Group();
  const S = scale;

  const torso = box(0.62 * S, 0.72 * S, 0.34 * S, pal.body, 0, 0.36 * S, 0);
  g.add(torso);
  g.add(box(0.5 * S, 0.4 * S, 0.1 * S, pal.accent, 0, 0.44 * S, -0.19 * S));
  const head = box(0.38 * S, 0.38 * S, 0.38 * S, pal.head, 0, 0.94 * S, 0);
  g.add(head);
  g.add(box(0.42 * S, 0.14 * S, 0.42 * S, pal.pants, 0, 1.11 * S, 0));
  g.add(box(0.28 * S, 0.09 * S, 0.03 * S, 0x111111, 0, 0.92 * S, -0.2 * S));
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06 * S, 0.04 * S, 0.02 * S),
    new THREE.MeshBasicMaterial({ color: pal.accent }));
  eye.position.set(0, 0.95 * S, -0.215 * S);
  g.add(eye);

  const legL = new THREE.Group();
  legL.add(box(0.22 * S, 0.72 * S, 0.24 * S, pal.pants, 0, -0.36 * S, 0));
  legL.position.set(-0.16 * S, 0.02 * S, 0);
  const legR = legL.clone(); legR.position.x = 0.16 * S;
  g.add(legL, legR);

  const armL = new THREE.Group();
  armL.add(box(0.18 * S, 0.6 * S, 0.2 * S, pal.body, 0, -0.3 * S, 0));
  armL.position.set(-0.4 * S, 0.68 * S, 0);
  const armR = armL.clone(); armR.position.x = 0.4 * S;
  g.add(armL, armR);

  const gun = new THREE.Group();
  gun.add(box(0.09 * S, 0.13 * S, 0.7 * S, 0x232629, 0, 0, -0.28 * S));
  gun.add(box(0.08 * S, 0.2 * S, 0.1 * S, 0x1a1d20, 0, -0.12 * S, -0.05 * S));
  gun.position.set(0.42 * S, 0.52 * S, -0.18 * S);
  g.add(gun);

  g.userData = { legL, legR, armL, armR, head, torso, eyeMat: eye.material, gun };
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

/* -------------------------------------------------------------
   掉落物：医疗包 / 口粮 / 弹药 / 金币
   ------------------------------------------------------------- */
function buildPickup(type) {
  const g = new THREE.Group();
  if (type === 'med') {
    g.add(box(0.42, 0.3, 0.34, 0xe8eef2));
    g.add(box(0.44, 0.09, 0.1, 0xd23b3b, 0, 0.02, 0));
    g.add(box(0.1, 0.09, 0.36, 0xd23b3b, 0, 0.2, 0));
  } else if (type === 'food') {
    g.add(box(0.38, 0.28, 0.3, 0xd9a441));
    g.add(box(0.4, 0.06, 0.32, 0x8b5e22, 0, 0.14, 0));
    g.add(box(0.1, 0.1, 0.32, 0x6fca4a, 0.12, -0.02, 0));
  } else if (type === 'ammo') {
    g.add(box(0.34, 0.22, 0.26, 0x556b2f));
    g.add(box(0.36, 0.05, 0.28, 0x2f3d1a, 0, 0.11, 0));
  } else if (type === 'cash') {
    g.add(box(0.3, 0.1, 0.2, 0x3ec46d));
    g.add(box(0.12, 0.12, 0.12, 0xffd54f, 0, 0.06, 0));
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

/* 创口/血雾粒子贴图 */
function makeSoftTexture() {  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grd = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/* -------------------------------------------------------------
   玩家本体（第三人称 / 第二人称可见）
   与 buildBot 同一套骨架，配色固定为玩家蓝灰战术服
   ------------------------------------------------------------- */
function buildPlayerBody() {
  const pal = { body: 0x36485c, head: 0xc8a078, pants: 0x232b33, accent: 0x3fa9f5 };
  const g = buildBot(pal, 1.0);
  // 玩家额外装备：头盔 + 护目镜 + 背包 + 夜视仪挂架
  const head = g.userData.head;
  g.add(box(0.44, 0.16, 0.44, 0x2b3641, 0, 1.13, 0));
  g.add(box(0.46, 0.05, 0.46, 0x1d262e, 0, 1.21, 0));
  g.add(box(0.32, 0.09, 0.04, 0x0e1216, 0, 0.97, -0.2));
  // 护目镜镜片（发蓝光）
  const lens = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.02),
    new THREE.MeshBasicMaterial({ color: 0x3fa9f5 }));
  lens.position.set(0, 0.99, -0.205);
  g.add(lens);
  g.userData.goggleLens = lens;
  // 背包
  g.add(box(0.46, 0.5, 0.2, 0x2a333d, 0, 0.44, 0.25));
  g.add(box(0.5, 0.08, 0.22, 0x1d252d, 0, 0.68, 0.25));
  // 夜视仪（默认隐藏，开夜视时显示）
  const nvg = new THREE.Group();
  nvg.add(box(0.34, 0.1, 0.12, 0x14181b, 0, 0, -0.06));
  [-0.09, 0.09].forEach(x => {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8), mat(0x1b2228));
    tube.rotation.x = Math.PI / 2;
    tube.position.set(x, 0.02, -0.16);
    nvg.add(tube);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.042, 10),
      new THREE.MeshBasicMaterial({ color: 0x7bff9a }));
    glow.position.set(x, 0.02, -0.232);
    nvg.add(glow);
  });
  nvg.position.set(0, 1.12, -0.2);
  nvg.visible = false;
  g.add(nvg);
  g.userData.nvg = nvg;

  // 第三人称时手里的枪（简化模型，避免遮挡视野）
  const gunGrp = new THREE.Group();
  gunGrp.add(box(0.08, 0.12, 0.62, 0x232629, 0, 0, -0.26));
  gunGrp.add(box(0.07, 0.18, 0.09, 0x1a1d20, 0, -0.1, -0.04));
  gunGrp.add(box(0.06, 0.16, 0.09, 0x1a1d20, 0, -0.1, 0.14));
  gunGrp.add(box(0.05, 0.05, 0.16, 0x101316, 0, 0.09, -0.14));
  gunGrp.position.set(0.4, 0.66, -0.16);
  gunGrp.rotation.y = -0.1;
  g.add(gunGrp);
  g.userData.gun = gunGrp;

  g.userData.eyeMat.color.setHex(0x3fa9f5);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

/* -------------------------------------------------------------
   载具模型
   ------------------------------------------------------------- */
function buildVehicleModel(id) {
  const def = (typeof VEHICLES !== 'undefined' ? VEHICLES.find(v => v.id === id) : null) || {};
  const c1 = def.color || 0x3f4a52, c2 = def.color2 || 0x232a30;
  const g = new THREE.Group();
  const glass = 0x1d2c33, metal = 0x2b3138, dark = 0x11161a;

  const rotor = (y, r, blades, col) => {
    const grp = new THREE.Group();
    grp.add(cyl(0.06, 0.06, 0.1, metal, 0, 0, 0, 6));
    for (let i = 0; i < blades; i++) {
      const a = i / blades * Math.PI * 2;
      const b = box(r * 2, 0.025, 0.16, col, 0, 0, 0);
      b.rotation.y = a;
      grp.add(b);
    }
    grp.position.set(0, y, 0);
    return grp;
  };

  if (id === 'heli_ah' || id === 'heli_light') {
    const heavy = id === 'heli_ah';
    const L = heavy ? 4.4 : 3.6;
    const bodyW = heavy ? 1.1 : 0.95;
    // 机身
    g.add(box(bodyW, 1.0, L, c1, 0, 0, 0));
    g.add(box(bodyW * 0.86, 0.42, L * 0.9, shade(c1, 1.12), 0, 0.62, 0));
    // 机鼻
    const nose = box(bodyW * 0.9, 0.72, 1.0, shade(c1, 0.92), 0, -0.05, -L * 0.62);
    g.add(nose);
    // 座舱玻璃
    g.add(box(bodyW * 0.82, 0.6, 0.14, glass, 0, 0.32, -L * 0.5));
    g.add(box(0.06, 0.56, 0.9, glass, bodyW * 0.42, 0.28, -L * 0.3));
    g.add(box(0.06, 0.56, 0.9, glass, -bodyW * 0.42, 0.28, -L * 0.3));
    // 尾梁 + 垂尾 + 尾桨
    g.add(box(bodyW * 0.34, 0.34, L * 0.72, c2, 0, 0.14, L * 0.78));
    g.add(box(0.1, 0.72, 0.5, c1, 0, 0.42, L * 1.1));
    const tailRotor = rotor(0.14, 0.5, 2, dark);
    tailRotor.rotation.z = Math.PI / 2;
    tailRotor.position.set(0.1, 0.32, L * 1.1);
    g.add(tailRotor);
    g.userData.tailRotor = tailRotor;
    // 主旋翼
    const mainRotor = rotor(1.0, heavy ? 2.5 : 2.0, 4, dark);
    mainRotor.position.set(0, 1.0, 0);
    g.add(mainRotor);
    g.userData.rotor = mainRotor;
    g.add(cyl(0.09, 0.07, 0.3, metal, 0, 0.86, 0, 6));
    // 起落架
    [-1, 1].forEach(s => {
      g.add(box(0.1, 0.1, L * 0.8, metal, s * bodyW * 0.55, -0.66, 0));
      g.add(box(0.08, 0.5, 0.08, metal, s * bodyW * 0.55, -0.44, -L * 0.28));
      g.add(box(0.08, 0.5, 0.08, metal, s * bodyW * 0.55, -0.44, L * 0.28));
    });
    // 短翼 + 挂架
    if (heavy) {
      g.add(box(4.0, 0.1, 0.62, c2, 0, 0.1, -0.1));
      [-1.65, -0.95, 0.95, 1.65].forEach(x => {
        g.add(box(0.16, 0.16, 0.5, metal, x, -0.06, -0.1));
      });
      // 火箭巢
      [-1.65, 1.65].forEach(x => {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.62, 10), mat(0x39423a));
        pod.rotation.x = Math.PI / 2;
        pod.position.set(x, -0.22, -0.12);
        g.add(pod);
        for (let i = 0; i < 4; i++) {
          const hole = new THREE.Mesh(new THREE.CircleGeometry(0.05, 6), mat(0x080a0b));
          hole.position.set(x - 0.12 + (i % 2) * 0.24, -0.22 - 0.12 + Math.floor(i / 2) * 0.24, -0.44);
          hole.rotation.y = Math.PI;
          g.add(hole);
        }
      });
      // 机炮
      g.add(box(0.24, 0.24, 0.5, metal, 0, -0.62, -L * 0.5));
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 8), mat(0x1a1e21));
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, -0.62, -L * 0.5 - 0.6);
      g.add(barrel);
    } else {
      // 轻型直升机：滑橇 + 侧挂小吊舱
      [-1, 1].forEach(s => {
        g.add(box(0.1, 0.08, L * 0.9, metal, s * bodyW * 0.5, -0.72, 0));
        g.add(box(0.08, 0.4, 0.08, metal, s * bodyW * 0.5, -0.52, -L * 0.25));
        g.add(box(0.08, 0.4, 0.08, metal, s * bodyW * 0.5, -0.52, L * 0.25));
      });
      g.add(box(0.3, 0.22, 0.5, shade(c2, 1.3), 0, -0.42, -0.2));
    }
    g.userData.kind = 'air';
  } else if (id === 'jet_f22') {
    const L = 5.6;
    // 主机身（梯形近似：用几段不同宽度的方块拼）
    g.add(box(1.0, 0.52, L, c1, 0, 0, 0));
    g.add(box(0.72, 0.3, L * 0.55, shade(c1, 1.1), 0, 0.3, -L * 0.1));
    // 机鼻锥
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.6, 4), mat(shade(c1, 0.9)));
    nose.rotation.x = -Math.PI / 2;
    nose.rotation.y = Math.PI / 4;
    nose.position.set(0, 0, -L * 0.5 - 0.7);
    g.add(nose);
    // 座舱盖
    g.add(box(0.62, 0.34, 1.3, glass, 0, 0.42, -L * 0.16));
    g.add(box(0.5, 0.06, 1.0, shade(c1, 1.2), 0, 0.6, -L * 0.2));
    // 主翼（后掠）
    [-1, 1].forEach(s => {
      const wing = box(2.1, 0.1, 1.1, c1, s * 1.5, -0.02, 0.1);
      wing.rotation.y = s * -0.34;
      g.add(wing);
      // 翼尖挂架 + 导弹
      g.add(box(0.14, 0.14, 0.7, metal, s * 2.42, -0.08, 0.4));
      const msl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.9, 8), mat(0xb9c0c6));
      msl.rotation.x = Math.PI / 2;
      msl.position.set(s * 2.42, -0.2, 0.4);
      g.add(msl);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 8), mat(0x8b949b));
      tip.rotation.x = -Math.PI / 2;
      tip.position.set(s * 2.42, -0.2, -0.15);
      g.add(tip);
      // 尾翼
      const tail = box(0.9, 0.08, 0.7, c1, s * 0.62, 0.02, L * 0.42);
      tail.rotation.y = s * -0.3;
      g.add(tail);
      const fin = box(0.08, 0.7, 0.8, c1, s * 0.42, 0.42, L * 0.36);
      fin.rotation.z = s * 0.28;
      g.add(fin);
    });
    // 垂尾
    [-1, 1].forEach(s => {
      const vf = box(0.08, 0.62, 0.72, shade(c1, 1.15), s * 0.3, 0.46, L * 0.4);
      vf.rotation.z = s * 0.2;
      g.add(vf);
    });
    // 双发喷口
    [-1, 1].forEach(s => {
      const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.5, 10), mat(0x2a2f34));
      noz.rotation.x = Math.PI / 2;
      noz.position.set(s * 0.28, 0, L * 0.52);
      g.add(noz);
      const glow = new THREE.Mesh(new THREE.CircleGeometry(0.22, 10),
        new THREE.MeshBasicMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.85 }));
      glow.position.set(s * 0.28, 0, L * 0.76);
      g.add(glow);
    });
    // 腹下武器舱
    g.add(box(0.7, 0.16, 1.6, shade(c2, 1.2), 0, -0.32, 0.1));
    g.userData.kind = 'air';
  } else if (id === 'tank_mb') {
    // 履带
    [-1, 1].forEach(s => {
      g.add(box(0.56, 0.62, 3.6, 0x1c2228, s * 1.0, -0.28, 0));
      for (let i = 0; i < 7; i++) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.6, 10), mat(0x30383f));
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(s * 1.0, -0.3, -1.4 + i * 0.47);
        g.add(wheel);
      }
      // 履带板
      for (let i = 0; i < 12; i++) {
        g.add(box(0.6, 0.06, 0.24, 0x0d1114, s * 1.0, 0.03, -1.7 + i * 0.31));
      }
    });
    // 车体
    g.add(box(2.5, 0.72, 3.9, c1, 0, 0.28, 0));
    g.add(box(2.3, 0.16, 3.6, shade(c1, 1.15), 0, 0.68, 0));
    // 前装甲斜板
    const glacis = box(2.4, 0.5, 0.7, shade(c1, 1.05), 0, 0.22, -2.05);
    glacis.rotation.x = -0.5;
    g.add(glacis);
    // 侧裙板
    [-1, 1].forEach(s => g.add(box(0.08, 0.5, 3.4, shade(c2, 1.2), s * 1.3, 0.05, 0)));
    // 炮塔
    const turret = new THREE.Group();
    turret.add(box(1.7, 0.62, 2.0, c1, 0, 0, 0));
    turret.add(box(1.5, 0.2, 1.8, shade(c1, 1.2), 0, 0.4, 0));
    // 炮塔侧储物筐
    [-1, 1].forEach(s => {
      turret.add(box(0.16, 0.36, 1.1, 0x2b3238, s * 0.92, -0.05, 0.1));
      turret.add(box(0.2, 0.04, 1.15, metal, s * 0.92, 0.14, 0.1));
    });
    // 主炮
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.2, 10), mat(0x39424a));
    gun.rotation.x = Math.PI / 2;
    gun.position.set(0, 0.02, -2.4);
    turret.add(gun);
    turret.add(box(0.34, 0.34, 0.5, metal, 0, 0.02, -1.1));
    // 炮口制退器
    turret.add(box(0.26, 0.26, 0.3, dark, 0, 0.02, -3.95));
    // 车长机枪
    turret.add(box(0.3, 0.24, 0.34, 0x1e2429, 0.55, 0.6, 0.2));
    const mg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 8), mat(0x151a1e));
    mg.rotation.x = Math.PI / 2;
    mg.position.set(0.55, 0.66, -0.3);
    turret.add(mg);
    // 烟幕弹发射器
    [-0.5, -0.34, 0.34, 0.5].forEach(x => {
      const sm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 8), mat(0x252b30));
      sm.rotation.x = Math.PI / 2;
      sm.position.set(x, 0.24, -1.0);
      turret.add(sm);
    });
    turret.position.set(0, 0.98, 0.1);
    turret.userData.isTurret = true;
    g.add(turret);
    g.userData.turret = turret;
    // 天线
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.2, 4), mat(0x1a1e22));
    ant.position.set(-0.7, 1.4, 0.7);
    g.add(ant);
    g.userData.kind = 'ground';
  } else if (id === 'atv') {
    // 车架
    g.add(box(1.3, 0.16, 2.4, c2, 0, 0.42, 0));
    g.add(box(1.1, 0.34, 1.0, c1, 0, 0.6, -0.1));
    // 座椅
    g.add(box(0.9, 0.18, 0.7, 0x22282d, 0, 0.78, 0.15));
    g.add(box(0.9, 0.4, 0.14, 0x22282d, 0, 0.98, 0.5));
    // 前挡泥板 + 车头
    g.add(box(1.28, 0.14, 0.7, shade(c1, 1.1), 0, 0.62, -1.0));
    g.add(box(0.9, 0.2, 0.16, 0x14191d, 0, 0.78, -1.3));
    // 车把
    g.add(box(1.0, 0.06, 0.06, metal, 0, 1.02, -0.72));
    [-1, 1].forEach(s => g.add(box(0.1, 0.08, 0.1, 0x0e1215, s * 0.46, 1.02, -0.72)));
    // 四轮
    [[-0.78, -0.95], [0.78, -0.95], [-0.78, 1.0], [0.78, 1.0]].forEach(([x, z]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.34, 12), mat(0x14181b));
      w.rotation.z = Math.PI / 2;
      w.position.set(x, 0.44, z);
      g.add(w);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.36, 8), mat(0x8b949b));
      hub.rotation.z = Math.PI / 2;
      hub.position.set(x, 0.44, z);
      g.add(hub);
    });
    // 货架
    g.add(box(0.9, 0.06, 0.6, metal, 0, 0.9, 0.95));
    g.userData.kind = 'ground';
  } else if (id === 'bike') {
    // 前后轮
    [[-0.85, 0.36], [0.85, 0.4]].forEach(([z, r]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.16, 14), mat(0x14181b));
      w.rotation.z = Math.PI / 2;
      w.position.set(0, r, z);
      g.add(w);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 8), mat(0x9aa3ab));
      hub.rotation.z = Math.PI / 2;
      hub.position.set(0, r, z);
      g.add(hub);
    });
    // 车架
    g.add(box(0.22, 0.22, 1.5, c1, 0, 0.62, 0));
    g.add(box(0.34, 0.36, 0.7, c1, 0, 0.78, -0.15));
    // 油箱
    g.add(box(0.4, 0.3, 0.62, shade(c1, 1.18), 0, 0.92, -0.05));
    // 座椅
    g.add(box(0.34, 0.14, 0.7, 0x1c2126, 0, 0.96, 0.42));
    // 尾部整流罩
    g.add(box(0.32, 0.24, 0.6, shade(c1, 0.9), 0, 0.92, 0.85));
    // 前叉 + 车把
    [-1, 1].forEach(s => {
      const fork = box(0.07, 0.9, 0.07, metal, s * 0.12, 0.62, -0.72);
      fork.rotation.x = -0.28;
      g.add(fork);
    });
    g.add(box(0.62, 0.06, 0.06, metal, 0, 1.06, -0.6));
    [-1, 1].forEach(s => g.add(box(0.09, 0.07, 0.09, 0x0e1215, s * 0.28, 1.06, -0.6)));
    // 排气
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.9, 8), mat(0x8b949b));
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(0.2, 0.55, 0.5);
    g.add(pipe);
    g.userData.kind = 'ground';
  }

  // 载具整体放大：外层 g 保持 1:1（位置/旋转逻辑不变），内层统一放大
  // 这样 userData.rotor / turret / gun 的引用依旧有效
  const VEHICLE_MODEL_SCALE = 1.32;
  const shell = new THREE.Group();
  shell.scale.setScalar(VEHICLE_MODEL_SCALE);
  while (g.children.length) shell.add(g.children[0]);
  g.add(shell);

  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData.vehicleId = id;
  g.userData.modelScale = VEHICLE_MODEL_SCALE;
  return g;
}

