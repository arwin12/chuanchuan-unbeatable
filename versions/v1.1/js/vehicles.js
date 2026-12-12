/* ===================================================================
   GUNFORCE — 载具系统
   六种载具：武装直升机 / 轻型直升机 / 战斗机 / 主战坦克 / 全地形车 / 摩托车
   操作：M 上下车 · W 前进 · S 后退 · A 左转 · D 右转 · 左键机枪 · H 导弹
   =================================================================== */

// 与 models.js 的 VEHICLE_MODEL_SCALE 保持一致，用于缩放交互距离 / 枪口 / 相机
const VEH_SCALE = 1.32;

Object.assign(GAME, {

  /* ---------------- 状态 ---------------- */
  vehicles: [],
  vehNear: null,       // 可上车的载具（在交互范围内）
  riding: null,        // 当前驾驶的载具
  vehCam: 0,           // 载具相机模式：0 追尾 / 1 座舱 / 2 环绕

  /* ===================================================================
     生成载具（在 buildMap 之后调用）
     =================================================================== */
  spawnVehicles() {
    // 清掉旧的
    (this.vehicles || []).forEach(v => { if (v.mesh) this.scene.remove(v.mesh); });
    this.vehicles = [];
    this.riding = null;
    this.vehNear = null;

    if (!this.mapData || this.mapData.id !== 'vehiclepad') return;
    if (typeof VEHICLE_PAD_LAYOUT === 'undefined') return;

    VEHICLE_PAD_LAYOUT.forEach(slot => {
      const def = VEHICLES.find(v => v.id === slot.id);
      if (!def) return;
      const mesh = buildVehicleModel(def.id);
      mesh.position.set(slot.x, def.kind === 'air' ? 1.0 : 0, slot.z);
      mesh.rotation.y = slot.rot;
      this.scene.add(mesh);

      this.vehicles.push({
        def, id: def.id, mesh,
        pos: mesh.position.clone(),
        yaw: slot.rot,
        vel: 0,            // 前进速度
        vy: 0,             // 垂直速度（飞行用）
        hp: def.hp, maxHp: def.hp,
        cool: 0,           // 机枪冷却
        mslCool: 0,        // 导弹冷却
        ammo: def.missiles ? def.missiles.count : 0,
        rotorT: 0,
        alive: true,
        homeY: def.kind === 'air' ? 1.0 : 0,
        isAir: def.kind === 'air',
        turretYaw: 0,
      });
    });
  },

  /* ===================================================================
     交互：找到最近的载具
     =================================================================== */
  updateVehicleProximity() {
    const p = this.player;
    let best = null, bestD = 1e9;
    for (const v of this.vehicles) {
      if (!v.alive) continue;
      const d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z);
      const reach = (v.isAir ? 6.5 : 5.0) * VEH_SCALE;
      if (d < reach && d < bestD) { bestD = d; best = v; }
    }
    this.vehNear = best;
    return best;
  },

  /* ===================================================================
     上 / 下车
     =================================================================== */
  toggleVehicle() {
    if (!this.running || this.paused) return;
    if (this.riding) { this.dismount(); return; }

    const v = this.updateVehicleProximity();
    if (!v) {
      if (this.mapData && this.mapData.id === 'vehiclepad') {
        this.addPopup('附近没有载具', '#ff4d4d');
      }
      return;
    }
    this.mount(v);
  },

  mount(v) {
    this.riding = v;
    this.mouseDown = false;
    this.rmb = false;
    this.player.ads = false;
    this.reloading = false;
    this.vehCam = 0;

    // 第一人称枪模隐藏，改用载具视角
    if (this.viewModel) this.viewModel.visible = false;
    if (this.gunHolder) this.gunHolder.visible = false;
    if (this.arms) this.arms.visible = false;
    // 驾驶时不显示玩家身体（否则会变成站在车旁的幽灵）
    if (this.playerBody) this.playerBody.visible = false;

    // 载具初始姿态：地面载具落到地面，飞行器起飞悬停
    if (v.isAir) {
      v.pos.y = Math.max(v.pos.y, v.id === 'jet_f22' ? 10 : 8);
      v.vy = 0;
    } else {
      v.pos.y = 0;
      v.vy = 0;
    }

    document.getElementById('vehHud').classList.remove('hidden');
    document.getElementById('vehName').textContent = v.def.name;
    document.getElementById('vehKind').textContent = v.isAir ? '空中' : '地面';
    // 飞行器才显示升降键位提示
    const liftHint = document.getElementById('vehLiftHint');
    if (liftHint) liftHint.classList.toggle('hidden', !v.isAir);
    document.getElementById('vehMsl').textContent = v.def.hasMissile ? v.ammo : '—';
    document.getElementById('crosshair').classList.add('veh');
    document.getElementById('camBadge').classList.remove('hidden');
    this.updateCamBadge();
    this.addPopup(`已登上 ${v.def.name}`, '#7ff0ff');
    this.sfx('reload');
  },

  dismount() {
    const v = this.riding;
    if (!v) return;

    // 找一个不被占用的落地点
    const p = this.player;
    const out = new THREE.Vector3(v.pos.x, 0, v.pos.z);
    const dirs = [[0, 3.4], [3.4, 0], [-3.4, 0], [0, -3.4], [3.4, 3.4], [-3.4, -3.4]];
    for (const [dx, dz] of dirs) {
      const nx = v.pos.x + dx, nz = v.pos.z + dz;
      if (!this.posBlocked(nx, nz, p.radius)) { out.set(nx, 0, nz); break; }
    }
    // 若飞行器在高空，直接落回地面（避免摔死）
    p.pos.set(out.x, Math.max(0, v.pos.y > 3 ? 0 : v.pos.y), out.z);
    p.vel.set(0, 0, 0);
    p.onGround = true;

    this.riding = null;
    // 下车后恢复第一人称枪模（第三人称时不显示）
    if (this.viewModel) this.viewModel.visible = this.cameraMode === 0;
    if (this.gunHolder) this.gunHolder.visible = this.cameraMode === 0;
    if (this.arms) this.arms.visible = this.cameraMode === 0;
    if (this.playerBody) this.playerBody.visible = this.cameraMode !== 0;

    document.getElementById('vehHud').classList.add('hidden');
    const lh = document.getElementById('vehLiftHint');
    if (lh) lh.classList.add('hidden');
    document.getElementById('crosshair').classList.remove('veh');
    if (this.cameraMode === 0) document.getElementById('camBadge').classList.add('hidden');
    this.addPopup('已离开载具', '#9aa3ab');
    this.sfx('reload');
  },

  /* ===================================================================
     每帧更新（由 update() 调用）
     =================================================================== */
  updateVehicles(dt) {
    const p = this.player;

    // 世界空间文字牌：按距离缩放，近处不会糊满屏幕
    this.updateWorldLabels();

    // 旋翼 / 喷口动画：所有载具都跑，视觉上更活
    for (const v of this.vehicles) {
      if (!v.alive) continue;
      const rotor = v.mesh.userData.rotor;
      const tail = v.mesh.userData.tailRotor;
      const speedK = this.riding === v ? Math.min(1, 0.4 + Math.abs(v.vel) / 20) : 0.25;
      if (rotor) rotor.rotation.y += dt * 26 * speedK;
      if (tail) tail.rotation.x += dt * 40 * speedK;
    }

    if (!this.riding) { this.updateVehicleProximity(); return; }

    const v = this.riding;
    const def = v.def;
    const K = this.keys;

    // ---- 输入（A = 左转，D = 右转）
    let throttle = 0;
    if (K['KeyW'] || K['ArrowUp']) throttle += 1;
    if (K['KeyS'] || K['ArrowDown']) throttle -= 1;
    let steer = 0;
    if (K['KeyA'] || K['ArrowLeft']) steer += 1;    // 左
    if (K['KeyD'] || K['ArrowRight']) steer -= 1;   // 右

    // ---- 速度
    const maxF = def.maxSpeed;
    const maxR = -def.maxSpeed * 0.42;
    if (throttle !== 0) {
      v.vel += throttle * def.accel * dt;
      v.vel = Math.max(maxR, Math.min(maxF, v.vel));
    } else {
      // 自然减速
      const drag = v.isAir ? 0.55 : 1.6;
      v.vel *= Math.pow(0.5, dt * drag * 2);
      if (Math.abs(v.vel) < 0.15) v.vel = 0;
    }

    // ---- 转向：速度越快转向越钝，但悬停也能原地转
    const speedRatio = Math.min(1, Math.abs(v.vel) / (maxF * 0.55));
    let turnRate = def.turn * (0.35 + speedRatio * 0.65);
    if (v.isAir) turnRate *= 1.0;
    if (steer !== 0) {
      // 倒车时方向反转（和真车一致）
      const dirSign = v.vel < -0.4 ? -1 : 1;
      v.yaw += steer * turnRate * dirSign * dt;
    }

    // ---- 垂直：飞行器用 Space 上升 / Shift 下降；地面载具跳不过去
    if (v.isAir) {
      let lift = 0;
      if (K['Space']) lift += 1;
      if (K['ShiftLeft'] || K['ShiftRight']) lift -= 1;
      // Ctrl 作为快速下降（比 Shift 更猛），方便紧急降落
      if (K['ControlLeft'] || K['ControlRight']) lift -= 1.8;
      // 无输入时自动维持悬停高度
      if (lift === 0) {
        const hoverY = v.id === 'jet_f22' ? 12 : 9;
        const targetY = Math.max(v.homeY, hoverY);
        v.vy += ((targetY - v.pos.y) * 1.6 - v.vy * 2.2) * dt;
      } else {
        v.vy += lift * 16 * dt;
      }
      v.vy = Math.max(-14, Math.min(14, v.vy));
      // 战斗机始终向前冲一点，模拟升力
      if (v.id === 'jet_f22' && Math.abs(v.vel) < maxF * 0.3) v.vel += maxF * 0.5 * dt;
    } else {
      v.vy = 0;
    }

    // ---- 位移
    const fwdX = -Math.sin(v.yaw), fwdZ = -Math.cos(v.yaw);
    const nx = v.pos.x + fwdX * v.vel * dt;
    const nz = v.pos.z + fwdZ * v.vel * dt;

    // 地面载具撞墙就停；飞行器允许飞过障碍物（但要留在场地内）
    if (v.isAir) {
      const half = this.mapData.size / 2 - 6;
      v.pos.x = Math.max(-half, Math.min(half, nx));
      v.pos.z = Math.max(-half, Math.min(half, nz));
      v.pos.y = Math.max(0.6, v.pos.y + v.vy * dt);
    } else {
      const blocked = this.vehicleBlocked(nx, nz, 1.3);
      if (!blocked) { v.pos.x = nx; v.pos.z = nz; }
      else { v.vel *= 0.25; }   // 撞击减速
      v.pos.y = 0;
    }

    // 应用姿态
    v.mesh.position.copy(v.pos);
    v.mesh.rotation.y = v.yaw;

    // 载具姿态倾斜：转向侧倾 + 加速抬头
    const bank = -steer * Math.min(0.35, Math.abs(v.vel) / maxF * 0.4);
    const pitchTilt = -throttle * 0.06;
    v.mesh.rotation.z += (bank - v.mesh.rotation.z) * Math.min(1, dt * 5);
    v.mesh.rotation.x += (pitchTilt - v.mesh.rotation.x) * Math.min(1, dt * 5);

    // 炮塔跟随视角（坦克）
    if (v.mesh.userData.turret) {
      v.mesh.userData.turret.rotation.y += (p.yaw - v.yaw - v.mesh.userData.turret.rotation.y) * Math.min(1, dt * 6);
    }

    // ---- 相机
    this.updateVehicleCamera(dt, v);

    // ---- 武器冷却
    v.cool = Math.max(0, v.cool - dt);
    v.mslCool = Math.max(0, v.mslCool - dt);

    // 机枪：按住左键连发
    if (this.mouseDown && v.cool <= 0) this.fireVehicleGun(v);

    // 玩家位置跟随载具（敌人 AI 用）
    p.pos.set(v.pos.x, v.pos.y, v.pos.z);
    p.vel.set(0, 0, 0);

    this.updateVehicleHud(v);
  },

  /* ===================================================================
     世界空间文字牌：按距离缩放 / 淡出
     近距离不至于糊住屏幕，远距离依然可读
     =================================================================== */
  updateWorldLabels() {
    if (!this.map) return;
    const camPos = this.camera.position;
    this.map.traverse(o => {
      if (!o.isSprite || o.userData.maxDist === undefined) return;
      const d = camPos.distanceTo(o.position);
      const md = o.userData.maxDist;
      // 超过 2.5 倍距离后隐藏
      if (d > md * 2.5) { o.visible = false; return; }
      o.visible = true;
      // 近处线性缩小，最低 25%
      const k = Math.max(0.25, Math.min(1, d / md));
      const s = o.userData.baseScale || (o.userData.baseScale = { x: o.scale.x, y: o.scale.y });
      o.scale.set(s.x * k, s.y * k, 1);
      // 太近就淡出
      o.material.opacity = Math.max(0, Math.min(1, (d - 4) / 8));
    });
  },

  /* 载具 AABB 碰撞（地面载具） */
  vehicleBlocked(x, z, radius) {    for (const o of this.obstacles) {
      if (o.maxY <= 0.3) continue;         // 地面贴花不算
      if (x + radius > o.minX && x - radius < o.maxX &&
        z + radius > o.minZ && z - radius < o.maxZ) return true;
    }
    return false;
  },

  /* ===================================================================
     载具相机：三种视角循环
     =================================================================== */
  updateVehicleCamera(dt, v) {
    const p = this.player;
    const cam = this.camera;
    const fwdX = -Math.sin(v.yaw), fwdZ = -Math.cos(v.yaw);

    if (this.vehCam === 1) {
      // 座舱视角：坐在驾驶位，跟随鼠标看四周
      const seatY = (v.isAir ? 1.15 : (v.id === 'tank_mb' ? 1.95 : 1.35)) * VEH_SCALE;
      cam.position.set(v.pos.x - fwdX * 0.4 * VEH_SCALE, v.pos.y + seatY, v.pos.z - fwdZ * 0.4 * VEH_SCALE);
      cam.rotation.order = 'YXZ';
      cam.rotation.y = p.yaw;
      cam.rotation.x = p.pitch;
      cam.rotation.z = 0;
    } else if (this.vehCam === 2) {
      // 环绕视角：绕载具缓慢旋转
      this.vehOrbit = (this.vehOrbit || 0) + dt * 0.5;
      const r = (v.isAir ? 16 : 11) * VEH_SCALE;
      const a = v.yaw + Math.PI + this.vehOrbit * 0.4;
      cam.position.set(
        v.pos.x + Math.sin(a) * r,
        v.pos.y + (v.isAir ? 6 : 4.5),
        v.pos.z + Math.cos(a) * r
      );
      cam.lookAt(v.pos.x, v.pos.y + 1, v.pos.z);
      cam.rotation.z = 0;
    } else {
      // 追尾视角：略高、略后，带轻微跟随延迟
      // 距离/高度按载具体型缩放：坦克够大要更远，否则履带会糊住画面边缘
      const sizeK = v.isAir ? 1 : (v.id === 'tank_mb' ? 1.35 : (v.id === 'atv' ? 0.78 : 0.72));
      // 模型已整体放大，相机保持原距离即可（再乘系数会让载具显得更远）
      const back = (v.isAir ? 11 : 8.5) * (v.isAir ? 1 : sizeK);
      const up = (v.isAir ? 4.2 : 3.6) * (v.isAir ? 1 : (v.id === 'tank_mb' ? 1.25 : 0.92));
      const tx = v.pos.x - fwdX * back;
      const tz = v.pos.z - fwdZ * back;
      const ty = v.pos.y + up;
      cam.position.x += (tx - cam.position.x) * Math.min(1, dt * 7);
      cam.position.y += (ty - cam.position.y) * Math.min(1, dt * 5);
      cam.position.z += (tz - cam.position.z) * Math.min(1, dt * 7);
      cam.lookAt(v.pos.x + fwdX * 6, v.pos.y + (v.isAir ? 1.2 : 0.9), v.pos.z + fwdZ * 6);
      // 侧倾
      cam.rotation.z = v.mesh.rotation.z * 0.4;
    }

    // 飞行时视野更广
    const targetFov = v.isAir ? 84 : 78;
    cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 6);
    cam.updateProjectionMatrix();
  },

  cycleVehicleCam() {
    if (!this.riding) return;
    this.vehCam = (this.vehCam + 1) % 3;
    const names = ['追尾视角', '座舱视角', '环绕视角'];
    this.addPopup(names[this.vehCam], '#7ff0ff');
  },

  /* ===================================================================
     载具机枪（左键）
     =================================================================== */
  fireVehicleGun(v) {
    const g = v.def.gun;
    if (!g) return;
    v.cool = 60 / Math.max(1, g.rpm);

    // 枪口位置：载具前方
    const fwdX = -Math.sin(v.yaw), fwdZ = -Math.cos(v.yaw);
    const muzzleY = v.pos.y + (v.isAir ? 0.1 : (v.id === 'tank_mb' ? 1.0 : 0.9)) * VEH_SCALE;
    const origin = new THREE.Vector3(
      v.pos.x + fwdX * 2.2 * VEH_SCALE,
      muzzleY,
      v.pos.z + fwdZ * 2.2 * VEH_SCALE
    );

    // 方向：座舱视角用准星，其余沿载具朝向 + 轻微散布
    let dir;
    if (this.vehCam === 1) {
      dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
    } else {
      dir = new THREE.Vector3(fwdX, Math.sin(this.player.pitch) * 0.6, fwdZ).normalize();
    }
    const sp = g.spread;
    dir.x += (Math.random() - 0.5) * sp * 2;
    dir.y += (Math.random() - 0.5) * sp * 2;
    dir.z += (Math.random() - 0.5) * sp * 2;
    dir.normalize();

    // 曳光 + 火光
    this.spawnVehicleTracer(origin, dir, g.color);
    this.sfx('shot', { cat: 'HEAVY', vol: 0.16 });

    // 命中判定：复用 hitscan 但换一套伤害参数
    const fakeW = {
      finalDmg: g.dmg, finalRange: g.range, finalPierce: 1,
      cat: 'HEAVY', id: 'veh_gun'
    };
    this.hitscan(origin, dir, fakeW, true);

    // 地面弹着点火花
    const t = this.rayObstacles(origin, dir, g.range);
    if (t < g.range) {
      const hp = origin.clone().add(dir.clone().multiplyScalar(t));
      this.spawnImpact(hp, dir, fakeW);
    }
  },

  spawnVehicleTracer(origin, dir, color) {
    const len = 9;
    const end = origin.clone().add(dir.clone().multiplyScalar(len));
    const geo = new THREE.BufferGeometry().setFromPoints([origin, end]);
    const mat = new THREE.LineBasicMaterial({
      color: color || 0xffdd66, transparent: true, opacity: 0.85
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ mesh: line, life: 0.1, maxLife: 0.1 });
  },

  /* ===================================================================
     载具导弹（H）
     武装直升机 / 战斗机 = 空空 / 空对地导弹；坦克 = 炮射导弹
     =================================================================== */
  fireVehicleMissile() {
    const v = this.riding;
    if (!v) return;
    if (!v.def.hasMissile || !v.def.missiles) {
      this.addPopup('该载具没有挂载导弹', '#ff4d4d');
      return;
    }
    if (v.ammo <= 0) {
      this.addPopup('导弹已耗尽', '#ff4d4d');
      this.sfx('empty');
      return;
    }
    if (v.mslCool > 0) return;
    v.mslCool = 0.85;
    v.ammo--;

    const m = v.def.missiles;
    const fwdX = -Math.sin(v.yaw), fwdZ = -Math.cos(v.yaw);

    // 双联挂架：左右交替发射
    v.mslSide = (v.mslSide || 1) * -1;
    const sideX = Math.cos(v.yaw) * 1.6 * VEH_SCALE * v.mslSide;
    const sideZ = -Math.sin(v.yaw) * 1.6 * VEH_SCALE * v.mslSide;

    const origin = new THREE.Vector3(
      v.pos.x + fwdX * 2.6 * VEH_SCALE + sideX,
      v.pos.y + (v.isAir ? -0.1 : 1.1) * VEH_SCALE,
      v.pos.z + fwdZ * 2.6 * VEH_SCALE + sideZ
    );

    // 方向：座舱视角朝准星，否则朝载具正前方
    let dir;
    if (this.vehCam === 1) {
      dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
    } else {
      dir = new THREE.Vector3(fwdX, v.isAir ? 0 : 0.02, fwdZ).normalize();
    }

    this.launchMissile(origin, dir, m, v);
    this.missileLaunchFx(origin, dir);

    this.addPopup(`${m.name} 发射 · 剩余 ${v.ammo}`, '#ffb020');
    this.sfx('explode');
    document.getElementById('vehMsl').textContent = v.ammo;
  },

  /**
   * 导弹发射画面：挂点火球 + 发射冲击环 + 浓烟柱 + 瞬间强光 + 镜头震动
   */
  missileLaunchFx(origin, dir) {
    if (!this.scene) return;

    // 1) 发射火球（朝后喷出的亮橙锥）
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    flash.position.copy(origin);
    this.scene.add(flash);
    this.effects.push({ mesh: flash, life: 0.22, maxLife: 0.22, type: 'explode', radius: 0.55 });

    // 2) 发射冲击环（沿发射方向扩散）
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.45, 0.06, 6, 20),
      new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ring.position.copy(origin);
    ring.lookAt(origin.clone().add(dir));
    this.scene.add(ring);
    this.effects.push({ mesh: ring, life: 0.34, maxLife: 0.34, type: 'ring' });

    // 3) 挂点瞬时强光
    const light = new THREE.PointLight(0xffa833, 8, 14, 2);
    light.position.copy(origin);
    this.scene.add(light);
    this.effects.push({ mesh: light, life: 0.26, maxLife: 0.26, type: 'light', power: 8 });

    // 4) 喷口浓烟：向后下方飘散并膨胀
    const back = dir.clone().multiplyScalar(-1);
    for (let i = 0; i < 10; i++) {
      const s = 0.16 + Math.random() * 0.18;
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(s, 6, 5),
        new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0xffcc77 : 0x6b6b6b, transparent: true, opacity: 0.45 })
      );
      m.position.copy(origin);
      this.scene.add(m);
      this.effects.push({
        mesh: m,
        life: 1.3,
        maxLife: 1.3,
        type: 'smoke',
        baseOpacity: 0.5,
        vel: new THREE.Vector3(
          back.x * (1 + Math.random() * 2) + (Math.random() - 0.5),
          (Math.random() - 0.3) * 1.2,
          back.z * (1 + Math.random() * 2) + (Math.random() - 0.5)
        ),
      });
    }

    // 5) 镜头震动
    this.shake = Math.min(1.4, (this.shake || 0) + 0.22);
  },

  launchMissile(origin, dir, m, srcVeh) {
    // 导弹模型：细长弹体 + 尾焰
    const grp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.9, 8), mat(0xc8ccd0));
    body.rotation.x = Math.PI / 2;
    grp.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 8), mat(0x8b3a2e));
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -0.56;
    grp.add(nose);
    [-1, 1].forEach(s => {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.2), mat(0x555b60));
      fin.position.set(s * 0.11, 0, 0.34);
      grp.add(fin);
    });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.5, 8),
      new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.85 }));
    flame.rotation.x = Math.PI / 2;
    flame.position.z = 0.65;
    grp.add(flame);
    grp.userData.flame = flame;

    grp.position.copy(origin);
    // 让模型朝向飞行方向
    grp.lookAt(origin.clone().add(dir));
    this.scene.add(grp);

    this.bullets.push({
      mesh: grp,
      pos: origin.clone(),
      vel: dir.clone().multiplyScalar(m.speed),
      dir: dir.clone(),
      dmg: m.dmg,
      explode: m.radius,
      radius: m.radius,
      color: m.color || 0xffaa44,
      life: 6.5,
      guided: m.kind === 'aam',   // 空空导弹带追踪
      owner: 'veh',
      target: null,
    });
  },

  /* ===================================================================
     载具 HUD
     =================================================================== */
  updateVehicleHud(v) {
    const hpPct = Math.max(0, Math.round(v.hp / v.maxHp * 100));
    const fill = document.getElementById('vehHpFill');
    if (fill) {
      fill.style.width = hpPct + '%';
      fill.style.background = hpPct > 60 ? 'linear-gradient(90deg,#3ec46d,#6ee7a0)'
        : hpPct > 25 ? 'linear-gradient(90deg,#d9a441,#f5c542)'
          : 'linear-gradient(90deg,#c4372a,#ff6b3d)';
    }
    const txt = document.getElementById('vehHpText');
    if (txt) txt.textContent = hpPct + '%';

    const spd = document.getElementById('vehSpeed');
    if (spd) spd.textContent = Math.abs(Math.round(v.vel * 3.6));
    const alt = document.getElementById('vehAlt');
    if (alt) alt.textContent = Math.round(v.pos.y);
    const msl = document.getElementById('vehMsl');
    if (msl) msl.textContent = v.def.hasMissile ? v.ammo : '—';
  },

  /* 载具受伤（被敌人/爆炸波及） */
  damageVehicle(v, dmg) {
    if (!v || !v.alive) return;
    v.hp -= dmg;
    if (v.hp <= 0) {
      v.hp = 0;
      v.alive = false;
      this.explodeAt(v.pos.clone(), 6, 60, 0xff8833);
      v.mesh.visible = false;
      if (this.riding === v) this.dismount();
      this.addPopup(`${v.def.name} 已被摧毁`, '#ff4d4d');
    }
  },

  /* ===================================================================
     相机模式（第一 / 第二 / 第三人称）
     =================================================================== */
  cameraMode: 0,       // 0 第一人称 / 1 第二人称（越肩） / 2 第三人称
  playerBody: null,

  cycleCamera() {
    if (this.riding) { this.cycleVehicleCam(); return; }
    this.cameraMode = (this.cameraMode + 1) % 3;
    const names = ['第一人称', '第二人称', '第三人称'];
    this.addPopup(names[this.cameraMode], '#7ff0ff');
    this.updateCamBadge();
    // 第三人称需要玩家身体模型
    if (this.cameraMode !== 0 && !this.playerBody) {
      this.playerBody = buildPlayerBody();
      this.scene.add(this.playerBody);
    }
    if (this.playerBody) this.playerBody.visible = this.cameraMode !== 0;
    if (this.viewModel) this.viewModel.visible = this.cameraMode === 0;
    if (this.gunHolder) this.gunHolder.visible = this.cameraMode === 0;
    if (this.arms) this.arms.visible = this.cameraMode === 0 && !this.player.ads;
    document.getElementById('camBadge').classList.remove('hidden');
    document.getElementById('camBadge').classList.toggle('third', this.cameraMode !== 0);
  },

  updateCamBadge() {
    const el = document.getElementById('camModeName');
    if (!el) return;
    const names = ['第一人称', '第二人称', '第三人称'];
    el.textContent = this.riding
      ? ['追尾视角', '座舱视角', '环绕视角'][this.vehCam]
      : names[this.cameraMode];
  },

  /* 第三人称相机（在 updatePlayer 之后调用） */
  updateThirdPersonCamera(dt) {
    const p = this.player;
    const cam = this.camera;
    const fwdX = -Math.sin(p.yaw), fwdZ = -Math.cos(p.yaw);
    const rightX = Math.cos(p.yaw), rightZ = -Math.sin(p.yaw);

    // 第二人称：越肩，距离更近、偏右
    const isShoulder = this.cameraMode === 1;
    const dist = isShoulder ? 2.6 : 5.2;
    const side = isShoulder ? 0.72 : 1.05;
    const up = isShoulder ? 1.72 : 2.35;

    // 俯仰影响相机高度
    const pitchLift = Math.sin(-p.pitch) * (isShoulder ? 0.5 : 1.4);

    const tx = p.pos.x - fwdX * dist + rightX * side;
    const tz = p.pos.z - fwdZ * dist + rightZ * side;
    const ty = p.pos.y + up + pitchLift;

    // 平滑跟随
    const k = Math.min(1, dt * 12);
    cam.position.x += (tx - cam.position.x) * k;
    cam.position.y += (ty - cam.position.y) * k;
    cam.position.z += (tz - cam.position.z) * k;

    // 相机看向准星方向
    const lookAt = new THREE.Vector3(
      cam.position.x + fwdX * 20,
      cam.position.y + Math.tan(p.pitch) * 20,
      cam.position.z + fwdZ * 20
    );
    cam.lookAt(lookAt);

    // 相机不能穿墙：从玩家到相机做一次射线，被挡住就拉近
    // 注意不能拉得太近，否则玩家模型会被挤出画面（第三人称就看不到自己了）
    const origin = new THREE.Vector3(p.pos.x, p.pos.y + p.height * 0.9, p.pos.z);
    const toCam = cam.position.clone().sub(origin);
    const distToCam = toCam.length();
    if (distToCam > 0.2) {
      const d = toCam.clone().normalize();
      const hitT = this.rayObstacles(origin, d, distToCam);
      const minDist = isShoulder ? 1.3 : 2.4;   // 保留足够距离让角色留在画面内
      if (hitT < distToCam - 0.15) {
        cam.position.copy(origin).add(d.multiplyScalar(Math.max(minDist, hitT - 0.25)));
      }
    }

    // 玩家身体朝向
    if (this.playerBody) {
      this.playerBody.visible = true;
      // 角色略微前移，避免被相机近平面裁掉
      this.playerBody.position.set(p.pos.x + fwdX * 0.18, p.pos.y, p.pos.z + fwdZ * 0.18);
      this.playerBody.rotation.y = p.yaw + Math.PI;
      // 上下半身分离：头部跟随俯仰
      const head = this.playerBody.userData.head;
      if (head) head.rotation.x = -p.pitch * 0.55;
      // 走动时摆腿
      const spd = Math.hypot(p.vel.x, p.vel.z);
      const walk = (this.bobT || 0) * 1.6;
      const swing = Math.min(1, spd / 5) * 0.55;
      const legL = this.playerBody.userData.legL, legR = this.playerBody.userData.legR;
      if (legL) legL.rotation.x = Math.sin(walk) * swing;
      if (legR) legR.rotation.x = -Math.sin(walk) * swing;
      const armL = this.playerBody.userData.armL, armR = this.playerBody.userData.armR;
      if (armL) armL.rotation.x = -Math.sin(walk) * swing * 0.5 - 0.9;
      if (armR) armR.rotation.x = Math.sin(walk) * swing * 0.5 - 0.9;
    }

    // 第三人称视野略广
    const targetFov = p.ads ? 76 / (this.weapons[this.curSlot].finalZoom || 1) : 80;
    cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 10);
    cam.updateProjectionMatrix();
  },

  /* ===================================================================
     皮肤：装配后即时重建当前武器视图模型
     =================================================================== */
  refreshSkin() {
    if (!this.running || !this.weapons || !this.weapons[this.curSlot]) return;
    if (this.riding) {
      this.addPopup('皮肤已更换 · 下车后生效', '#c9a0ff');
      return;
    }
    const w = this.weapons[this.curSlot];
    this.buildViewModel(w);
    // 皮肤发光部件的脉冲动画标记
    const skinAnim = this.curGunModel && this.curGunModel.userData.skinAnimated;
    this.skinPulseT = skinAnim ? 0 : null;
    const sk = resolveSkin((SAVE.loadout && SAVE.loadout.skin) || 'skin_default');
    this.addPopup(`皮肤已装配：${sk.name}`, '#c9a0ff');
    this.sfx('reload');
  },

  /* ===================================================================
     夜视仪
     =================================================================== */
  nvgOn: false,

  toggleNvg() {
    if (!this.running || this.paused) return;
    const owned = (SAVE.loadout && SAVE.loadout.nvg) || 'nvg_none';
    const nvg = resolveNvg(owned);
    if (nvg.gen === 0) {
      this.addPopup('未装备夜视仪 · 前往装备栏购买', '#ff4d4d');
      return;
    }
    this.nvgOn = !this.nvgOn;
    const ov = document.getElementById('nvgOverlay');
    if (ov) {
      ov.classList.toggle('hidden', !this.nvgOn);
      ov.classList.toggle('gen2', nvg.gen === 2);
      ov.classList.toggle('gen3', nvg.gen === 3);
      ov.classList.toggle('thermal', nvg.gen === 4);
    }
    const genEl = document.getElementById('nvgGen');
    if (genEl) genEl.textContent = 'GEN ' + nvg.gen;
    const gainEl = document.getElementById('nvgGain');
    if (gainEl) gainEl.textContent = 'GAIN ' + nvg.gain.toFixed(2);

    // 第三人称时玩家头盔上的夜视仪也一起亮
    if (this.playerBody) {
      const nvgModel = this.playerBody.userData.nvg;
      if (nvgModel) nvgModel.visible = this.nvgOn;
    }
    this.addPopup(this.nvgOn ? `夜视仪开启 · ${nvg.name}` : '夜视仪关闭', this.nvgOn ? '#7bff9a' : '#9aa3ab');
    this.sfx('reload');
  },
});
