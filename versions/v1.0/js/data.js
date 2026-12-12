/* ===================================================================
   GUNFORCE — 武器 / 改装件 / 护甲 数据表
   20 把枪械 + 9 类改装位 / 64 件配件（含 22 件专属） + 8 种护甲 + 6 款头盔
   =================================================================== */
const CAT = {
  AR: '步枪', SMG: '冲锋枪', LMG: '机枪', SNIPER: '狙击枪',
  DMR: '精确射手步枪', SHOTGUN: '霰弹枪', PISTOL: '手枪', SPECIAL: '特殊武器',
  HEAVY: '重武器'
};

/* 弹药等级：影响伤害、穿透与购买价格 */
const AMMO_TIERS = [
  { id: 'std',  name: 'Mk.I 标准弹',   dmgMul: 1.00, pierceAdd: 0, priceMul: 1.0, color: 0xffcc66, desc: '标准弹，性价比最高' },
  { id: 'hp',   name: 'Mk.II 强化弹',  dmgMul: 1.15, pierceAdd: 0, priceMul: 1.5, color: 0xff8844, desc: '伤害 +15%，适合清兵' },
  { id: 'ap',   name: 'Mk.III 穿甲弹', dmgMul: 1.05, pierceAdd: 1, priceMul: 2.0, color: 0x66ccff, desc: '穿透 +1 人，专打排队的敌人' },
  { id: 'elite',name: 'Mk.IV 特种弹',  dmgMul: 1.32, pierceAdd: 1, priceMul: 2.8, color: 0xff66cc, desc: '伤害 +32% 且穿透 +1，昂贵但强' },
];
function ammoTier(id) { return AMMO_TIERS.find(t => t.id === id) || AMMO_TIERS[0]; }

/* 弹药种类：购买与出库都按这个分类结算 */
const AMMO_LABEL = {
  rifle: '5.56mm 步枪弹', mg: '7.62mm 机枪弹', pistol: '9mm 手枪弹',
  shell: '12 号霰弹', special: '特种能量弹', rocket: '火箭弹'
};
/* 弹药无限供应：同一种补给每买一次，单价永久上涨 500 元 */
const AMMO_PRICE_STEP = 500;
const AMMO_PACKS = [
  { id: 'pk_rifle',  type: 'rifle',  name: '5.56mm 步枪弹 ×300', price: 900,  amount: 300, desc: '步枪 / 冲锋枪 / 狙击通用弹药' },
  { id: 'pk_mg',     type: 'mg',     name: '7.62mm 机枪弹 ×400',  price: 1400, amount: 400, desc: 'MG3 / PKM / 加特林专用弹链' },
  { id: 'pk_pistol', type: 'pistol', name: '9mm 手枪弹 ×180',     price: 500,  amount: 180, desc: '所有手枪的备弹' },
  { id: 'pk_shell',  type: 'shell',  name: '12 号霰弹 ×80',       price: 800,  amount: 80,  desc: '霰弹枪专用弹药' },
  { id: 'pk_special',type: 'special',name: '特种能量弹 ×120',     price: 1600, amount: 120, desc: '电浆枪 / 磁轨炮专用' },
  { id: 'pk_rocket', type: 'rocket', name: '火箭弹 ×8',           price: 3000, amount: 8,   desc: 'RPG / 四联火箭筒专用' },
];
function weaponAmmoType(w) {
  if (w.ammoType) return w.ammoType;
  if (w.cat === 'LMG' || w.cat === 'HEAVY' && w.id !== 'heavy_rpg' && w.id !== 'heavy_quad') return 'mg';
  if (w.cat === 'PISTOL') return 'pistol';
  if (w.cat === 'SHOTGUN') return 'shell';
  if (w.cat === 'SPECIAL') return 'special';
  return 'rifle';
}

/* 难度：0 新兵 / 1 老兵 / 2 精锐 / 3 噩梦
   键名别名，方便外部以字符串指定难度 */
