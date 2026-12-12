/* ===================================================================
   GUNFORCE — 武器 / 改装件 / 护甲 数据表
   25 把枪械 + 9 类改装位 / 75 件配件（含 32 件专属） + 8 种护甲 + 6 款头盔
   + 4 级夜视装备 + 6 种载具
   =================================================================== */
const CAT = {
  AR: '步枪', SMG: '冲锋枪', LMG: '机枪', SNIPER: '狙击枪',
  DMR: '精确射手步枪', SHOTGUN: '霰弹枪', PISTOL: '手枪', SPECIAL: '特殊武器',
  HEAVY: '重武器', ANTI: '反器材狙击枪'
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
};/* 弹药无限供应：同一种补给每买一次，单价永久上涨 500 元 */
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
  if (w.cat === 'ANTI') return 'mg';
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

  /* ---------- 新增：现代步枪 / 精确射手 / 狙击 ---------- */
  { id: 'ar_m7', name: 'M7 突击步枪', cat: 'AR', price: 3600, tier: 3,
    dmg: 35, rpm: 700, spread: 0.019, range: 135, mag: 30, recoil: 0.92, reload: 2.2, speed: 1.0,
    pellets: 1, zoom: 1.5, auto: true, color: 0x6b6048, color2: 0x2c2820,
    desc: '新一代班用步枪，6.8mm 中口径，兼顾穿透与连射稳定。' },

  { id: 'ar_h12', name: 'H12 战斗步枪', cat: 'AR', price: 4600, tier: 4,
    dmg: 44, rpm: 520, spread: 0.016, range: 150, mag: 25, recoil: 1.18, reload: 2.5, speed: 0.97,
    pellets: 1, zoom: 1.6, auto: true, color: 0x3c4a3e, color2: 0x1b231c,
    desc: '重型战斗步枪，单发伤害接近精确射手步枪，两枪即可击倒。' },

  { id: 'sniper_awm', name: 'AWM 狙击枪', cat: 'SNIPER', price: 5800, tier: 4,
    dmg: 175, rpm: 45, spread: 0.0011, range: 420, mag: 5, recoil: 2.7, reload: 3.6, speed: 0.88,
    pellets: 1, zoom: 6.5, auto: false, color: 0x2b3327, color2: 0x141a12,
    desc: '栓动高精度狙击，马格南弹，任何距离一枪爆头即杀。' },

  { id: 'anti_barrett', name: '巴雷特 M82', cat: 'ANTI', price: 8600, tier: 5,
    dmg: 320, rpm: 34, spread: 0.0014, range: 480, mag: 10, recoil: 3.4, reload: 4.2, speed: 0.84,
    pellets: 1, zoom: 7.0, auto: false, color: 0x3a3a38, color2: 0x1a1a19,
    pierce: 3, ammoType: 'mg', muzzleBig: true,
    desc: '12.7mm 反器材步枪，可穿透 3 名敌人并击穿墙体后的目标。' },

  { id: 'sniper_ssnm', name: 'S-SNM 榴弹狙击枪', cat: 'SPECIAL', price: 9800, tier: 5,
    dmg: 210, rpm: 38, spread: 0.0035, range: 300, mag: 6, recoil: 3.0, reload: 3.9, speed: 0.86,
    pellets: 1, zoom: 4.5, auto: false, color: 0x4a3f2e, color2: 0x221c14,
    explode: 7.0, ammoType: 'special', muzzleBig: true,
    desc: '狙击级榴弹发射器，命中后 7 米范围爆炸，一发清掉整队敌人。' },
];

