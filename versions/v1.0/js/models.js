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

/* -------------------------------------------------------------
   构建一把枪的 3D 模型。枪口朝 -Z，原点在握把位置
   ------------------------------------------------------------- */
function buildGunModel(w, attachments = []) {
  const root = new THREE.Group();
  const c1 = w.color, c2 = w.color2;
  const metal = 0x1b1e21, darkBlack = 0x0e1012;
  const cat = w.cat;
  const has = id => attachments.includes(id);

  // ---- 机匣尺寸
  const bodyLen = cat === 'SNIPER' ? 1.55 : cat === 'HEAVY' ? 1.4 : cat === 'LMG' ? 1.35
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
  let barrelLen = cat === 'SNIPER' ? 1.5 : cat === 'HEAVY' ? 1.25 : cat === 'LMG' ? 1.15
    : cat === 'PISTOL' ? 0.28 : cat === 'SHOTGUN' ? 0.85 : cat === 'SMG' ? 0.5 : 0.9;
  let bR = cat === 'LMG' || cat === 'SNIPER' ? 0.055 : cat === 'PISTOL' ? 0.032 : 0.042;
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

  // ---- 枪口装置
  const muzzleZ = -bodyLen - bLen + 0.02;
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
    if (cat === 'SNIPER') {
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

  // ---- 重武器专属造型
  if (w.id === 'heavy_minigun') {
    const spinGroup = new THREE.Group();
    const barrelZ = -bodyLen - bLen * 0.5 + 0.02;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      const bb = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, bLen, 6), mat(0x2b2f28));
      bb.rotation.x = Math.PI / 2;
      bb.position.set(Math.cos(a) * 0.085, 0.06 + Math.sin(a) * 0.085, barrelZ);
      spinGroup.add(bb);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 10), mat(0x1b1e1a));
    hub.rotation.x = Math.PI / 2;
    hub.position.set(0, 0.06, -bodyLen - 0.08);
    spinGroup.add(hub);
    root.add(spinGroup);
    root.userData.spinGroup = spinGroup;
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.13, 12), mat(c2));
    drum.rotation.z = Math.PI / 2;
    drum.position.set(0.14, -0.16, -bodyLen * 0.45);
    root.add(drum);
    root.add(box(0.09, 0.3, 0.14, 0x14171a, 0, -0.27, -0.14));
    root.add(box(0.18, 0.14, 0.5, c2, 0, -0.02, 0.42));
    // 电机外壳与散热片
    root.add(box(0.2, 0.2, 0.38, shade(c2, 1.1), 0, 0.02, -bodyLen * 0.25));
    for (let i = 0; i < 4; i++) root.add(box(0.21, 0.012, 0.03, 0x0d1012, 0, 0.125, -bodyLen * 0.36 + i * 0.07));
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
function makeSoftTexture() {
  const c = document.createElement('canvas');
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