const DIFFICULTY_NAME = {
  rookie: 0, veteran: 1, elite: 2, nightmare: 3,
  新兵: 0, 老兵: 1, 精锐: 2, 噩梦: 3
};

/* 单位：伤害 / 射速(rpm) / 精度(0-1 越小越准) / 射程(米) / 弹匣 / 后坐力 */
const WEAPONS = [
  { id: 'ar_vanguard', name: '先锋 AV-15', cat: 'AR', price: 900, tier: 1,
    dmg: 26, rpm: 620, spread: 0.026, range: 110, mag: 30, recoil: 0.9, reload: 2.1, speed: 1.0,
    pellets: 1, zoom: 1.35, auto: true, color: 0x3d4750, color2: 0x2a3138,
    desc: '最平衡的制式步枪，新手首选。' },

  { id: 'ar_phoenix', name: '凤凰 PH-7', cat: 'AR', price: 2100, tier: 2,
    dmg: 32, rpm: 545, spread: 0.022, range: 125, mag: 30, recoil: 1.05, reload: 2.3, speed: 1.0,
    pellets: 1, zoom: 1.4, auto: true, color: 0x8c3d2a, color2: 0x3a1d14,
    desc: '高伤害战斗步枪，两枪爆头即杀。' },

  { id: 'smg_wasp', name: '黄蜂 WS-9', cat: 'SMG', price: 750, tier: 1,
    dmg: 17, rpm: 950, spread: 0.042, range: 55, mag: 35, recoil: 0.6, reload: 1.7, speed: 1.06,
    pellets: 1, zoom: 1.2, auto: true, color: 0x4a4a2c, color2: 0x22220f,
    desc: '射速极快，近身缠斗利器。' },

  { id: 'smg_vector', name: '游隼 VX-5', cat: 'SMG', price: 1650, tier: 2,
    dmg: 21, rpm: 1200, spread: 0.036, range: 60, mag: 40, recoil: 0.7, reload: 2.0, speed: 1.04,
    pellets: 1, zoom: 1.25, auto: true, color: 0x2f3b47, color2: 0x161d24,
    desc: '每分钟 1200 发的弹雨注射器。' },

  { id: 'lmg_bulwark', name: '壁垒 MG-60', cat: 'LMG', price: 2800, tier: 3,
    dmg: 34, rpm: 480, spread: 0.03, range: 120, mag: 100, recoil: 1.35, reload: 4.2, speed: 0.94,
    pellets: 1, zoom: 1.3, auto: true, color: 0x3b3f3a, color2: 0x1c1f1b,
    desc: '100 发弹链，守点压制无人能挡。' },

  { id: 'sniper_lance', name: '长枪 L-8', cat: 'SNIPER', price: 3200, tier: 3,
    dmg: 145, rpm: 42, spread: 0.002, range: 320, mag: 5, recoil: 2.4, reload: 3.4, speed: 0.9,
    pellets: 1, zoom: 4.2, auto: false, color: 0x24313d, color2: 0x121920,
    desc: '栓动一击必杀，开镜呼吸控制。' },

  { id: 'sniper_viper', name: '毒蛇 VPR-12', cat: 'SNIPER', price: 4400, tier: 4,
    dmg: 190, rpm: 38, spread: 0.0012, range: 400, mag: 5, recoil: 2.6, reload: 3.8, speed: 0.88,
    pellets: 1, zoom: 5.5, auto: false, color: 0x2a3a2e, color2: 0x101a12,
    desc: '顶级反器材狙，可穿透两名敌人。' },

  { id: 'dmr_raptor', name: '猛禽 R-21', cat: 'DMR', price: 2400, tier: 2,
    dmg: 58, rpm: 240, spread: 0.011, range: 200, mag: 20, recoil: 1.5, reload: 2.5, speed: 0.98,
    pellets: 1, zoom: 2.8, auto: false, color: 0x5a4a33, color2: 0x2b2318,
    desc: '半自动中远距离，两发带走一人。' },

  { id: 'shotgun_hammer', name: '铁锤 SG-12', cat: 'SHOTGUN', price: 1100, tier: 1,
    dmg: 16, rpm: 75, spread: 0.11, range: 32, mag: 6, recoil: 2.0, reload: 3.6, speed: 1.0,
    pellets: 9, zoom: 1.1, auto: false, color: 0x4a2f24, color2: 0x24140e,
    desc: '一次喷 9 颗弹丸，五米内无人能挡。' },

  { id: 'shotgun_auto', name: '暴风 AA-20', cat: 'SHOTGUN', price: 2900, tier: 3,
    dmg: 13, rpm: 190, spread: 0.095, range: 34, mag: 8, recoil: 1.6, reload: 3.9, speed: 0.98,
    pellets: 8, zoom: 1.1, auto: true, color: 0x35333a, color2: 0x191a1d,
    desc: '全自动霰弹，清房效率拉满。' },

  { id: 'pistol_sidearm', name: '随行 P-9', cat: 'PISTOL', price: 0, tier: 1,
    dmg: 22, rpm: 420, spread: 0.03, range: 50, mag: 15, recoil: 0.55, reload: 1.4, speed: 1.1,
    pellets: 1, zoom: 1.15, auto: false, color: 0x2d2d33, color2: 0x141418,
    desc: '标配手枪，永远在你腰上。' },

  { id: 'pistol_magnum', name: '重炮 M-44', cat: 'PISTOL', price: 1400, tier: 2,
    dmg: 78, rpm: 150, spread: 0.024, range: 70, mag: 6, recoil: 2.2, reload: 2.6, speed: 1.05,
    pellets: 1, zoom: 1.2, auto: false, color: 0x6b655c, color2: 0x2f2b26,
    desc: '一发入魂的大口径左轮。' },

  { id: 'spec_grenade', name: '榴弹发射器 GL-40', cat: 'SPECIAL', price: 3600, tier: 4,
    dmg: 90, rpm: 55, spread: 0.05, range: 90, mag: 4, recoil: 2.2, reload: 4.0, speed: 0.9,
    pellets: 1, zoom: 1.2, auto: false, color: 0x3a4a2c, color2: 0x18220f,
    explode: 6.5, desc: '抛射榴弹，范围爆炸伤害。' },

  { id: 'spec_plasma', name: '电浆枪 PL-3', cat: 'SPECIAL', price: 4200, tier: 4,
    dmg: 62, rpm: 300, spread: 0.018, range: 150, mag: 30, recoil: 0.8, reload: 2.6, speed: 1.0,
    pellets: 1, zoom: 1.6, auto: true, color: 0x1f4f6b, color2: 0x0d2633,
    plasma: 0x35d8ff, desc: '发射蓝色电浆弹，弹道笔直。' },

  { id: 'spec_rail', name: '磁轨炮 RG-1', cat: 'SPECIAL', price: 5200, tier: 5,
    dmg: 260, rpm: 30, spread: 0.0008, range: 500, mag: 3, recoil: 3.0, reload: 4.4, speed: 0.86,
    pellets: 1, zoom: 6.0, auto: false, color: 0x2f2a4a, color2: 0x141024,
    pierce: 4, beam: 0x9b6bff, desc: '蓄能轨道炮，穿透一整条走廊。' },

  /* ---------- 重武器 ---------- */
  { id: 'heavy_minigun', name: '风暴 M134 加特林', cat: 'HEAVY', price: 12500, tier: 5,
    dmg: 17, rpm: 6000, minRpm: 5000, spinup: 2.5, spread: 0.052, range: 105, mag: 6000,
    recoil: 0.42, reload: 6.0, speed: 0.74, ammoType: 'mg',
    pellets: 1, zoom: 1.2, auto: true, color: 0x4a4f42, color2: 0x22261c,
    desc: '按住左键预热 2.5 秒，六管从 5000 加速到 6000 发/分；标配 6000 发弹鼓。' },

  { id: 'heavy_rpg', name: '破城者 RPG-7', cat: 'HEAVY', price: 13500, tier: 5,
    dmg: 240, rpm: 26, spread: 0.008, range: 180, mag: 1, recoil: 3.4, reload: 4.2,
    speed: 0.86, ammoType: 'rocket', rocket: true, explode: 9.5,
    pellets: 1, zoom: 1.5, auto: false, color: 0x4b5136, color2: 0x232819,
    desc: '单发火箭，9.5 米爆炸范围，一发清理一整排敌人。' },

  { id: 'heavy_quad', name: '雷鸣四联火箭筒', cat: 'HEAVY', price: 14500, tier: 5,
    dmg: 135, rpm: 48, spread: 0.04, range: 160, mag: 4, recoil: 2.8, reload: 5.4,
    speed: 0.82, ammoType: 'rocket', rocket: true, explode: 6.2, volley: 4,
    pellets: 1, zoom: 1.3, auto: false, color: 0x3c4a52, color2: 0x1b2329,
    desc: '一次齐射四枚火箭，适合大面积覆盖与拆除据点。' },

  { id: 'heavy_mg3', name: '怒火 MG3', cat: 'HEAVY', price: 6800, tier: 4,
    dmg: 31, rpm: 900, spread: 0.034, range: 135, mag: 120, recoil: 1.15, reload: 4.6,
    speed: 0.88, ammoType: 'mg',
    pellets: 1, zoom: 1.3, auto: true, color: 0x333a3e, color2: 0x171c1f,
    desc: '高射速通用机枪，弹链供弹，持续压制力极强。' },

  { id: 'heavy_pkm', name: '磐石 PKM', cat: 'HEAVY', price: 7400, tier: 4,
    dmg: 40, rpm: 650, spread: 0.024, range: 165, mag: 100, recoil: 1.28, reload: 4.8,
    speed: 0.86, ammoType: 'mg',
    pellets: 1, zoom: 1.4, auto: true, color: 0x4a4436, color2: 0x231f17,
    desc: '大口径通用机枪，单发伤害高，远距离点射稳定。' },
];