/* ---------- 改装件：每件只影响一类属性 ---------- */
/* 倍镜使用绝对倍率 scopeZoom，开镜时按它计算 FOV 与瞄具 overlay */
const SCOPE_ZOOM = {
  optic_1x: 1, optic_2x: 2, optic_3x: 3, optic_scope: 4,
  optic_5x: 5, optic_6x: 6, optic_7x: 7, optic_8x: 8,
  canted_2x: 2, canted_3x: 3, optic_thermal: 3, ex_dmr_raptor: 2.5,
  optic_ir: 4, ex_sniper_ssnm_optic: 5,
};
/* 主镜/侧镜分开建模，避免侧 2 倍镜被当成主镜画成一根大筒 */
const MAIN_SCOPE_IDS = ['optic_1x', 'optic_2x', 'optic_3x', 'optic_scope', 'optic_5x', 'optic_6x', 'optic_7x', 'optic_8x', 'optic_thermal', 'optic_ir', 'ex_dmr_raptor', 'ex_sniper_ssnm_optic'];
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
  { id: 'optic_thermal', slot: '瞄具', name: '热成像镜', price: 2400, scopeZoom: 3, spread: 0.92, thermal: true, desc: '3 倍热成像，绿色视野锁定发热目标' },
  { id: 'optic_ir',      slot: '瞄具', name: '红外瞄准镜', price: 2800, scopeZoom: 4, spread: 0.88, thermal: true, ir: true, desc: '4 倍红外瞄具，夜间穿透烟雾识别发热目标' },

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

  { id: 'ex_ar_m7', weapon: 'ar_m7', slot: '枪口', name: 'M7 战术抑制器', price: 1500, recoil: -0.18, noise: 0.4, dmg: 0.04, desc: 'M7 专属：消音 + 后坐力 -18%，伤害 +4%' },
  { id: 'ex_ar_m7_rail', weapon: 'ar_m7', slot: '下挂', name: 'M7 综合激光模块', price: 1200, hipFire: 0.18, spread: 0.92, desc: 'M7 专属：腰射散布 -18%，散布 -8%' },
  { id: 'ex_ar_h12', weapon: 'ar_h12', slot: '弹药', name: 'H12 穿甲重弹', price: 1900, dmg: 0.16, pierce: 1, desc: 'H12 专属：伤害 +16%，穿透 +1' },
  { id: 'ex_ar_h12_mag', weapon: 'ar_h12', slot: '弹匣', name: 'H12 40 发加长弹匣', price: 1350, mag: 0.60, reload: 0.10, desc: 'H12 专属：弹匣 +60%，换弹略慢' },
  { id: 'ex_sniper_awm', weapon: 'sniper_awm', slot: '弹药', name: 'AWM 马格南竞赛弹', price: 2400, dmg: 0.20, range: 0.12, desc: 'AWM 专属：伤害 +20%，射程 +12%' },
  { id: 'ex_sniper_awm_barrel', weapon: 'sniper_awm', slot: '枪管', name: 'AWM 精密竞赛管', price: 2100, range: 0.22, spread: 0.78, desc: 'AWM 专属：射程 +22%，散布 -22%' },
  { id: 'ex_anti_barrett', weapon: 'anti_barrett', slot: '弹药', name: '巴雷特 Raufoss 弹', price: 3200, dmg: 0.24, pierce: 2, desc: '巴雷特专属：伤害 +24%，穿透 +2' },
  { id: 'ex_anti_barrett_muzzle', weapon: 'anti_barrett', slot: '枪口', name: '巴雷特巨型制退器', price: 2600, recoil: -0.42, desc: '巴雷特专属：后坐力 -42%' },
  { id: 'ex_sniper_ssnm', weapon: 'sniper_ssnm', slot: '弹药', name: 'S-SNM 高爆榴弹', price: 3000, dmg: 0.22, range: 0.10, desc: '榴弹狙专属：伤害 +22%，射程 +10%' },
  { id: 'ex_sniper_ssnm_optic', weapon: 'sniper_ssnm', slot: '瞄具', name: 'S-SNM 测距弹道镜', price: 2400, scopeZoom: 5, spread: 0.86, desc: '榴弹狙专属：5 倍弹道镜，散布 -14%' },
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

