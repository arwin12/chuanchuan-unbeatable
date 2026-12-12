/* ===================================================================
   GUNFORCE — 3D 引擎 / FPS 核心
   玩家控制 · 射击 · AI 敌人 · 波次 · 粒子 · 倒地/结算
   =================================================================== */

var GAME = {
  /* ---------------- 基础状态 ---------------- */
  ready: false,
  running: false,
  paused: false,
  inLobby: true,

  clock: null,
  renderer: null,
  scene: null,
  camera: null,

  map: null,
  mapData: null,
  obstacles: [],

  /* 玩家 */
  player: {
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    yaw: 0, pitch: 0,
    hp: 100, maxHp: 100, food: 100, maxFood: 100,
    armorDR: 0.18, armorHp: 0,
    cash: 0, kills: 0, shots: 0, hits: 0, headshots: 0,
    onGround: false, height: 1.72, radius: 0.42,
    speedMul: 1,
    ads: false,
    dead: false,
    healing: false,
    shieldTimer: 0,
    invuln: 0,
  },

  /* 武器状态 */
  weapons: [],
  curSlot: 0,
  ammo: [0, 0],
  reserve: [0, 0],
  fireCooldown: 0,
  reloading: false,
  reloadT: 0, reloadTotal: 0,
  recoilOffset: 0, recoilPitch: 0, recoilYaw: 0, recoilRoll: 0, shake: 0,
  bloom: 0,

  /* 视图模型 */
  viewModel: null,
  curGunModel: null,
  arms: null,

  /* 实体 */
  bots: [],
  bullets: [],
  particles: [],
  pickups: [],
  tracers: [],
  effects: [],

  /* 波次 */
  wave: 0,
  waveTotal: 0,
  waveState: 'idle',
  waveTimer: 0,
  difficulty: 1,
  startTime: 0,

  /* 技能 */
  skills: {},
  pendingDamageDirs: [],

  /* 输入 */
  keys: {},
  mouseDown: false,
  rmb: false,
  locked: false,
  lockFailed: false,     // 嵌入预览/iframe 里 Pointer Lock 可能被禁用
  hoveringCanvas: false, // 鼠标是否在游戏画布上（无锁定时的视角控制依赖它）
  lastMouseX: 0, lastMouseY: 0,

  /* 音效 */
  audioCtx: null,

  /* ===================================================================
     初始化
     =================================================================== */
  init() {
    this.clock = new THREE.Clock();

    this.renderer = new THREE.WebGLRenderer({
      canvas: document.getElementById('game'),
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.85));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(76, innerWidth / innerHeight, 0.06, 900);
    this.scene.add(this.camera);

    // 第一人称武器组
    this.viewModel = new THREE.Group();
    this.viewModel.position.set(0, 0, 0);
    this.camera.add(this.viewModel);

    // 视模型专属灯光：跟随相机，保证枪械在任何地图都清晰可见
    this.vmLights = new THREE.Group();
    const vmKey = new THREE.DirectionalLight(0xfff0dc, 1.55);
    vmKey.position.set(0.55, 1.0, 0.35);
    this.vmLights.add(vmKey);
    const vmFill = new THREE.DirectionalLight(0x9fc4ff, 0.95);
    vmFill.position.set(-0.7, -0.3, -0.4);
    this.vmLights.add(vmFill);
    const vmRim = new THREE.DirectionalLight(0xffc070, 0.7);
    vmRim.position.set(-0.3, 0.5, -1.0);
    this.vmLights.add(vmRim);
    this.vmAmbient = new THREE.AmbientLight(0xffffff, 0.85);
    this.vmLights.add(this.vmAmbient);
    this.camera.add(this.vmLights);

    // 简易环境（大厅背景用）
    this.buildLobbyScene();

    this.bindInput();
    // 暂停 / 结算 / 撤离按钮此前只在 showResult() 里绑定，
    // 导致首局按 Esc 后"继续作战"完全没反应 —— 初始化时就绑定一次
    this.backToLobbyPrep();
    addEventListener('resize', () => this.onResize());

    this.ready = true;
    this.animate();
  },

  buildLobbyScene() {
    // 空的暗色场景 + 缓慢旋转的展示模型，作为大厅背景
    this.lobbyScene = new THREE.Scene();
    this.lobbyScene.background = new THREE.Color(0x0b0e11);
    this.lobbyScene.fog = new THREE.Fog(0x0b0e11, 8, 26);

    const amb = new THREE.HemisphereLight(0x8fa8c0, 0x1a1e22, 0.9);
    this.lobbyScene.add(amb);
    const key = new THREE.DirectionalLight(0xffb020, 1.6);
    key.position.set(4, 6, 4);
    this.lobbyScene.add(key);
    const rim = new THREE.DirectionalLight(0x4a9eff, 1.1);
    rim.position.set(-5, 3, -4);
    this.lobbyScene.add(rim);

    this.lobbyModels = new THREE.Group();
    this.lobbyScene.add(this.lobbyModels);

    // 展示几把枪悬浮
    const showcase = ['ar_phoenix', 'sniper_lance', 'smg_vector'];
    showcase.forEach((id, i) => {
      const w = WEAPONS.find(x => x.id === id);
      const m = buildGunModel(w, []);
      const bb = new THREE.Box3().setFromObject(m);
      const sz = bb.getSize(new THREE.Vector3());
      m.scale.setScalar(3.0 / Math.max(sz.x, sz.y, sz.z));
      m.position.set((i - 1) * 3.4, 0, 0);
      m.rotation.y = Math.PI * 0.5;
      m.userData.spin = i % 2 ? 0.14 : -0.11;
      this.lobbyModels.add(m);
    });

    this.lobbyCam = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.1, 100);
    this.lobbyCam.position.set(0, 1.2, 8.5);
    this.lobbyCam.lookAt(0, 0, 0);

    // 地面棋盘
    const grid = new THREE.GridHelper(60, 60, 0x22303a, 0x161d23);
    grid.position.y = -2.2;
    this.lobbyScene.add(grid);
  },

  onResize() {
    this.renderer.setSize(innerWidth, innerHeight);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    if (this.lobbyCam) {
      this.lobbyCam.aspect = innerWidth / innerHeight;
      this.lobbyCam.updateProjectionMatrix();
    }
  },

  /* ===================================================================
     输入
     =================================================================== */
  bindInput() {
    const opticBtn = document.getElementById('opticToggle');
    if (opticBtn) opticBtn.addEventListener('click', e => { e.stopPropagation(); this.toggleOptic(); });
    addEventListener('keydown', e => {
      if (e.code === 'Escape' && this.running) { this.togglePause(); return; }
      this.keys[e.code] = true;
      if (!this.running || this.paused) return;

      if (e.code === 'KeyR') { this.startReload(); }
      if (e.code === 'Digit1') this.switchSlot(0);
      if (e.code === 'Digit2') this.switchSlot(1);
      if (e.code === 'KeyF') this.tryPickup();
      if (e.code === 'KeyQ') this.useSkill('heal');
      if (e.code === 'KeyE') this.useSkill('scan');
      if (e.code === 'KeyC') this.useSkill('armor');
      if (e.code === 'KeyV') this.toggleOptic();
      if (e.code === 'KeyM') { e.preventDefault(); this.toggleVehicle(); }
      if (e.code === 'KeyH') { e.preventDefault(); this.fireVehicleMissile(); }
      if (e.code === 'KeyN') this.toggleNvg();
      if (e.code === 'KeyP') this.cycleCamera();
      if (e.code === 'KeyL') { e.preventDefault(); UI.openSkinPicker(); }
      if (e.code === 'Space') e.preventDefault();
    });
    addEventListener('keyup', e => { this.keys[e.code] = false; });

    const cv = this.renderer.domElement;
    cv.addEventListener('mouseenter', e => {
      this.hoveringCanvas = true;
      this.lastMouseX = e.clientX; this.lastMouseY = e.clientY;
    });
    cv.addEventListener('mouseleave', () => { this.hoveringCanvas = false; });

    cv.addEventListener('mousedown', e => {
      if (!this.running || this.paused) return;
      if (!this.locked && !this.lockFailed) this.requestLock();
      // 不能因为等待锁定就吞掉这次点击 —— 在 iframe 里锁定会失败，射击必须照常工作
      if (e.button === 0) this.mouseDown = true;
      if (e.button === 2) this.rmb = true;
      this.lastMouseX = e.clientX; this.lastMouseY = e.clientY;
    });
    addEventListener('mouseup', e => {
      if (e.button === 0) this.mouseDown = false;
      if (e.button === 2) this.rmb = false;
    });
    addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('wheel', e => {
      if (!this.running || this.paused) return;
      if (!this.locked && !this.hoveringCanvas) return;
      this.switchSlot(this.curSlot === 0 ? 1 : 0);
    }, { passive: true });

    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.locked;
      this.locked = document.pointerLockElement === cv;
      if (this.locked) this.lockFailed = false;
      // 只有"曾经锁上、又意外丢失"才暂停；从未锁定成功时不该弹暂停
      if (wasLocked && !this.locked && this.running && !this.paused && !this.player.dead) this.togglePause();
    });
    document.addEventListener('pointerlockerror', () => {
      this.locked = false;
      this.lockFailed = true;
      const hint = document.getElementById('lockHint');
      if (hint) hint.textContent = '当前预览环境不支持鼠标锁定 · 移动鼠标即可转向，移动会更快';
    });

    addEventListener('mousemove', e => {
      if (!this.running || this.paused) return;
      // 无 Pointer Lock 时，只有在画布上移动才转向，避免碰到 HUD 误操作
      if (!this.locked && !this.hoveringCanvas) return;
      // movementX/Y 在锁定与非锁定状态下都有效（MouseEvent 标准属性）
      let dx = e.movementX, dy = e.movementY;
      if (!dx && !dy && this.lastMouseX != null) {
        // 极少数环境不提供 movementX，退回 clientX 差值
        dx = e.clientX - this.lastMouseX;
        dy = e.clientY - this.lastMouseY;
      }
      this.lastMouseX = e.clientX; this.lastMouseY = e.clientY;
      const sens = 0.0021 * (this.player.ads ? 0.55 : 1) * (this.locked ? 1 : 1.6);
      this.player.yaw -= dx * sens;
      this.player.pitch -= dy * sens;
      this.player.pitch = Math.max(-1.45, Math.min(1.45, this.player.pitch));
    });
  },

  requestLock() {
    try {
      const r = this.renderer.domElement.requestPointerLock();
      if (r && typeof r.catch === 'function') r.catch(() => {
        this.lockFailed = true;
        const hint = document.getElementById('lockHint');
        if (hint) hint.textContent = '当前预览环境不支持鼠标锁定 · 移动鼠标即可转向';
      });
    } catch (e) {
      this.lockFailed = true;
      const hint = document.getElementById('lockHint');
      if (hint) hint.textContent = '当前预览环境不支持鼠标锁定 · 移动鼠标即可转向';
    }
  },

  /* ===================================================================
     音效（WebAudio 合成，无需资源文件）
     =================================================================== */
  ensureAudio() {
    if (!this.audioCtx) {
      try { this.audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') this.audioCtx.resume();
  },

  sfx(type, opts = {}) {
    if (!this.audioCtx) return;
    const ctx = this.audioCtx;
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.connect(ctx.destination);

    if (type === 'shot') {
      // 高射速武器（6000 RPM）限制音效密度，避免一帧内创建上百个音频节点
      const now = performance.now();
      if (!opts.bot) {
        if (this._lastShotSfx && now - this._lastShotSfx < 28) return;
        this._lastShotSfx = now;
      }

      const vol = opts.vol ?? 0.2;
      const suppressed = !!opts.suppressed;
      const profiles = {
        PISTOL:  { dur: 0.16, body: 1900, crack: 0.55, thump: 100, tail: 0.10 },
        SMG:     { dur: 0.11, body: 2400, crack: 0.45, thump: 125, tail: 0.07 },
        AR:      { dur: 0.17, body: 1900, crack: 0.80, thump: 95,  tail: 0.15 },
        DMR:     { dur: 0.24, body: 1500, crack: 0.90, thump: 75,  tail: 0.22 },
        SNIPER:  { dur: 0.38, body: 1100, crack: 1.00, thump: 55,  tail: 0.34 },
        SHOTGUN: { dur: 0.30, body: 1000, crack: 0.95, thump: 60,  tail: 0.27 },
        LMG:     { dur: 0.22, body: 1400, crack: 0.75, thump: 72,  tail: 0.24 },
        HEAVY:   { dur: 0.27, body: 900,  crack: 1.00, thump: 45,  tail: 0.30 },
        SPECIAL: { dur: 0.20, body: 1600, crack: 0.70, thump: 82,  tail: 0.18 },
      };
      const prof = profiles[opts.cat] || profiles.AR;
      const dur = suppressed ? prof.dur * 0.55 : prof.dur;

      // 通用：一段带包络的噪声，经滤波器塑形
      const noise = (len, type, fStart, fEnd, q, amp, delay = 0, curve = 2.4) => {
        const size = Math.max(1, Math.floor(ctx.sampleRate * len));
        const buf = ctx.createBuffer(1, size, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < size; i++) {
          d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / size, curve);
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const flt = ctx.createBiquadFilter();
        flt.type = type;
        flt.Q.value = q;
        flt.frequency.setValueAtTime(fStart, t + delay);
        flt.frequency.exponentialRampToValueAtTime(Math.max(60, fEnd), t + delay + len);
        const g = ctx.createGain();
        g.gain.setValueAtTime(amp, t + delay);
        g.gain.exponentialRampToValueAtTime(0.001, t + delay + len);
        src.connect(flt); flt.connect(g); g.connect(ctx.destination);
        src.start(t + delay);
      };

      // 1) 高频爆裂声（枪口激波）——消音后几乎消失
      if (!suppressed) noise(0.045, 'highpass', 3200, 1400, 0.7, vol * prof.crack * 1.15, 0, 5.0);
      // 2) 枪身主体噪声
      noise(dur, 'bandpass', suppressed ? 800 : prof.body, suppressed ? 300 : 320, 0.9, vol * 0.85);
      // 3) 远处回声 / 尾巴
      noise(prof.tail, 'lowpass', suppressed ? 500 : 900, 140, 0.6, vol * (suppressed ? 0.14 : 0.42), 0.035, 3.0);
      // 4) 低频胸腔冲击
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(suppressed ? 70 : prof.thump * 1.8, t);
      osc.frequency.exponentialRampToValueAtTime(suppressed ? 30 : prof.thump * 0.42, t + dur);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(vol * (suppressed ? 0.25 : 0.95), t);
      g2.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g2); g2.connect(ctx.destination);
      osc.start(t); osc.stop(t + dur + 0.02);
      // 5) 消音武器的机械滑套声
      if (suppressed) noise(0.06, 'bandpass', 2600, 900, 3, vol * 0.32, 0.02, 3.5);
    }

    if (type === 'hit') {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(opts.head ? 1300 : 780, t);
      osc.frequency.exponentialRampToValueAtTime(opts.head ? 600 : 420, t + 0.06);
      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(gain); osc.start(t); osc.stop(t + 0.08);
    }

    if (type === 'reload') {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, t);
      osc.frequency.linearRampToValueAtTime(190, t + 0.1);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain); osc.start(t); osc.stop(t + 0.13);
    }

    if (type === 'hurt') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, t);
      osc.frequency.exponentialRampToValueAtTime(60, t + 0.22);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain); osc.start(t); osc.stop(t + 0.25);
    }

    if (type === 'pickup') {
      [660, 880].forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t + i * 0.07);
        g.gain.linearRampToValueAtTime(0.09, t + i * 0.07 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.14);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(t + i * 0.07); osc.stop(t + i * 0.07 + 0.16);
      });
    }

    if (type === 'explode') {
      const bufSize = Math.floor(ctx.sampleRate * 0.6);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 3.2);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(1100, t);
      flt.frequency.exponentialRampToValueAtTime(80, t + 0.55);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.34, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      src.connect(flt); flt.connect(g); g.connect(ctx.destination);
      src.start(t);
    }

    if (type === 'empty') {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 220;
      gain.gain.setValueAtTime(0.07, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(gain); osc.start(t); osc.stop(t + 0.06);
    }
  },

  /* ===================================================================
     开战
     =================================================================== */
  start(mapId, difficulty) {
    this.ensureAudio();
    UI.closePicker();

    const md = MAPS.find(m => m.id === mapId) || MAPS[0];
    this.mapData = md;
    this.isRange = md.id === 'range';
    this.isPad = md.id === 'vehiclepad';
    // 试玩地图：武器免费、无限弹药、改装不写存档
    this.testMap = this.isRange || this.isPad;
    // 载具体验场的临时改装（每次进图重置，绝不写入 SAVE）
    this.trialMods = {};
    this.trialWeapon = null;
    // 难度必须是 0-3 的数字，非法输入回退到"老兵"(1)
    // 否则 'normal' 之类的字符串会在乘算时产生 NaN，污染所有敌人的血量/速度
    const diffRaw = typeof difficulty === 'string' ? DIFFICULTY_NAME[difficulty] : difficulty;
    const diffNum = Number(diffRaw);
    this.difficulty = (Number.isFinite(diffNum) && diffNum >= 0 && diffNum <= 3) ? diffNum : 1;

    // 清理旧场景
    this.cleanup();

    this.scene = new THREE.Scene();
    this.scene.add(this.camera);

    const built = buildMap(md);
    this.map = built.group;
    this.obstacles = built.obstacles;
    this.scene.add(this.map);
    this.scene.fog = new THREE.Fog(md.fog, md.fogNear, md.fogFar);
    this.scene.background = new THREE.Color(md.sky);

    // 环境粒子
    this.initWeather(md.weather);

    // 玩家
    const lo = playerLoadout();
    this.weapons = [lo.primary, lo.secondary];
    this.player.pos.copy(built.spawn);
    this.player.pos.y = 0;
    this.player.vel.set(0, 0, 0);
    this.player.yaw = 0;   // 面向 -Z，即地图中心方向
    this.player.pitch = 0;
    this.player.maxHp = 100 + lo.armor.hp + lo.helmet.hp;
    this.player.hp = this.player.maxHp;
    this.player.food = 100;
    this.player.armorDR = lo.armor.dr;
    this.player.helmetDR = lo.helmet.headDR;
    this.player.speedMul = lo.armor.speed;
    this.player.cash = SAVE.cash;
    this.player.kills = 0;
    this.player.shots = 0;
    this.player.hits = 0;
    this.player.headshots = 0;
    this.player.dead = false;
    this.player.shieldTimer = 0;
    this.player.invuln = 0;

    // 从仓库弹药库存出库（每种枪械按弹种扣除，至少留一个弹匣避免卡死）
    SAVE.ammo = SAVE.ammo || JSON.parse(JSON.stringify(DEFAULT_SAVE.ammo));
    this.ammo = [lo.primary.finalMag, lo.secondary.finalMag];
    if (this.testMap) {
      // 靶场 / 载具体验场不消耗仓库库存，弹药无限
      this.reserve = [9999, 9999];
      this.addPopup(this.isRange ? '靶场模式 · 无限弹药' : '试玩场 · 无限弹药 · 改装不存档', '#7ff0ff');
    } else {
      const stock = SAVE.ammo;
      const t0 = weaponAmmoType(lo.primary), t1 = weaponAmmoType(lo.secondary);
      const want0 = lo.primary.finalMag * 5, want1 = lo.secondary.finalMag * 5;
      let give0, give1;
      if (t0 === t1) {
        give0 = Math.min(want0, Math.floor((stock[t0] || 0) / 2));
        stock[t0] = Math.max(0, (stock[t0] || 0) - give0);
        give1 = Math.min(want1, stock[t0] || 0);
        stock[t0] = Math.max(0, (stock[t0] || 0) - give1);
      } else {
        give0 = Math.min(want0, stock[t0] || 0);
        stock[t0] = Math.max(0, (stock[t0] || 0) - give0);
        give1 = Math.min(want1, stock[t1] || 0);
        stock[t1] = Math.max(0, (stock[t1] || 0) - give1);
      }
      this.reserve = [Math.max(give0, lo.primary.finalMag), Math.max(give1, lo.secondary.finalMag)];
      persist();
    }
    this.curSlot = 0;
    this.spinT = 0;
    // 半自动武器的扳机状态必须随开局重置，否则上一局松开左键后第一枪会被吞掉
    this.semiLatch = false;
    this.fireCooldown = 0;
    this.reloading = false;
    this.recoilOffset = 0;
    this.recoilPitch = 0; this.recoilYaw = 0; this.recoilRoll = 0; this.shake = 0;
    this._lastShotSfx = 0; this._lastMuzzleFX = 0;
    this.bloom = 0;

    // 技能冷却
    this.skills = {};
    SKILLS.forEach(s => this.skills[s.id] = { cd: 0, ready: true });

    // 视图模型
    this.buildViewModel(lo.primary);

    // 波次
    this.wave = 0;
    this.waveState = 'intermission';
    this.waveTimer = 2.2;
    this.startTime = performance.now();
    this.killsSinceFood = 0;

    // 清理实体
    this.bots = []; this.bullets = []; this.particles = []; this.pickups = [];
    this.tracers = []; this.effects = [];

    // 载具场：生成六台载具
    this.cameraMode = 0;
    this.nvgOn = false;
    this.vehCam = 0;
    this.riding = null;
    this.vehNear = null;
    this.vehicles = [];
    this.spawnVehicles();
    document.getElementById('nvgOverlay').classList.add('hidden');
    document.getElementById('vehHud').classList.add('hidden');
    const vh = document.getElementById('vehLiftHint');
    if (vh) vh.classList.add('hidden');
    document.getElementById('camBadge').classList.add('hidden');
    document.getElementById('crosshair').classList.remove('veh');
    // 玩家身体模型（第三人称用）——每局重建，避免残留旧场景引用
    if (this.playerBody) { this.scene.remove(this.playerBody); this.playerBody = null; }

    this.botSpawns = built.botSpawns;

    // 靶场：按标准距离摆靶，不刷敌人
    if (this.isRange) {
      this.bots = [];
      const fy = built.spawn.z;
      RANGE_DISTANCES.forEach((d, i) => {
        const x = RANGE_LANES[i];
        const z = fy - Math.sqrt(Math.max(1, d * d - x * x));
        this.spawnTarget(new THREE.Vector3(x, 0, z), d);
      });
      this.wave = 0;
      this.waveState = 'range';
      this.rangeTablePos = new THREE.Vector3(7.6, 0, built.spawn.z - 1.6);
      document.getElementById('waveNum').textContent = '∞';
    }

    // 载具体验场：两张工作台（改枪桌在左、武器桌在右）
    if (this.isPad) {
      this.weaponTablePos = new THREE.Vector3(8, 0, built.spawn.z - 2);
      this.modTablePos = new THREE.Vector3(2, 0, built.spawn.z - 2);
    } else {
      this.weaponTablePos = null;
      this.modTablePos = null;
    }

    // UI
    document.getElementById('lobby').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('pause').classList.add('hidden');
    document.getElementById('result').classList.add('hidden');
    document.getElementById('rangePicker').classList.add('hidden');
    document.getElementById('padModPicker').classList.add('hidden');
    this.rangePickerOpen = false;
    this.padModOpen = false;
    document.getElementById('waveNum').textContent = this.isRange ? '∞' : 1;
    document.getElementById('enemyLeft').textContent = this.isRange ? RANGE_DISTANCES.length : 0;
    document.getElementById('killFeed').innerHTML = '';
    document.getElementById('popupFeed').innerHTML = '';
    document.getElementById('scopeOverlay').classList.add('hidden');
    document.getElementById('spinWrap').classList.add('hidden');
    document.getElementById('wpName').textContent = lo.primary.name;
    this.updateAmmoUI();
    this.updateCrosshair();
    this.updateOpticButton();
    document.getElementById('hudKills').textContent = '0';
    document.getElementById('hudAcc').textContent = '--';

    this.updateSkillPanel();

    this.running = true;
    this.paused = false;
    this.inLobby = false;
    this.clock.start();
    this.requestLock();
  },

  cleanup() {
    // 清理场景资源
    if (this.map) {      this.scene.remove(this.map);
      this.map.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
          else o.material.dispose();
        }
      });
    }
    if (this.viewModel) {
      while (this.viewModel.children.length) this.viewModel.remove(this.viewModel.children[0]);
    }
    this.bots.forEach(b => {
      if (b.mesh) this.scene.remove(b.mesh);
      if (b.label) {
        this.scene.remove(b.label);
        if (b.label.material.map) b.label.material.map.dispose();
        b.label.material.dispose();
      }
    });
    this.pickups.forEach(p => { if (p.mesh) this.scene.remove(p.mesh); });
    this.particles.forEach(p => { this.scene.remove(p.mesh); });
    this.tracers.forEach(t => this.scene.remove(t));
    if (this.weatherGroup) { this.scene.remove(this.weatherGroup); this.weatherGroup = null; }
    // 载具与玩家身体
    (this.vehicles || []).forEach(v => { if (v.mesh) this.scene.remove(v.mesh); });
    this.vehicles = [];
    this.riding = null;
    if (this.playerBody) { this.scene.remove(this.playerBody); this.playerBody = null; }
  },

  /* ===================================================================
     视图模型（第一人称枪）
     =================================================================== */
  buildViewModel(weapon) {
    this.viewModel.visible = true;
    while (this.viewModel.children.length) {
      const c = this.viewModel.children[0];
      this.viewModel.remove(c);
    }
    const mods = modList(weapon.id);
    const gun = buildGunModel(weapon, mods);
    const bb = new THREE.Box3().setFromObject(gun);
    const size = bb.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    // 按长度缩放，使枪身占据合理视屏比例；皮肤武器放大 35% 更有压迫感
    const skinScale = (typeof skinForWeapon === 'function' && skinForWeapon(weapon.id) !== 'skin_default') ? 1.35 : 1;
    const s = 0.33 / maxDim * skinScale;
    gun.scale.setScalar(s);
    const center = bb.getCenter(new THREE.Vector3());
    // 把枪的包围盒中心对齐到握把位置（大致在原点后方），枪口朝 -Z
    gun.position.set(-center.x * s, -center.y * s, -center.z * s);
    // 第一人称角度：略微内收，让玩家看到枪身侧面
    gun.rotation.y = -0.075;

    // 视模型使用独立光照，避免被场景阴影压黑
    gun.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });

    const holder = new THREE.Group();
    holder.add(gun);
    holder.position.set(0.155, -0.135, -0.34);
    this.viewModel.add(holder);
    this.gunHolder = holder;
    this.curGunModel = gun;

    // 手臂
    this.arms = buildArms();
    this.arms.scale.setScalar(0.78);
    this.arms.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    this.viewModel.add(this.arms);

    // 枪口闪光：四角星 + 亮核，比单纯的圆形光斑更像真实枪焰
    const fc = document.createElement('canvas');
    fc.width = fc.height = 128;
    const fx = fc.getContext('2d');
    fx.translate(64, 64);
    fx.fillStyle = '#ffffff';
    fx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? 60 : 13;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) fx.moveTo(x, y); else fx.lineTo(x, y);
    }
    fx.closePath(); fx.fill();
    const core = fx.createRadialGradient(0, 0, 0, 0, 0, 30);
    core.addColorStop(0, 'rgba(255,255,255,1)');
    core.addColorStop(0.45, 'rgba(255,240,190,0.95)');
    core.addColorStop(1, 'rgba(255,180,80,0)');
    fx.fillStyle = core;
    fx.beginPath(); fx.arc(0, 0, 30, 0, Math.PI * 2); fx.fill();
    const flashTex = new THREE.CanvasTexture(fc);
    flashTex.colorSpace = THREE.SRGBColorSpace;
    this.muzzleFlash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: flashTex, color: 0xffddaa, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthTest: false
    }));
    this.muzzleFlash.scale.setScalar(0.28);
    // 从枪模上的锚点取真实枪口位置（已考虑旋转/缩放/中心偏移），避免火焰飘在错误位置
    let flashPos;
    const anchor = gun.userData.muzzleAnchor;
    if (anchor) {
      gun.updateWorldMatrix(true, false);
      holder.updateWorldMatrix(true, false);
      const wp = anchor.getWorldPosition(new THREE.Vector3());
      // viewModel 自身可能在相机下，这里把它转换回 viewModel 局部坐标
      this.viewModel.updateWorldMatrix(true, false);
      flashPos = this.viewModel.worldToLocal(wp);
    } else {
      const mz = (gun.userData.muzzleZ || -1) * s - center.z * s;
      flashPos = new THREE.Vector3(holder.position.x + 0.02, holder.position.y + 0.04, mz - 0.08);
    }
    this.muzzleFlash.position.copy(flashPos);
    this.viewModel.add(this.muzzleFlash);
    // 枪口火光：让周围枪身也被瞬间照亮
    if (this.muzzleLight) this.viewModel.remove(this.muzzleLight);
    this.muzzleLight = new THREE.PointLight(0xffb861, 0, 2.4, 2);
    this.muzzleLight.position.copy(this.muzzleFlash.position);
    this.viewModel.add(this.muzzleLight);

    this.gunBasePos = holder.position.clone();
    this.gunBaseRot = new THREE.Euler(0, 0.02, 0);

    // 激光
    this.hasLaser = mods.includes('laser_tac');
  },

  switchSlot(i) {
    if (this.curSlot === i || this.reloading) return;
    this.curSlot = i;
    this.reloading = false;
    this.fireCooldown = 0.28;
    this.spinT = 0;
    this.spinRatio = 0;
    this.semiLatch = false;
    const sw = document.getElementById('spinWrap');
    if (sw) sw.classList.add('hidden');
    this.buildViewModel(this.weapons[i]);
    document.getElementById('wpName').textContent = this.weapons[i].name;
    this.updateAmmoUI();
    this.updateCrosshair();
    this.updateOpticButton();
    // 切换动画
    this.switchT = 0.32;
  },

  /* ===================================================================
     主循环
     =================================================================== */
  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(this.clock ? this.clock.getDelta() : 0.016, 0.05);

    if (this.running && !this.paused) {
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    } else if (this.inLobby) {
      this.updateLobby(dt);
      this.renderer.render(this.lobbyScene, this.lobbyCam);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  },

  lobbyTime: 0,
  updateLobby(dt) {
    this.lobbyTime += dt;
    if (this.lobbyModels) {
      this.lobbyModels.rotation.y = Math.sin(this.lobbyTime * 0.28) * 0.28;
      this.lobbyModels.children.forEach((m, i) => {
        m.rotation.y = Math.PI * 0.5 + Math.sin(this.lobbyTime * 0.5 + i * 2) * 0.35;
        m.position.y = Math.sin(this.lobbyTime * 0.9 + i * 1.7) * 0.22;
      });
    }
    if (this.lobbyCam) {
      this.lobbyCam.position.x = Math.sin(this.lobbyTime * 0.16) * 1.4;
      this.lobbyCam.position.y = 1.2 + Math.sin(this.lobbyTime * 0.24) * 0.24;
      this.lobbyCam.lookAt(0, 0, 0);
    }
  },
};