/* ---------- 改装件：每件只影响一类属性 ---------- */
/* 倍镜使用绝对倍率 scopeZoom，开镜时按它计算 FOV 与瞄具 overlay */
const SCOPE_ZOOM = {
  optic_1x: 1, optic_2x: 2, optic_3x: 3, optic_scope: 4,
  optic_5x: 5, optic_6x: 6, optic_7x: 7, optic_8x: 8,
  canted_2x: 2, canted_3x: 3, optic_thermal: 3, ex_dmr_raptor: 2.5,
};
/* 主镜/侧镜分开建模，避免侧 2 倍镜被当成主镜画成一根大筒 */
const MAIN_SCOPE_IDS = ['optic_1x', 'optic_2x', 'optic_3x', 'optic_scope', 'optic_5x', 'optic_6x', 'optic_7x', 'optic_8x', 'optic_thermal', 'ex_dmr_raptor'];
const CANTED_IDS = ['canted_red', 'canted_holo', 'canted_2x', 'canted_3x'];
const ATTACHMENTS = [
  { id: 'muzzle_supp',  slot: '枪口', name: '消音器',  price: 500,  dmg: -0.06, noise: 0.4, desc: '伤害 -6%，开火不再暴露位置' },
  { id: 'muzzle_comp',  slot: '枪口', name: '制退器',  price: 650,  recoil: -0.25, desc: '后坐力 -25%' },
  { id: 'muzzle_long',  slot: '枪口', name: '加长枪管', price: 800, range: 0.30, desc: '有效射程 +30%' },
  { id: 'muzzle_brake', slot: '枪口', name: '枪口加速器', price: 900, rpm: 0.08, desc: '射速 +8%' },
  { id: 'muzzle_flash', slot: '枪口', name: '消焰器',   price: 420, recoil: -0.10, desc: '抑制枪口火焰，后坐力 -10%' },
  { id: 'muzzle_heavy', slot: '枪口', name: '重型制退器', price: 980, recoil: -0.35, speed: -0.02, desc: '后坐力 -35%，略微降低机动' },

  { id: 'barrel_heavy', slot: '枪管', name: '重型枪管', price: 780, range: 0.12, recoil: -0.15, speed: -0.03, desc: '射程 +12%，后坐力 -15%，机动 -3%' },
  { id: 'barrel_short', slot: '枪管', name: '短突击枪管', price: 620, range: -0.12, speed: 0.08, desc: '机动 +8%，射程 -12%，适合近战' },

  { id: 'mag_ext',   slot: '弹匣', name: '扩容弹匣', price: 450, mag: 0.4,  desc: '弹匣容量 +40%' },
  { id: 'mag_quick',  slot: '弹匣', name: '快拔弹匣', price: 550, reload: -0.25, desc: '换弹时间 -25%' },
  { id: 'mag_drum',   slot: '弹匣', name: '弹鼓',     price: 1200, mag: 1.0, reload: 0.25, speed: -0.05, desc: '弹匣 +100%，换弹更慢' },
  { id: 'mag_belt',   slot: '弹匣', name: '弹链盒',   price: 950, mag: 0.8, reload: 0.12, speed: -0.02, desc: '弹匣 +80%，换弹略慢，持续压制' },

  { id: 'optic_red',  slot: '瞄具', name: '红点镜',   price: 350, spread: 0.90, desc: '散布 -10%' },
  { id: 'optic_holo', slot: '瞄具', name: '全息镜',   price: 700, spread: 0.85, zoom: 0.15, desc: '散布 -15%，倍率略增' },
  { id: 'optic_1x',   slot: '瞄具', name: '1 倍镜',   price: 380, scopeZoom: 1, spread: 0.94, desc: '无放大，开阔视野快速瞄准' },
  { id: 'optic_2x',   slot: '瞄具', name: '2 倍镜',   price: 560, scopeZoom: 2, spread: 0.92, desc: '近距离精确射击' },
  { id: 'optic_3x',   slot: '瞄具', name: '3 倍镜',   price: 820, scopeZoom: 3, spread: 0.90, desc: '中距离通用倍镜' },
  { id: 'optic_scope',slot: '瞄具', name: '4 倍镜',   price: 1100, scopeZoom: 4, spread: 0.92, desc: '经典中远距离倍镜' },
  { id: 'optic_5x',   slot: '瞄具', name: '5 倍镜',   price: 1350, scopeZoom: 5, spread: 0.88, desc: '远距离压制' },
  { id: 'optic_6x',   slot: '瞄具', name: '6 倍镜',   price: 1600, scopeZoom: 6, spread: 0.86, desc: '精确射手首选' },
  { id: 'optic_7x',   slot: '瞄具', name: '7 倍镜',   price: 1850, scopeZoom: 7, spread: 0.84, desc: '超远距离观察与射击' },
  { id: 'optic_8x',   slot: '瞄具', name: '8 倍镜',   price: 2200, scopeZoom: 8, spread: 0.82, desc: '极限倍率，实战需稳定握持' },
  { id: 'optic_thermal', slot: '瞄具', name: '热成像镜', price: 2400, scopeZoom: 3, spread: 0.92, desc: '3 倍热成像，绿色视野锁定发热目标' },

  { id: 'canted_red',  slot: '侧瞄具', name: '侧置红点', price: 480, spread: 0.91, desc: '45° 侧红点，按 V 或点 HUD 按钮切换' },
  { id: 'canted_holo', slot: '侧瞄具', name: '侧置全息', price: 760, spread: 0.87, desc: '侧置全息，近距快速瞄准' },
  { id: 'canted_2x',   slot: '侧瞄具', name: '侧置 2 倍镜', price: 1050, scopeZoom: 2, spread: 0.90, desc: '侧置小倍镜，切换后开镜 2 倍' },
  { id: 'canted_3x',   slot: '侧瞄具', name: '侧置 3 倍镜', price: 1350, scopeZoom: 3, spread: 0.88, desc: '侧置中距镜，切换后开镜 3 倍' },

  { id: 'grip_vert',  slot: '握把', name: '垂直握把', price: 400, recoil: -0.18, spread: 0.93, desc: '后坐力 -18%，散布 -7%' },
  { id: 'grip_ang',   slot: '握把', name: '三角握把', price: 620, reload: -0.12, spread: 0.86, desc: '散布 -14%，换弹微快' },
  { id: 'grip_heavy', slot: '握把', name: '重型前握把', price: 720, recoil: -0.30, speed: -0.03, desc: '后坐力 -30%，机动 -3%' },
  { id: 'grip_pro',   slot: '握把', name: '改进三角握把', price: 880, reload: -0.22, spread: 0.90, desc: '换弹 -22%，散布 -10%' },

  { id: 'laser_tac',  slot: '下挂', name: '战术激光', price: 750, spread: 0.80, hipFire: 0.2, desc: '腰射散布 -20%，带激光指示' },
  { id: 'foregrip_bipod', slot: '下挂', name: '两脚架', price: 500, recoil: -0.30, speed: -0.04, desc: '蹲下时后坐力大幅降低' },
  { id: 'ub_light',   slot: '下挂', name: '战术手电', price: 560, spread: 0.94, desc: '带强光手电，散布 -6%' },

  { id: 'stock_heavy', slot: '枪托', name: '重型枪托', price: 480, recoil: -0.22, speed: -0.03, desc: '后坐力 -22%' },
  { id: 'stock_light', slot: '枪托', name: '轻量化枪托', price: 560, speed: 0.10, desc: '移动速度 +10%' },
  { id: 'stock_tactical', slot: '枪托', name: '战术枪托', price: 880, recoil: -0.14, spread: 0.94, speed: 0.02, desc: '后坐力 -14%，散布 -6%，机动 +2%' },
  { id: 'stock_folding', slot: '枪托', name: '折叠枪托', price: 640, speed: 0.14, recoil: 0.08, desc: '机动 +14%，后坐力 +8%' },

  { id: 'ammo_ap',   slot: '弹药', name: '穿甲弹',   price: 900, dmg: 0.12, pierce: 1, desc: '伤害 +12%，可穿透 1 人' },
  { id: 'ammo_hollow', slot: '弹药', name: '空尖弹', price: 800, dmg: 0.18, range: -0.15, desc: '伤害 +18%，射程 -15%' },
  { id: 'ammo_sub',   slot: '弹药', name: '亚音速弹', price: 700, dmg: -0.04, noise: 0.4, desc: '伤害 -4%，射击不再暴露位置' },
  { id: 'ammo_incend', slot: '弹药', name: '燃烧弹', price: 1100, dmg: 0.24, range: -0.10, desc: '伤害 +24%，射程 -10%' },

  /* ---------- 武器专属配件：仅对应武器可见 / 可安装 ---------- */
  { id: 'ex_ar_vanguard', weapon: 'ar_vanguard', slot: '枪管', name: '先锋竞赛线膛管', price: 1100, range: 0.22, spread: 0.90, desc: '先锋 AV-15 专属：射程 +22%，散布 -10%' },
  { id: 'ex_ar_phoenix', weapon: 'ar_phoenix', slot: '枪口', name: '凤凰烈焰制退器', price: 1200, recoil: -0.32, dmg: 0.05, desc: '凤凰 PH-7 专属：后坐力 -32%，伤害 +5%' },
  { id: 'ex_smg_wasp', weapon: 'smg_wasp', slot: '弹匣', name: '黄蜂 60 发快弹匣', price: 850, mag: 0.70, reload: -0.12, desc: '黄蜂 WS-9 专属：弹匣 +70%，换弹 -12%' },
  { id: 'ex_smg_vector', weapon: 'smg_vector', slot: '下挂', name: '游隼战术激光模块', price: 900, hipFire: 0.15, spread: 0.93, desc: '游隼 VX-5 专属：腰射散布 -15%，散布 -7%' },
  { id: 'ex_lmg_bulwark', weapon: 'lmg_bulwark', slot: '弹匣', name: '壁垒 200 发弹箱', price: 1300, mag: 1.0, reload: 0.15, speed: -0.04, desc: '壁垒 MG-60 专属：弹匣翻倍至 200 发，换弹略慢' },
  { id: 'ex_sniper_lance', weapon: 'sniper_lance', slot: '枪管', name: '长枪精密重管', price: 1500, range: 0.25, spread: 0.80, desc: '长枪 L-8 专属：射程 +25%，散布 -20%' },
  { id: 'ex_sniper_viper', weapon: 'sniper_viper', slot: '弹药', name: '毒蛇反器材弹', price: 1800, dmg: 0.18, pierce: 1, desc: '毒蛇 VPR-12 专属：伤害 +18%，穿透 +1' },
  { id: 'ex_dmr_raptor', weapon: 'dmr_raptor', slot: '瞄具', name: '猛禽 2.5× 战术镜', price: 1250, scopeZoom: 2.5, spread: 0.90, desc: '猛禽 R-21 专属：2.5 倍镜，散布 -10%' },
  { id: 'ex_shotgun_hammer', weapon: 'shotgun_hammer', slot: '枪口', name: '铁锤喉缩', price: 700, spread: 0.68, range: 0.15, desc: '铁锤 SG-12 专属：散布 -32%，射程 +15%' },
  { id: 'ex_shotgun_auto', weapon: 'shotgun_auto', slot: '弹匣', name: '暴风 12 发鼓仓', price: 1150, mag: 0.50, reload: 0.10, desc: '暴风 AA-20 专属：弹匣 +50%，换弹略慢' },
  { id: 'ex_pistol_sidearm', weapon: 'pistol_sidearm', slot: '握把', name: '随行战术握把', price: 550, recoil: -0.22, desc: '随行 P-9 专属：后坐力 -22%' },
  { id: 'ex_pistol_magnum', weapon: 'pistol_magnum', slot: '弹药', name: '重炮强装弹', price: 1000, dmg: 0.22, recoil: 0.12, desc: '重炮 M-44 专属：伤害 +22%，后坐力 +12%' },
  { id: 'ex_spec_grenade', weapon: 'spec_grenade', slot: '下挂', name: 'GL 激光测距仪', price: 1200, range: 0.18, spread: 0.90, desc: '榴弹发射器专属：射程 +18%，散布 -10%' },
  { id: 'ex_spec_plasma', weapon: 'spec_plasma', slot: '弹药', name: '电浆过载电池', price: 1400, dmg: 0.20, mag: -0.20, desc: '电浆枪专属：伤害 +20%，弹匣 -20%' },
  { id: 'ex_spec_rail', weapon: 'spec_rail', slot: '枪管', name: '磁轨增幅线圈', price: 2000, dmg: 0.15, pierce: 1, desc: '磁轨炮专属：伤害 +15%，穿透 +1' },
  { id: 'ex_minigun_drum', weapon: 'heavy_minigun', slot: '弹匣', name: 'M134 万发专属弹鼓', price: 3500, mag: 1.0, reload: 0.20, speed: -0.05, desc: '加特林专属：标配 6000 发，装后可打到 12000 发' },
  { id: 'ex_minigun_motor', weapon: 'heavy_minigun', slot: '下挂', name: '六管高速电机组', price: 2600, recoil: -0.20, spread: 0.92, desc: '加特林专属：后坐力 -20%，散布 -8%' },
  { id: 'ex_minigun_ammo', weapon: 'heavy_minigun', slot: '弹药', name: 'M134 强化弹链', price: 1800, dmg: 0.14, range: 0.10, desc: '加特林专属：伤害 +14%，射程 +10%' },
  { id: 'ex_rpg_warhead', weapon: 'heavy_rpg', slot: '弹药', name: '串联破城战斗部', price: 2200, dmg: 0.25, desc: 'RPG 专属：伤害 +25%，一发清场更稳' },
  { id: 'ex_quad_rack', weapon: 'heavy_quad', slot: '下挂', name: '四联快速装填架', price: 1900, reload: -0.30, desc: '四联火箭筒专属：换弹 -30%' },
  { id: 'ex_mg3_belt', weapon: 'heavy_mg3', slot: '弹匣', name: 'MG3 加长弹链箱', price: 1400, mag: 0.50, reload: -0.10, desc: 'MG3 专属：弹匣 +50%，换弹 -10%' },
  { id: 'ex_pkm_barrel', weapon: 'heavy_pkm', slot: '枪管', name: 'PKM 重型枪管', price: 1600, range: 0.20, recoil: -0.12, desc: 'PKM 专属：射程 +20%，后坐力 -12%' },
];