/* ---------- 夜视装备（按 N 开关，独立于头盔） ---------- */
const NVGS = [
  { id: 'nvg_none',   name: '无夜视',       price: 0,    gen: 0, gain: 0,   range: 0,  color: 0x6ee7a0, desc: '不携带夜视设备' },
  { id: 'nvg_gen2',   name: '二代微光夜视', price: 1800, gen: 2, gain: 0.55, range: 40, color: 0x7bff9a, desc: '绿色微光增强，夜战视野 +55%，可视距离 40 米' },
  { id: 'nvg_gen3',   name: '三代数码夜视', price: 3600, gen: 3, gain: 0.85, range: 60, color: 0x9dffb8, desc: '数码增强管，夜战视野 +85%，可视距离 60 米' },
  { id: 'nvg_thermal',name: '热融合夜视仪', price: 6200, gen: 4, gain: 1.00, range: 80, color: 0xffd166, desc: '热融合叠层，最远 80 米，敌人发热轮廓高亮' },
];
function resolveNvg(id) { return NVGS.find(n => n.id === id) || NVGS[0]; }

/* ---------- 枪械皮肤（军械库「皮肤」分类 · 游戏币购买 · L 键装配） ----------
   weapon: 适用武器 id；'all' 表示通用
   palette: [主色, 副色, 发光色, 高光色]
   fx: 专属枪口特效配色（可选；缺省走原厂暖色火焰）
*/
const SKINS = [
  {
    id: 'skin_default', name: '原厂涂装', price: 0, weapon: 'all',
    palette: [0x6b7075, 0x3a3f44, 0xffffff, 0x9aa0a6],
    desc: '标准出厂配色，不附加任何特效',
  },
  {
    id: 'skin_minigun_prism', name: '棱镜风暴 · M134', price: 1000000, weapon: 'heavy_minigun',
    palette: [0x2a0a4a, 0x0a2a4a, 0x00e5ff, 0xff3ce0],
    desc: '霓虹紫黑机身搭配青蓝能量六管、品红脉冲核心与彩虹流光，旋转时拖出全息残影',
    fx: { flash: 0xd08cff, light: 0xb447ff, streak: 0xc266ff, sparks: [0xffffff, 0xd98cff, 0xff5ce0, 0x9d5cff], ring: 0xd97bff, smoke: 0xc9a0ff },
  },
  {
    id: 'skin_m7_prism', name: '棱镜攻势 · M7', price: 1000000, weapon: 'ar_m7',
    palette: [0x0b1c3a, 0x1a1038, 0x42e8ff, 0xff74d8],
    desc: '三角洲同款棱镜切面：极光 S 级渐变从冰蓝过渡到品红与香槟金，菱形棱面折射出流动彩光，开火时迸发棱镜光环',
    fx: { flash: 0xa8f4ff, light: 0x4bdcff, streak: 0x8ceeff, sparks: [0xffffff, 0x6ff2ff, 0xff7ad9, 0xffd46b], ring: 0x7ce6ff, smoke: 0xb8e9ff },
  },
];
function resolveSkin(id) { return SKINS.find(s => s.id === id) || SKINS[0]; }
/** 当前武器皮肤对应的枪口特效色板；没有则为 null */
function skinFxFor(weaponId) {
  if (typeof skinForWeapon !== 'function') return null;
  const s = resolveSkin(skinForWeapon(weaponId));
  return s && s.fx ? s.fx : null;
}
/** 取某把武器当前应使用的皮肤 id（未拥有/不适用则回退原厂） */
function skinForWeapon(weaponId) {
  const id = (SAVE && SAVE.loadout && SAVE.loadout.skin) || 'skin_default';
  if (id === 'skin_default') return id;
  const s = SKINS.find(x => x.id === id);
  if (!s || (typeof SAVE === 'undefined' && false)) return 'skin_default';
  if (s.weapon !== 'all' && s.weapon !== weaponId) return 'skin_default';
  if (typeof SAVE !== 'undefined' && SAVE.owned && SAVE.owned.skins && !SAVE.owned.skins.includes(id)) return 'skin_default';
  return id;
}

/* ===================================================================
   载具：武装直升机 / 轻型直升机 / 战斗机 / 坦克 / 全地形车 / 摩托车
   所有载具都用 M 上/下车，W 前进 S 后退 A 左转 D 右转
   武装直升机 / 战斗机 / 坦克 的导弹按 H 发射，机枪按左键
   =================================================================== */