/* ---------- 靶场：射击距离与对应靶位 ---------- */
const RANGE_DISTANCES = [15, 20, 25, 30, 40, 50, 60];
// 横向偏移必须小于对应距离，否则无法摆出精确米数
const RANGE_LANES = [-12, -8, -4, 0, 5, 10, 15];

/* ---------- 护甲（8 件） ---------- */
const ARMORS = [
  { id: 'armor_none',  name: '无护甲',       price: 0,    dr: 0.00, hp: 0,   speed: 0,     color: 0x888888 },
  { id: 'armor_recon', name: '侦察护甲 I',   price: 350,  dr: 0.12, hp: 0,   speed: 0.04,  color: 0x8fc7a0 },
  { id: 'armor_light', name: '轻型护甲 II',  price: 600,  dr: 0.18, hp: 0,   speed: 0,     color: 0x6fa8dc },
  { id: 'armor_std',   name: '制式护甲 III', price: 1100, dr: 0.30, hp: 0,   speed: -0.02, color: 0x4a90d9 },
  { id: 'armor_tac',   name: '战术护甲 III+',price: 1500, dr: 0.36, hp: 8,   speed: -0.04, color: 0x3fa9c9 },
  { id: 'armor_heavy', name: '重型护甲 IV',  price: 1800, dr: 0.42, hp: 15,  speed: -0.06, color: 0x2f6fb0 },
  { id: 'armor_jugg',  name: '堡垒装甲 V',   price: 2600, dr: 0.55, hp: 40,  speed: -0.12, color: 0x8c5ce0 },
  { id: 'armor_exo',   name: '动力外骨骼 VI',price: 4200, dr: 0.65, hp: 60,  speed: -0.16, color: 0xb46bff },
];

/* ---------- 头盔（6 件，按爆头减伤计算） ---------- */
const HELMETS = [
  { id: 'helmet_none',  name: '无头盔',       price: 0,    headDR: 0.00, hp: 0,  color: 0x888888 },
  { id: 'helmet_light', name: '轻型头盔 I',   price: 400,  headDR: 0.18, hp: 0,  color: 0x9fd6b0 },
  { id: 'helmet_tac',   name: '战术头盔 II',  price: 900,  headDR: 0.30, hp: 5,  color: 0x6fa8dc },
  { id: 'helmet_heavy', name: '重型头盔 III', price: 1600, headDR: 0.42, hp: 10, color: 0x4a90d9 },
  { id: 'helmet_elite', name: '精英头盔 IV',  price: 2400, headDR: 0.55, hp: 15, color: 0x9b6bff },
  { id: 'helmet_titan', name: '钛合金头盔 V', price: 3200, headDR: 0.65, hp: 20, color: 0xffb020 },
];

/* 玩家技能 */
const SKILLS = [
  { id: 'dash',    name: '战术冲刺', key: 'Shift',  cd: 6,  desc: '短距离高速位移，可穿越弹幕' },
  { id: 'heal',    name: '战地急救', key: 'Q',      cd: 22, desc: '立即回复 45 点生命值' },
  { id: 'scan',    name: '生命扫描', key: 'E',      cd: 18, desc: '标记 45 米内所有敌人 6 秒' },
  { id: 'armor',   name: '硬化外壳', key: 'R',      cd: 26, desc: '8 秒内受到伤害降低 50%' },
];