const VEHICLES = [
  {
    id: 'heli_ah', name: 'AH-64 武装直升机', short: '武直', kind: 'air',
    hp: 420, maxSpeed: 26, accel: 9, turn: 1.5, lift: 1.0, hover: 9,
    gun: { name: '30mm 机炮', dmg: 26, rpm: 620, spread: 0.02, range: 180, color: 0xffd27a },
    missiles: { name: '空对地导弹 AGM', count: 8, dmg: 180, radius: 8.5, speed: 62, kind: 'agm', color: 0xff8844 },
    hasMG: true, hasMissile: true, seatY: 1.9,
    color: 0x3d4a3a, color2: 0x1c221b,
    desc: '主战武直，机炮扫射 + 8 枚空对地导弹，可悬停压制。'
  },
  {
    id: 'heli_light', name: 'MD-500 轻型直升机', short: '轻直', kind: 'air',
    hp: 240, maxSpeed: 30, accel: 11, turn: 1.9, lift: 1.0, hover: 8,
    gun: { name: '7.62mm 舱门机枪', dmg: 15, rpm: 900, spread: 0.03, range: 120, color: 0xffe0a0 },
    missiles: null,
    hasMG: true, hasMissile: false, seatY: 1.7,
    color: 0x4a5a6b, color2: 0x222b33,
    desc: '灵巧侦察机，速度快、转向灵活，只有舱门机枪没有导弹。'
  },
  {
    id: 'jet_f22', name: 'F-22 战斗机', short: '战机', kind: 'air',
    hp: 380, maxSpeed: 46, accel: 16, turn: 1.35, lift: 1.0, hover: 0,
    gun: { name: '20mm 转管机炮', dmg: 22, rpm: 1500, spread: 0.012, range: 220, color: 0xfff0b0 },
    missiles: { name: '空空导弹 AAM', count: 6, dmg: 220, radius: 7, speed: 110, kind: 'aam', color: 0x66ccff },
    hasMG: true, hasMissile: true, seatY: 1.2,
    color: 0x5a6168, color2: 0x2a2e33,
    desc: '高速战斗机，极速 46 m/s，空空导弹自动追尾锁定。'
  },
  {
    id: 'tank_mb', name: 'M1A2 主战坦克', short: '坦克', kind: 'ground',
    hp: 900, maxSpeed: 12, accel: 5, turn: 0.9,
    gun: { name: '并列机枪', dmg: 30, rpm: 700, spread: 0.02, range: 160, color: 0xffd27a },
    missiles: { name: '炮射导弹', count: 6, dmg: 300, radius: 10, speed: 70, kind: 'shell', color: 0xffaa44 },
    hasMG: true, hasMissile: true, seatY: 2.6,
    color: 0x4a5240, color2: 0x232819,
    desc: '重装甲主战坦克，炮塔机枪 + 6 发炮射导弹，正面几乎无解。'
  },
  {
    id: 'atv', name: 'ATV 全地形车', short: '全地形', kind: 'ground',
    hp: 180, maxSpeed: 22, accel: 12, turn: 2.2,
    gun: { name: '车顶机枪', dmg: 20, rpm: 800, spread: 0.035, range: 110, color: 0xffd27a },
    missiles: null,
    hasMG: true, hasMissile: false, seatY: 1.1,
    color: 0x7a6a3a, color2: 0x2e2a1c,
    desc: '四轮全地形车，越野机动极佳，车顶机枪随转。'
  },
  {
    id: 'bike', name: '摩托车', short: '摩托', kind: 'ground',
    hp: 90, maxSpeed: 34, accel: 18, turn: 2.8,
    gun: { name: '车载机枪', dmg: 16, rpm: 1000, spread: 0.045, range: 90, color: 0xffd27a },
    missiles: null,
    hasMG: true, hasMissile: false, seatY: 1.0,
    color: 0x8a2e2e, color2: 0x2a1414,
    desc: '轻便摩托，极速 34 m/s，几乎没有防护但转向最快。'
  },
];
