/* ===================================================================
   GUNFORCE — 引擎第二部分：更新循环 / 移动 / 射击 / AI / 波次
   通过 GAME_UPDATE 混入主对象
   =================================================================== */

Object.assign(GAME, {

  /* ===================================================================
     每帧更新
     =================================================================== */
  update(dt) {
    if (this.player.dead) {
      this.updateDeathCamera(dt);
      this.updateParticles(dt);
      this.updateBullets(dt);
      return;
    }

    // 载具：无论是否驾驶都要更新（旋翼动画 / 靠近检测）
    if (this.updateVehicles) this.updateVehicles(dt);

    // 驾驶中不跑步行移动逻辑，但仍需更新后坐力衰减等视觉状态
    if (!this.riding) this.updatePlayer(dt);
    else this.updatePlayerInVehicle(dt);
    this.updateWeapon(dt);
    this.updateBots(dt);
    if (this.isRange) this.updateTargets(dt);
    this.updateInteractHint();
    this.updateBullets(dt);
    this.updateParticles(dt);
    this.updatePickups(dt);
    this.updateEffects(dt);
    this.updateWaves(dt);
    this.updateWeather(dt);
    this.updateSkills(dt);
    this.updateViewModel(dt);
    this.updateHUD();
  },

  /* 驾驶时只处理非移动类状态（后坐力衰减、饱食度、护盾） */
  updatePlayerInVehicle(dt) {
    const p = this.player;
    this.recoilPitch *= Math.pow(0.0009, dt);
    this.recoilYaw *= Math.pow(0.0025, dt);
    this.recoilRoll = (this.recoilRoll || 0) * Math.pow(0.0004, dt);
    this.shake = (this.shake || 0) * Math.pow(0.06, dt);
    this.bloom = Math.max(0, this.bloom - dt * 3.2);
    this.bobT = (this.bobT || 0) + dt * 2;
    if (p.shieldTimer > 0) p.shieldTimer -= dt;
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
  },
  /* ===================================================================
     玩家移动
     =================================================================== */
  updatePlayer(dt) {
    const p = this.player;
    const w = this.weapons[this.curSlot];

    // 太阳跟随玩家，保持阴影精度与覆盖
    if (this.map) {
      let sun = null;
      this.map.children.forEach(c => { if (c.isDirectionalLight && c.castShadow) sun = c; });
      if (sun && sun.userData.offset) {
        sun.position.set(p.pos.x + sun.userData.offset.x, sun.userData.offset.y, p.pos.z + sun.userData.offset.z);
        sun.target.position.set(p.pos.x, 0, p.pos.z);
        sun.target.updateMatrixWorld();
      }
    }

    // 基础速度
    let baseSpeed = 5.6;
    baseSpeed *= (1 + p.speedMul);
    baseSpeed *= w.finalSpeed;

    // 瞄准时减速
    if (p.ads) baseSpeed *= 0.48;
    // 饱食度影响
    if (p.food < 20) baseSpeed *= 0.78;
    if (p.food < 5) baseSpeed *= 0.6;

    // 冲刺技能
    let dashBoost = 1;
    if (p.dashTimer > 0) { dashBoost = 2.55; p.dashTimer -= dt; }

    const fwd = new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    const right = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));

    let moveX = 0, moveZ = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) { moveX += fwd.x; moveZ += fwd.z; }
    if (this.keys['KeyS'] || this.keys['ArrowDown']) { moveX -= fwd.x; moveZ -= fwd.z; }
    if (this.keys['KeyD'] || this.keys['ArrowRight']) { moveX += right.x; moveZ += right.z; }
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) { moveX -= right.x; moveZ -= right.z; }

    const len = Math.hypot(moveX, moveZ);
    if (len > 0) { moveX /= len; moveZ /= len; }

    // 转向时轻微侧倾
    const targetSpeed = baseSpeed * dashBoost;
    const accel = p.onGround ? 13 : 4.5;
    p.vel.x += (moveX * targetSpeed - p.vel.x) * Math.min(1, accel * dt);
    p.vel.z += (moveZ * targetSpeed - p.vel.z) * Math.min(1, accel * dt);

    // 跳跃
    if (this.keys['Space'] && p.onGround) {
      p.vel.y = 5.6;
      p.onGround = false;
    }
    if (this.keys['ShiftLeft'] && !p.dashUsed) {
      this.useSkill('dash');
    }

    // 重力
    p.vel.y -= 17 * dt;

    // 位移 + 碰撞
    const step = new THREE.Vector3(p.vel.x * dt, 0, p.vel.z * dt);
    this.moveWithCollision(p.pos, step, p.radius);

    p.pos.y += p.vel.y * dt;
    // 地面
    const groundY = this.groundHeightAt(p.pos.x, p.pos.z);
    if (p.pos.y <= groundY) {
      p.pos.y = groundY;
      p.vel.y = 0;
      p.onGround = true;
    } else {
      p.onGround = false;
    }

    // 平台碰撞（站在方块顶部）
    this.resolveVertical(this);

    // 世界边界
    const half = this.mapData.size / 2 - 1.5;
    p.pos.x = Math.max(-half, Math.min(half, p.pos.x));
    p.pos.z = Math.max(-half, Math.min(half, p.pos.z));

    // 相机
    this.camera.position.copy(p.pos);
    this.camera.position.y += p.height;

    // 移动晃动
    const speed = Math.hypot(p.vel.x, p.vel.z);
    this.bobT = (this.bobT || 0) + dt * speed * 1.9;
    const bobAmt = Math.min(1, speed / 6) * (p.onGround ? 1 : 0.3);
    const bobY = Math.sin(this.bobT * 2) * 0.022 * bobAmt;
    const bobX = Math.cos(this.bobT) * 0.017 * bobAmt;
    this.camera.position.x += bobX * 0.4;
    this.camera.position.y += bobY;
    // 开火震动：轻微随机抖动，重武器更明显
    const shake = this.shake || 0;
    if (shake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * shake * 0.022;
      this.camera.position.y += (Math.random() - 0.5) * shake * 0.022;
    }

    // 目标视角 = 输入 + 后坐力
    const totalPitch = p.pitch + this.recoilPitch;
    const totalYaw = p.yaw + this.recoilYaw;

    if (this.cameraMode && this.cameraMode > 0 && this.updateThirdPersonCamera) {
      // 第二 / 第三人称：相机由越肩/追尾逻辑接管
      this.updateThirdPersonCamera(dt);
    } else {
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = totalYaw;
      this.camera.rotation.x = totalPitch;
      this.camera.rotation.z = -bobX * 0.25 + (this.leanZ || 0) + (this.recoilRoll || 0);

      // 瞄准时 FOV 变化
      const targetFov = p.ads ? 76 / w.finalZoom : 76;
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 11);
      this.camera.updateProjectionMatrix();
    }

    // 后坐力回弹
    // 后坐力回弹：约 0.25 秒回到 80%，同时保留可控的"上跳"
    this.recoilPitch *= Math.pow(0.0009, dt);
    this.recoilYaw *= Math.pow(0.0025, dt);
    this.recoilRoll = (this.recoilRoll || 0) * Math.pow(0.0004, dt);
    this.shake = (this.shake || 0) * Math.pow(0.06, dt);
    this.bloom = Math.max(0, this.bloom - dt * 3.2);
    p.dashUsed = this.keys['ShiftLeft'];

    // 饱食度消耗
    const moving = speed > 0.6;
    p.food -= dt * (moving ? 0.72 : 0.3) * (this.keys['ShiftLeft'] && p.onGround ? 1.5 : 1);
    p.food = Math.max(0, p.food);

    // 饱食度机制
    if (p.food >= 30) {
      // 缓慢回血
      if (p.hp < p.maxHp && !p.healing) {
        p.hp = Math.min(p.maxHp, p.hp + dt * 2.2);
      }
    } else if (p.food <= 0) {
      p.hp -= dt * 2.4;
      if (p.hp <= 0) this.killPlayer('饥饿');
    }

    // 护盾计时
    if (p.shieldTimer > 0) p.shieldTimer -= dt;
    // 受击无敌帧必须递减，否则挨第一枪后所有后续攻击都被吞掉
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
  },

  groundHeightAt(x, z) { return 0; },

  /* 水平移动 + AABB 碰撞（圆柱简化为 AABB） */
  moveWithCollision(pos, delta, radius) {
    const tryAxis = (axis) => {
      const before = pos[axis];
      pos[axis] += delta[axis];
      for (const o of this.obstacles) {
        // 玩家竖直范围
        const py0 = pos.y + 0.1, py1 = pos.y + this.player.height;
        if (py1 <= o.minY + 0.02 || py0 >= o.maxY - 0.02) continue;
        if (pos.x + radius > o.minX && pos.x - radius < o.maxX &&
          pos.z + radius > o.minZ && pos.z - radius < o.maxZ) {
          // 判定是"可踩上"的低矮物（台阶 < 0.75m）
          if (o.maxY - pos.y <= 0.78 && o.maxY - pos.y > 0.1 && this.player.onGround) {
            pos.y = o.maxY;
            return;
          }
          // 推回
          if (axis === 'x') pos.x = before;
          else pos.z = before;
        }
      }
    };
    tryAxis('x');
    tryAxis('z');
  },

  /* 站立在方块顶部 */
  resolveVertical(game) {
    const p = game.player;
    let highest = 0;
    for (const o of this.obstacles) {
      if (p.pos.x + p.radius > o.minX && p.pos.x - p.radius < o.maxX &&
        p.pos.z + p.radius > o.minZ && p.pos.z - p.radius < o.maxZ) {
        if (o.maxY <= p.pos.y + 0.55 && o.maxY > highest && p.vel.y <= 0.1) {
          highest = o.maxY;
        }
      }
    }
    if (highest > p.pos.y) {
      p.pos.y = highest;
      p.vel.y = 0;
      p.onGround = true;
    }
  },

  /* ===================================================================
     技能
     =================================================================== */
  useSkill(id) {
    const s = this.skills[id];
    if (!s || s.cd > 0) return;
    const p = this.player;

    if (id === 'dash') {
      p.dashTimer = 0.22;
      s.cd = SKILLS.find(x => x.id === 'dash').cd;
      this.addPopup('战术冲刺', '#4a9eff');
      this.sfx('reload');
    }
    if (id === 'heal') {
      if (p.hp >= p.maxHp) return;
      p.hp = Math.min(p.maxHp, p.hp + 45);
      s.cd = SKILLS.find(x => x.id === 'heal').cd;
      this.addPopup('+45 HP', '#4ade80');
      this.spawnHealEffect();
      this.sfx('pickup');
    }
    if (id === 'scan') {
      s.cd = SKILLS.find(x => x.id === 'scan').cd;
      let found = 0;
      this.bots.forEach(b => {
        if (b.dead) return;
        const d = b.pos.distanceTo(p.pos);
        if (d < 45) { b.marked = 6; found++; }
      });
      this.addPopup(`扫描到 ${found} 名敌人`, '#ffb020');
      this.spawnScanRing();
      this.sfx('reload');
    }
    if (id === 'armor') {
      p.shieldTimer = 8;
      s.cd = SKILLS.find(x => x.id === 'armor').cd;
      this.addPopup('硬化外壳 · 减伤 50%', '#9b6bff');
      this.sfx('reload');
    }
    this.updateSkillPanel();
  },

  updateSkills(dt) {
    let changed = false;
    for (const k in this.skills) {
      const s = this.skills[k];
      if (s.cd > 0) {
        s.cd -= dt;
        if (s.cd <= 0) { s.cd = 0; s.ready = true; changed = true; }
      }
    }
    this.skillAcc = (this.skillAcc || 0) + dt;
    if (changed || this.skillAcc > 0.2) {
      this.skillAcc = 0;
      this.updateSkillPanel();
    }
  },

  updateSkillPanel() {
    const wrap = document.getElementById('skillPanel');
    if (!wrap.children.length) {
      wrap.innerHTML = SKILLS.map(s => `
        <div class="skill-slot" data-sk="${s.id}">
          <div class="sk-name">${s.name}</div>
          <div class="sk-key">${s.key}</div>
          <div class="sk-cd" style="display:none"></div>
        </div>`).join('');
    }
    SKILLS.forEach(s => {
      const el = wrap.querySelector(`[data-sk="${s.id}"]`);
      if (!el) return;
      const st = this.skills[s.id];
      const cdEl = el.querySelector('.sk-cd');
      if (st && st.cd > 0) {
        el.classList.remove('ready');
        cdEl.style.display = 'grid';
        cdEl.textContent = Math.ceil(st.cd);
      } else {
        el.classList.add('ready');
        cdEl.style.display = 'none';
      }
    });
  },

  /* ===================================================================
     武器 / 射击
     =================================================================== */
  updateWeapon(dt) {
    const w = this.weapons[this.curSlot];
    this.fireCooldown -= dt;

    // 换弹进度
    if (this.reloading) {
      this.reloadT += dt;
      const bar = document.getElementById('reloadBar');
      const barWrap = document.getElementById('reloadBarWrap');
      barWrap.classList.remove('hidden');
      bar.style.width = Math.min(100, this.reloadT / this.reloadTotal * 100) + '%';
      if (this.reloadT >= this.reloadTotal) {
        this.finishReload();
      }
      return;
    } else {
      document.getElementById('reloadBarWrap').classList.add('hidden');
    }

    // 开镜
    this.player.ads = this.rmb && !this.reloading;

    // 自动换弹
    if (this.ammo[this.curSlot] <= 0 && !this.reloading && this.mouseDown) {
      this.startReload();
      return;
    }

    // 加特林：按住左键预热枪管（2.5 秒），转速从 5000 逐步提升到 6000 RPM
    const wantSpin = !!w.spinup && this.mouseDown && this.ammo[this.curSlot] > 0;
    if (w.spinup) {
      this.spinT = Math.max(0, Math.min(w.spinup, (this.spinT || 0) + dt * (wantSpin ? 1 : -1.8)));
      const ratio = this.spinT / w.spinup;
      const sw = document.getElementById('spinWrap');
      if (sw) {
        sw.classList.toggle('hidden', ratio < 0.01 && !wantSpin);
        document.getElementById('spinBar').style.width = (ratio * 100).toFixed(0) + '%';
        const lo = w.minRpm || 5000, hi = w.finalRpm || w.rpm;
        document.getElementById('spinText').textContent = ratio >= 1
          ? `已预热 · ${Math.round(hi)} RPM`
          : `预热 ${this.spinT.toFixed(1)}s · ${Math.round(lo + (hi - lo) * ratio)} RPM`;
      }
    } else {
      this.spinT = 0;
      const sw = document.getElementById('spinWrap');
      if (sw) sw.classList.add('hidden');
    }
    // 前 35% 预热时间只转枪管不出弹，之后边转边打，转速持续上升
    const spinReady = !w.spinup || this.spinT >= w.spinup * 0.35;

    if (this.mouseDown && spinReady && this.fireCooldown <= 0) {
      // 高射速武器一帧内可能要打出多发（6000 RPM ≈ 每帧 1~2 发），最多补 3 发防止卡顿
      let burst = 0;
      while (this.fireCooldown <= 0 && burst < 3 && (w.auto || !this.semiLatch)) {
        this.fire();
        this.semiLatch = true;
        burst++;
      }
    }
    if (!this.mouseDown) this.semiLatch = false;

    this.updateCrosshair();
  },

  fire() {
    const w = this.weapons[this.curSlot];
    const idx = this.curSlot;

    if (this.isRange) {
      // 靶场：无限弹药，弹匣永远保持满值
      this.ammo[idx] = w.finalMag;
    } else {
      if (this.ammo[idx] <= 0) { this.sfx('empty'); this.startReload(); return; }
      this.ammo[idx]--;
    }
    // 加特林的射速随预热进度在 5000–6000 RPM 之间上升
    const rpm = w.spinup
      ? Math.round((w.minRpm || 5000) + (w.finalRpm - (w.minRpm || 5000)) * (this.spinT / w.spinup))
      : w.finalRpm;
    this.fireCooldown = 60 / Math.max(1, rpm);
    this.player.shots++;

    // 后坐力：准星上跳 + 横向摆动 + 枪身翻转 + 屏幕震动，开镜时明显收敛
    const rec = w.recoil * w.recoilMul * (this.player.ads ? 0.22 : 1) * (w.spinup ? 0.55 : 1);
    this.recoilPitch += rec * 0.011;
    this.recoilYaw += (Math.random() - 0.5) * rec * 0.009;
    this.recoilRoll = Math.max(-0.06, Math.min(0.06,
      (this.recoilRoll || 0) + (Math.random() - 0.5) * rec * 0.016));
    this.shake = Math.min(1.4, (this.shake || 0) + rec * 0.16);
    this.bloom = Math.min(3.2, this.bloom + 0.6);
    // 真实抬枪，需要玩家手动压枪
    this.player.pitch = Math.max(-1.45, Math.min(1.45, this.player.pitch + rec * 0.0014));

    // 皮肤武器：按各自色板渲染枪口火焰（M134 紫 / M7 棱镜极光）
    const fx = typeof skinFxFor === 'function' ? skinFxFor(w.id) : null;
    const skinned = !!fx;

    // 枪口闪光（第一人称）+ 枪口照明
    if (this.muzzleFlash) {
      this.muzzleFlash.material.opacity = 1;
      this.muzzleFlash.material.color.setHex(fx ? fx.flash : 0xffddaa);
      this.muzzleFlash.scale.setScalar((skinned ? (this.player.ads ? 0.26 : 0.44) : (this.player.ads ? 0.18 : 0.3)) * (0.85 + Math.random() * 0.4));
      this.muzzleFlash.material.rotation = Math.random() * Math.PI;
    }
    if (this.muzzleLight) {
      this.muzzleLight.color.setHex(fx ? fx.light : 0xffb861);
      this.muzzleLight.intensity = skinned ? 3.6 : ((w.cat === 'HEAVY' || w.cat === 'SNIPER') ? 3.2 : 1.8);
    }
    this.viewKick = 1;
    this.viewKickRot = (Math.random() - 0.5) * 0.045;

    this.sfx('shot', {
      cat: w.cat,
      suppressed: w.suppressed,
      heavy: w.cat === 'SNIPER' || w.cat === 'SHOTGUN' || w.cat === 'LMG' || w.cat === 'HEAVY',
      vol: w.cat === 'SNIPER' ? 0.28 : (w.cat === 'HEAVY' ? 0.26 : 0.2)
    });

    // 弹道计算
    const camPos = this.camera.position.clone();
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);

    // 世界空间枪口特效：火花、烟、抛壳、火光照亮
    this.spawnMuzzleFX(camPos, camDir, w);

    // 腰射时应用握把 / 激光 / 手电等配件的 hipFire 修正，开镜则固定收紧
    const spreadBase = w.finalSpread * (this.player.ads ? 0.3 : (w.hipFireMul || 1)) * (1 + this.bloom * 0.45);
    const pelletCount = w.pellets || 1;

    if (w.volley) {
      // 四联火箭筒：一次点击齐射 4 枚，轻微散布形成覆盖
      for (let i = 0; i < w.volley; i++) {
        const d = camDir.clone();
        const j = w.finalSpread * 2.6;
        d.x += (Math.random() - 0.5) * j;
        d.y += (Math.random() - 0.5) * j * 0.7;
        d.z += (Math.random() - 0.5) * j;
        d.normalize();
        this.fireProjectile(camPos, d, w);
      }
      this.addPopup('四联齐射', '#ffb020');
    } else {
      for (let i = 0; i < pelletCount; i++) {
        const dir = camDir.clone();
        const sp = spreadBase * (i === 0 ? 0.35 : 1);
        dir.x += (Math.random() - 0.5) * sp * 2;
        dir.y += (Math.random() - 0.5) * sp * 2;
        dir.z += (Math.random() - 0.5) * sp * 2;
        dir.normalize();

        if (w.beam) {
          this.fireBeam(camPos, dir, w);
        } else if (w.explode) {
          this.fireProjectile(camPos, dir, w);
        } else {
          this.hitscan(camPos, dir, w, i === 0);
        }
      }
    }

    // 曳光
    if (!w.beam && !w.explode && (!w.spinup || Math.random() < 0.45)) this.spawnTracer(camPos, camDir, w);

    this.updateAmmoUI();

    // 弹药耗尽自动换弹
    if (!this.testMap && this.ammo[idx] === 0) setTimeout(() => { if (this.running) this.startReload(); }, 180);
  },

  /* 命中扫描 */
  hitscan(origin, dir, w, isPrimary) {
    const maxD = w.finalRange;

    // 1) 找最近的敌人（用竖直圆柱匹配方块人模型，支持穿透）
    const botHits = [];
    this.bots.forEach(b => {
      if (b.dead) return;
      const bodyH = b.hitHeight || (b.scale || 1) * 1.95;
      const bodyR = b.hitRadius || 0.42 * (b.scale || 1);
      const hit = this.rayCylinder(origin, dir, b.pos.x, b.pos.z, bodyR, b.pos.y, b.pos.y + bodyH, maxD);
      if (hit !== null) {
        // 头部判定：靶子没有头部，跳过
        const headY = b.pos.y + bodyH - 0.2;
        const headHit = b.noHead ? null : this.raySphere(origin, dir, new THREE.Vector3(b.pos.x, headY, b.pos.z), 0.26 * (b.scale || 1), maxD);
        // 只有当射线在头部高度相交时才算爆头
        const yAtHit = origin.y + dir.y * hit;
        const isHead = !!headHit && Math.abs(yAtHit - headY) < 0.42 * (b.scale || 1);
        botHits.push({ bot: b, t: hit, head: isHead });
      }
    });
    botHits.sort((a, b) => a.t - b.t);

    // 2) 找最近的墙壁
    const wallT = this.rayObstacles(origin, dir, maxD);

    // 3) 造成伤害
    let pierceLeft = w.finalPierce || 0;
    for (const h of botHits) {
      if (h.t > wallT) break;          // 被墙挡住
      const dmgMul = h.head ? 2.4 : 1.0;
      this.damageBot(h.bot, w.finalDmg * dmgMul, dir, h.head, w);
      this.player.hits++;
      if (h.head) this.player.headshots++;
      this.showHitMarker(h.head);
      if (pierceLeft <= 0) break;
      pierceLeft--;
    }

    // 4) 打墙火花
    const firstBotT = botHits.length ? botHits[0].t : Infinity;
    if (wallT < firstBotT && wallT < maxD) {
      const hp = origin.clone().add(dir.clone().multiplyScalar(wallT));
      this.spawnImpact(hp, dir, w);
    }
  },

  /* 射线与障碍物求交，返回距离 */
  rayObstacles(o, d, maxD) {
    let best = maxD;
    for (const b of this.obstacles) {
      const t = this.rayBox(o, d, b);
      if (t !== null && t < best) best = t;
    }
    return best;
  },

  rayBox(o, d, b) {
    let tmin = 0, tmax = 1e9;
    for (const ax of ['x', 'y', 'z']) {
      const min = b['min' + ax.toUpperCase()], max = b['max' + ax.toUpperCase()];
      if (Math.abs(d[ax]) < 1e-8) {
        if (o[ax] < min || o[ax] > max) return null;
      } else {
        let t1 = (min - o[ax]) / d[ax];
        let t2 = (max - o[ax]) / d[ax];
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return null;
      }
    }
    return tmin > 0.01 ? tmin : null;
  },

  /* 射线与竖直圆柱求交（敌人模型是直立方块人，用圆柱更贴合）
   返回沿射线到圆柱表面的距离，未命中返回 null */
  rayCylinder(o, d, cx, cz, radius, yBottom, yTop, maxD) {
    const ox = o.x - cx, oz = o.z - cz;
    const a = d.x * d.x + d.z * d.z;
    if (a < 1e-9) {
      // 射线几乎垂直向下，单独处理
      const r = Math.hypot(ox, oz);
      if (r > radius) return null;
      if (Math.abs(d.y) < 1e-9) return null;
      const t = (yBottom - o.y) / d.y;
      const t2 = (yTop - o.y) / d.y;
      const tt = Math.min(t, t2);
      return tt >= 0 && tt <= maxD ? tt : null;
    }
    const b = 2 * (ox * d.x + oz * d.z);
    const c = ox * ox + oz * oz - radius * radius;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    const sq = Math.sqrt(disc);
    let t = (-b - sq) / (2 * a);
    if (t < 0) t = (-b + sq) / (2 * a);
    if (t < 0 || t > maxD) return null;

    // 检查交点处的 y 是否落在圆柱高度范围内
    const y = o.y + d.y * t;
    if (y < yBottom || y > yTop) {
      // 尝试另一个交点（进出两个面）
      const t2 = (-b + sq) / (2 * a);
      if (t2 < 0 || t2 > maxD) return null;
      const y2 = o.y + d.y * t2;
      if (y2 < yBottom || y2 > yTop) return null;
      return t2;
    }
    return t;
  },

  /* 射线与球求交（头部爆头判定用） */
  raySphere(o, d, center, r, maxD) {
    const oc = new THREE.Vector3().subVectors(o, center);
    const b = oc.dot(d);
    const c = oc.dot(oc) - r * r;
    const disc = b * b - c;
    if (disc < 0) return null;
    const sq = Math.sqrt(disc);
    let t = -b - sq;
    if (t < 0) t = -b + sq;
    if (t < 0 || t > maxD) return null;
    return t;
  },

  /* 穿透光束（磁轨炮） */
  fireBeam(origin, dir, w) {
    const maxD = w.finalRange;
    const wallT = this.rayObstacles(origin, dir, maxD);
    const hits = [];
    this.bots.forEach(b => {
      if (b.dead) return;
      const bodyH = b.hitHeight || (b.scale || 1) * 1.95;
      const bodyR = b.hitRadius || 0.42 * (b.scale || 1);
      const t = this.rayCylinder(origin, dir, b.pos.x, b.pos.z, bodyR, b.pos.y, b.pos.y + bodyH, maxD);
      if (t !== null && t < wallT) hits.push({ bot: b, t });
    });
    hits.sort((a, b) => a.t - b.t);
    hits.slice(0, 4).forEach((h, i) => {
      this.damageBot(h.bot, w.finalDmg * (1 - i * 0.15), dir, false, w);
      this.player.hits++;
    });

    // 光束特效
    const beamGeo = new THREE.CylinderGeometry(0.045, 0.045, Math.min(wallT, maxD), 5);
    const beamMat = new THREE.MeshBasicMaterial({
      color: w.beam, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    const end = origin.clone().add(dir.clone().multiplyScalar(Math.min(wallT, maxD)));
    beam.position.copy(origin.clone().lerp(end, 0.5));
    beam.lookAt(end);
    beam.rotateX(Math.PI / 2);
    this.scene.add(beam);
    this.effects.push({ mesh: beam, life: 0.16, maxLife: 0.16, type: 'beam' });

    const glowLight = new THREE.PointLight(w.beam, 3.5, 16, 2);
    glowLight.position.copy(end);
    this.scene.add(glowLight);
    this.effects.push({ mesh: glowLight, life: 0.2, maxLife: 0.2, type: 'light' });
  },

  /* 抛射物（榴弹） */
  fireProjectile(origin, dir, w) {
    let m;
    if (w.rocket) {
      // 火箭：圆柱弹体 + 尾翼 + 发光弹头
      m = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.42, 8),
        new THREE.MeshLambertMaterial({ color: 0x4b5136 }));
      body.rotation.x = Math.PI / 2;
      m.add(body);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.06, 0.14, 8),
        new THREE.MeshLambertMaterial({ color: 0xa5442c, emissive: 0x4a1208 }));
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.27;
      m.add(tip);
      for (let i = 0; i < 4; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.16),
          new THREE.MeshLambertMaterial({ color: 0x242a1e }));
        const a = i * Math.PI / 2;
        fin.position.set(Math.cos(a) * 0.1, Math.sin(a) * 0.1, -0.17);
        fin.rotation.z = a;
        m.add(fin);
      }
      m.position.copy(origin);
      m.lookAt(origin.clone().add(dir));
      this.scene.add(m);
      const glow = new THREE.PointLight(0xff7733, 2.2, 10, 2);
      m.add(glow);
    } else {
      m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6),
        new THREE.MeshBasicMaterial({ color: w.plasma || 0x9ccc65 }));
      m.position.copy(origin);
      this.scene.add(m);
      const light = new THREE.PointLight(w.plasma || 0x9ccc65, 1.4, 8, 2);
      m.add(light);
    }
    this.bullets.push({
      mesh: m, pos: m.position.clone(), dir: dir.clone(),
      speed: w.rocket ? 58 : (w.plasma ? 78 : 42), dmg: w.finalDmg, life: 5,
      explode: w.explode || 0, color: w.rocket ? 0xff7733 : (w.plasma || 0x9ccc65),
      owner: 'player', rocket: !!w.rocket
    });
  },

  /* 开火特效：枪口火花 / 烟雾 / 抛壳 / 火光 */
  spawnMuzzleFX(origin, dir, w) {
    // 6000 RPM 时每秒上百发，限制世界特效密度，保留视觉连续性
    const now = performance.now();
    if (this._lastMuzzleFX && now - this._lastMuzzleFX < 55) return;
    this._lastMuzzleFX = now;

    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    const heavy = w.cat === 'HEAVY' || w.cat === 'SNIPER' || w.cat === 'SHOTGUN';
    const fx = typeof skinFxFor === 'function' ? skinFxFor(w.id) : null;
    const skinned = !!fx;
    const muzzle = origin.clone().addScaledVector(dir, 0.72)
      .addScaledVector(right, 0.07).addScaledVector(up, -0.07);

    // 火花：向枪口前方随机飞散（皮肤武器用各自的霓虹色系）
    const sparks = skinned ? (w.spinup ? 4 : 9) : (w.spinup ? 2 : (heavy ? 8 : 5));
    const sparkColors = fx ? fx.sparks : [0xffffff, 0xffb24d];
    for (let i = 0; i < sparks; i++) {
      const s = 0.025 + Math.random() * (skinned ? 0.05 : 0.035);
      const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s),
        new THREE.MeshBasicMaterial({ color: sparkColors[Math.floor(Math.random() * sparkColors.length)], transparent: true }));
      m.position.copy(muzzle);
      this.scene.add(m);
      this.particles.push({
        mesh: m, life: 0.2 + Math.random() * 0.14, maxLife: 0.34,
        vel: dir.clone().multiplyScalar(2.5 + Math.random() * 3)
          .addScaledVector(right, (Math.random() - 0.5) * 3.2)
          .addScaledVector(up, (Math.random() - 0.2) * 2.6),
        gravity: 10, shrink: true
      });
    }

    // 皮肤武器额外特效：专属能量环 + 霓虹尾迹，营造"魔法枪焰"质感
    if (skinned) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.16, 0.022, 6, 16),
        new THREE.MeshBasicMaterial({ color: fx.ring, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      ring.position.copy(muzzle);
      ring.lookAt(muzzle.clone().add(dir));
      this.scene.add(ring);
      this.effects.push({ mesh: ring, life: 0.18, maxLife: 0.18, type: 'ring' });

      // 霓虹流光弹道（比普通曳光更亮更粗）
      if (Math.random() < 0.55) {
        const streak = new THREE.Mesh(
          new THREE.CylinderGeometry(0.012, 0.004, 1.6, 6),
          new THREE.MeshBasicMaterial({ color: fx.streak || fx.light, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        streak.position.copy(muzzle).addScaledVector(dir, 0.8);
        streak.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        this.scene.add(streak);
        this.effects.push({ mesh: streak, life: 0.14, maxLife: 0.14, type: 'sprite' });
      }
    }

    // 烟雾：缓存同一张软贴图，避免每发都重建 canvas
    if (!this._softTex) this._softTex = makeSoftTexture();
    const smoke = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this._softTex, color: fx ? fx.smoke : (w.suppressed ? 0x9aa3a8 : 0xbfc4c6),
      transparent: true, opacity: w.suppressed ? 0.14 : (skinned ? 0.38 : 0.3), depthWrite: false
    }));
    smoke.position.copy(muzzle);
    smoke.scale.setScalar(heavy ? 0.42 : 0.26);
    this.scene.add(smoke);
    this.effects.push({
      mesh: smoke, life: 0.5, maxLife: 0.5, type: 'smoke',
      baseOpacity: w.suppressed ? 0.14 : (skinned ? 0.38 : 0.3)
    });

    // 抛壳：向右后方弹出并旋转落地
    if (!w.spinup || Math.random() < 0.4) {
      const casing = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.075, 0.035),
        new THREE.MeshBasicMaterial({ color: 0xd6a441, transparent: true }));
      casing.position.copy(origin).addScaledVector(dir, 0.3)
        .addScaledVector(right, 0.17).addScaledVector(up, -0.12);
      casing.rotation.z = 0.5;
      this.scene.add(casing);
      this.particles.push({
        mesh: casing, life: 0.8, maxLife: 0.8,
        vel: right.clone().multiplyScalar(2.2 + Math.random())
          .addScaledVector(up, 1.4 + Math.random())
          .addScaledVector(dir, -0.5),
        gravity: 13, spin: true, shrink: false
      });
    }

    // 瞬间火光：照亮枪口附近的墙体和地面
    if (!w.suppressed) {
      const lightColor = fx ? fx.light : (w.plasma || w.beam ? 0x8fd8ff : 0xffb066);
      const lightPower = skinned ? (heavy ? 9 : 6) : (heavy ? 7 : 4.5);
      const light = new THREE.PointLight(lightColor, lightPower, heavy ? 9 : 6, 2);
      light.position.copy(muzzle);
      this.scene.add(light);
      this.effects.push({ mesh: light, life: 0.09, maxLife: 0.09, type: 'light', power: lightPower });
    }
  },

  /* 曳光弹 */
  spawnTracer(origin, dir, w) {
    const dist = Math.min(w.finalRange, 60);
    const geo = new THREE.BufferGeometry().setFromPoints([
      origin.clone().add(dir.clone().multiplyScalar(0.4)),
      origin.clone().add(dir.clone().multiplyScalar(dist))
    ]);
    const color = w.tracerColor || (w.plasma ? w.plasma : 0xffcc66);
    const mat = new THREE.LineBasicMaterial({
      color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ mesh: line, life: 0.075, maxLife: 0.075 });
  },

  startReload() {
    if (this.testMap) return;   // 试玩场无限弹药，无需换弹
    const idx = this.curSlot;
    const w = this.weapons[idx];
    if (this.reloading || this.ammo[idx] >= w.finalMag) return;
    if (this.reserve[idx] <= 0) { this.addPopup('没有备用弹药', '#ff4d4d'); return; }
    this.reloading = true;
    this.reloadT = 0;
    this.reloadTotal = w.finalReload;
    this.sfx('reload');
    document.getElementById('reloadHint').textContent = '换弹中…';
  },

  finishReload() {
    const idx = this.curSlot;
    const w = this.weapons[idx];
    const need = w.finalMag - this.ammo[idx];
    const avail = Math.min(need, this.reserve[idx]);
    this.ammo[idx] += avail;
    this.reserve[idx] -= avail;
    this.reloading = false;
    this.updateAmmoUI();
    document.getElementById('reloadHint').textContent = '按 R 换弹';
  },

  updateAmmoUI() {
    const idx = this.curSlot;
    const el = document.getElementById('ammoMag');
    el.textContent = this.testMap ? '∞' : this.ammo[idx];
    el.classList.toggle('empty', !this.testMap && this.ammo[idx] === 0);
    document.getElementById('ammoReserve').textContent = this.testMap ? ' · 无限弹药' : '/ ' + this.reserve[idx];
  },

  updateCrosshair() {
    const w = this.weapons[this.curSlot];
    const spread = w.finalSpread * (this.player.ads ? 0.3 : (w.hipFireMul || 1)) * (1 + this.bloom * 0.45);
    const gap = Math.min(22, 3 + spread * 620) + 'px';
    const ch = document.getElementById('crosshair');
    if (!ch) return;
    ch.style.opacity = this.player.ads ? 0.15 : 1;
    ch.querySelector('.ch-t').style.transform = `translateY(-${gap})`;
    ch.querySelector('.ch-b').style.transform = `translateY(${gap})`;
    ch.querySelector('.ch-l').style.transform = `translateX(-${gap})`;
    ch.querySelector('.ch-r').style.transform = `translateX(${gap})`;
  },

  showHitMarker(head) {
    const hm = document.getElementById('hitMarker');
    hm.classList.remove('show', 'head');
    void hm.offsetWidth;
    hm.classList.add('show');
    if (head) hm.classList.add('head');
    this.sfx('hit', { head });
  },

  /* ===================================================================
     视图模型动画
     =================================================================== */
  updateViewModel(dt) {
    if (!this.gunHolder) return;
    const h = this.gunHolder;
    const p = this.player;
    const t = performance.now() / 1000;
    const w = this.weapons[this.curSlot];

    // 驾驶中不显示第一人称枪模
    if (this.riding) {
      if (this.viewModel) this.viewModel.visible = false;
      if (this.gunHolder) this.gunHolder.visible = false;
      if (this.arms) this.arms.visible = false;
      const ov0 = document.getElementById('scopeOverlay');
      if (ov0) ov0.classList.add('hidden');
      return;
    }

    // 倍镜开镜：隐藏第一人称枪模，改用清晰的瞄具 overlay（原先枪模怼脸导致一片黑）
    const scopeZoom = w.scopeZoom || (w.finalZoom > 1.6 ? w.finalZoom : 0);
    const scoped = scopeZoom > 0 && p.ads && this.cameraMode === 0;
    // 非第一人称时不显示枪模
    if (this.viewModel) this.viewModel.visible = !scoped && this.cameraMode === 0;
    const ov = document.getElementById('scopeOverlay');
    if (ov) {
      ov.classList.toggle('hidden', !scoped);
      ov.classList.toggle('low', scoped && scopeZoom <= 1.6);
      ov.classList.toggle('thermal', scoped && !!w.thermal);
      const zl = document.getElementById('scopeZoom');
      if (zl) zl.textContent = (scopeZoom % 1 ? scopeZoom.toFixed(1) : scopeZoom) + '×';
    }
    // 加特林枪管旋转
    const sg = this.curGunModel && this.curGunModel.userData.spinGroup;
    if (sg && this.spinT > 0) sg.rotation.z -= dt * (6 + this.spinT * 26);
    // 皮肤发光部件脉冲（棱镜风暴的能量核心 + 光环 + 星尘）
    if (this.curGunModel && this.curGunModel.userData.skinAnimated) {
      this.skinPulseT = (this.skinPulseT || 0) + dt;
      const t = this.skinPulseT;
      const ud = this.curGunModel.userData;
      const pulse = 1 + Math.sin(t * 4.5) * 0.22;
      if (ud.skinCore) ud.skinCore.scale.setScalar(pulse);
      if (ud.skinCoreGlow) {
        ud.skinCoreGlow.scale.setScalar(1 + Math.sin(t * 3.2) * 0.28);
        ud.skinCoreGlow.material.opacity = 0.28 + Math.sin(t * 4.5) * 0.14;
      }
      if (ud.skinCoreRing) ud.skinCoreRing.rotation.z += dt * 1.8;
      if (ud.skinMuzzleRings) ud.skinMuzzleRings.rotation.z += dt * 1.15;
      if (ud.skinDust) {
        ud.skinDust.rotation.z += dt * 0.55;
        ud.skinDust.children.forEach((d, i) => {
          d.scale.setScalar(0.8 + Math.sin(t * 3 + i * 0.7) * 0.35);
        });
      }
    }

    const speed = Math.hypot(p.vel.x, p.vel.z);
    const bobAmt = Math.min(1, speed / 6) * (p.onGround ? 1 : 0.25);
    const bx = Math.cos(this.bobT) * 0.014 * bobAmt;
    const by = Math.abs(Math.sin(this.bobT)) * 0.014 * bobAmt;

    // 瞄准位置
    const adsX = 0.0, adsY = -0.125, adsZ = -0.34;
    const hipX = this.gunBasePos.x, hipY = this.gunBasePos.y, hipZ = this.gunBasePos.z;
    this.adsLerp = this.adsLerp || 0;
    const target = p.ads ? 1 : 0;
    this.adsLerp += (target - this.adsLerp) * Math.min(1, dt * 13);

    // 后坐力视图偏移
    this.viewKick = (this.viewKick || 0) * Math.pow(0.0008, dt);
    // 切换动画
    this.switchT = Math.max(0, (this.switchT || 0) - dt);
    const switchDrop = this.switchT > 0 ? this.switchT * 0.55 : 0;
    // 换弹下沉
    const reloadDrop = this.reloading ? Math.sin(Math.min(1, this.reloadT / this.reloadTotal) * Math.PI) * 0.11 : 0;

    h.position.x = hipX + (adsX - hipX) * this.adsLerp + bx;
    h.position.y = hipY + (adsY - hipY) * this.adsLerp + by - this.viewKick * 0.014 - reloadDrop - switchDrop * 0.3;
    h.position.z = hipZ + (adsZ - hipZ) * this.adsLerp + this.viewKick * 0.032;

    h.rotation.x = -this.viewKick * 0.055 + (this.viewKickRot || 0) + reloadDrop * 1.6 - switchDrop * 1.1;
    h.rotation.y = bx * 1.4 + (this.adsLerp * 0.01);
    h.rotation.z = Math.sin(t * 0.6) * 0.0035 + (this.adsLerp * 0.0);

    // 手臂跟随下沉（换弹时更明显）
    if (this.arms) {
      this.arms.visible = !p.ads;
    }
    if (this.muzzleFlash) {
      this.muzzleFlash.material.opacity *= Math.pow(0.0001, dt);
      if (this.muzzleFlash.material.opacity < 0.02) this.muzzleFlash.material.opacity = 0;
    }
    if (this.muzzleLight) this.muzzleLight.intensity *= Math.pow(0.00002, dt);
  },

  /* ===================================================================
     敌人 AI
     =================================================================== */
  /* 出生点/AI 避障：判断圆柱体是否与障碍物相交 */
  posBlocked(x, z, radius = 0.5, y = 0) {
    for (const o of this.obstacles) {
      if (o.maxY <= y + 0.1 || o.minY >= y + 1.7) continue;
      if (x + radius > o.minX && x - radius < o.maxX && z + radius > o.minZ && z - radius < o.maxZ) return true;
    }
    return false;
  },

  spawnBot() {
    // 防御：难度必须是有限数字，否则所有派生数值都会变成 NaN
    let diff = Number(this.difficulty);
    if (!Number.isFinite(diff)) diff = 1;
    diff = Math.max(0, Math.min(3, diff));
    const types = [
      { name: '突击兵', pal: 0, hp: 100, speed: 3.4, dmg: 9, rpm: 340, spread: 0.05, range: 55, burst: 5, color: '#ff6b3d' },
      { name: '装甲兵', pal: 1, hp: 175, speed: 2.5, dmg: 14, rpm: 240, spread: 0.045, range: 50, burst: 4, color: '#4fc3f7' },
      { name: '侦察兵', pal: 2, hp: 75, speed: 4.7, dmg: 7, rpm: 480, spread: 0.075, range: 40, burst: 7, color: '#9ccc65' },
      { name: '精英', pal: 3, hp: 240, speed: 3.0, dmg: 19, rpm: 300, spread: 0.032, range: 70, burst: 6, color: '#ba68c8', scale: 1.12 },
    ];
    // 波次影响类型概率
    let pool = [0, 0, 0, 1];
    if (this.wave >= 2) pool.push(2, 1);
    if (this.wave >= 4) pool.push(3, 2);
    if (this.wave >= 6) pool.push(3, 3);
    const tIdx = pool[Math.floor(Math.random() * pool.length)];
    const type = types[tIdx];

    const hpScale = 1 + (this.wave - 1) * 0.19 + diff * 0.22;
    const dmgScale = 1 + (this.wave - 1) * 0.11 + diff * 0.18;

    // 选出生点（远离玩家，且必须不在墙/箱子里）
    const sorted = this.botSpawns.slice().sort((a, b) =>
      b.distanceTo(this.player.pos) - a.distanceTo(this.player.pos));
    let pos = null;
    for (const sp of sorted) {
      if (sp.distanceTo(this.player.pos) < 18) continue;
      for (let k = 0; k < 16; k++) {
        const c = sp.clone();
        c.x += (Math.random() - 0.5) * 6;
        c.z += (Math.random() - 0.5) * 6;
        if (!this.posBlocked(c.x, c.z, 0.62, 0)) { pos = c; break; }
      }
      if (pos) break;
    }
    if (!pos) pos = (sorted[0] || new THREE.Vector3(0, 0, 0)).clone();

    const mesh = buildBot(BOT_PALETTES[type.pal], type.scale || 1);
    mesh.position.copy(pos);
    this.scene.add(mesh);

    const bot = {
      mesh, pos: pos.clone(),
      hp: type.hp * hpScale, maxHp: type.hp * hpScale,
      speed: type.speed * (1 + diff * 0.06),
      dmg: type.dmg * dmgScale,
      rpm: type.rpm, spread: type.spread * (1 - diff * 0.06), range: type.range,
      burst: type.burst, typeName: type.name, color: type.color,
      state: 'patrol',
      target: new THREE.Vector3(pos.x, 0, pos.z),
      fireCd: 1 + Math.random(),
      burstLeft: 0,
      marked: 0,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      strafeTimer: 1 + Math.random() * 1.5,
      dead: false,
      yaw: 0,
      walkT: Math.random() * 10,
      revealTimer: 0,
      stuckT: 0,
      detourT: 0,
      detour: new THREE.Vector3(),
      lastPos: pos.clone(),
      hitFlash: 0,
    };
    this.bots.push(bot);
    // 出场烟雾
    this.spawnSpawnBurst(pos);
    return bot;
  },

  updateBots(dt) {
    const p = this.player;
    for (const b of this.bots) {
      if (b.isTarget) continue;  // 靶子由 updateTargets 单独管理
      if (b.dead) continue;
      // 每帧兜底：即使本帧完全没有移动意图，也要把陷进墙里的敌人推出来
      this.unstickBot(b);
      const toPlayer = new THREE.Vector3().subVectors(p.pos, b.pos);
      const dist = toPlayer.length();
      toPlayer.y = 0;
      toPlayer.normalize();

      if (b.marked > 0) b.marked -= dt;

      // 视线判定
      const eye = b.pos.clone().setY(b.pos.y + 1.6);
      const targetHead = p.pos.clone().setY(p.pos.y + 1.4);
      const dir = new THREE.Vector3().subVectors(targetHead, eye).normalize();
      const wallT = this.rayObstacles(eye, dir, dist);
      const canSee = wallT >= dist - 0.6 && dist < b.range * 1.6;

      let moveDir = new THREE.Vector3();
      const idealRange = b.range * 0.62;

      if (canSee) {
        b.state = 'engage';
        b.lastSeen = p.pos.clone();
        // 侧移 + 保持距离
        const side = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).multiplyScalar(b.strafeDir);
        b.strafeTimer -= dt;
        if (b.strafeTimer <= 0) {
          b.strafeDir *= -1;
          b.strafeTimer = 0.8 + Math.random() * 1.6;
        }
        if (dist > idealRange + 4) moveDir.add(toPlayer);
        else if (dist < idealRange - 6) moveDir.sub(toPlayer);
        moveDir.add(side.multiplyScalar(0.85));

        // 射击
        b.fireCd -= dt;
        if (b.fireCd <= 0 && dist < b.range) {
          this.botShoot(b, dist);
          b.burstLeft--;
          if (b.burstLeft <= 0) {
            b.burstLeft = b.burst;
            b.fireCd = 0.55 + Math.random() * 0.9;
          } else {
            b.fireCd = 60 / b.rpm;
          }
        }
      } else {
        // 追击 -> 最后已知位置
        if (b.state !== 'chase') { b.state = 'chase'; b.target.copy(b.lastSeen || p.pos); }
        const toTarget = new THREE.Vector3().subVectors(b.lastSeen || p.pos, b.pos);
        toTarget.y = 0;
        if (toTarget.length() > 2) moveDir.copy(toTarget.normalize());
        else if (dist > 8) moveDir.copy(toPlayer);
        b.fireCd = Math.max(b.fireCd, 0.4);
      }

      // 保持距离，避免全部堆在玩家身上
      const separation = new THREE.Vector3();
      for (const o of this.bots) {
        if (o === b || o.dead) continue;
        const d = b.pos.distanceTo(o.pos);
        if (d < 2.2 && d > 0.001) {
          separation.add(new THREE.Vector3().subVectors(b.pos, o.pos).setY(0).normalize().multiplyScalar((2.2 - d) * 1.6));
        }
      }
      moveDir.add(separation);
      // 卡墙时沿切线绕行，而不是一直顶着墙推
      if (b.detourT > 0 && b.detour) {
        moveDir.copy(b.detour);
        b.detourT -= dt;
      }

      if (moveDir.lengthSq() > 0.0001) {
        moveDir.normalize();
        const spd = b.speed * (canSee ? 0.72 : 1) * dt;
        const step = new THREE.Vector3(moveDir.x * spd, 0, moveDir.z * spd);
        this.botMove(b, step);
      }

      // 卡住检测
      b.stuckT += dt;
      if (b.stuckT > 0.9) {
        if (b.pos.distanceTo(b.lastPos) < 0.32) {
          const towards = new THREE.Vector3().subVectors(p.pos, b.pos).setY(0);
          if (towards.lengthSq() < 0.001) towards.set(1, 0, 0);
          towards.normalize();
          b.detour.set(-towards.z, 0, towards.x).multiplyScalar(b.strafeDir);
          b.detourT = 1.2;
          b.strafeDir *= -1;
          this.unstickBot(b);
        }
        b.lastPos.copy(b.pos);
        b.stuckT = 0;
      }

      // 朝向玩家
      const lookYaw = Math.atan2(-toPlayer.x, -toPlayer.z);
      let dy = lookYaw - b.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      b.yaw += dy * Math.min(1, dt * 7);

      // 应用到 mesh
      b.mesh.position.copy(b.pos);
      b.mesh.rotation.y = b.yaw;

      // 行走动画
      const moving = moveDir.lengthSq() > 0.01;
      b.walkT += dt * (moving ? b.speed * 1.5 : 2);
      const swing = moving ? Math.sin(b.walkT * 2.2) * 0.55 : Math.sin(b.walkT * 0.6) * 0.05;
      b.mesh.userData.legL.rotation.x = swing;
      b.mesh.userData.legR.rotation.x = -swing;
      b.mesh.userData.armL.rotation.x = -swing * 0.4;
      b.mesh.userData.head.position.y = 0.94 * (b.scale || 1) + (moving ? Math.abs(Math.sin(b.walkT * 2.2)) * 0.02 : 0);

      // 受击闪白
      if (b.hitFlash > 0) {
        b.hitFlash -= dt;
        const f = Math.max(0, b.hitFlash / 0.12);
        b.mesh.userData.torso.material.emissive = new THREE.Color(0xffffff).multiplyScalar(f * 0.85);
        b.mesh.userData.head.material.emissive = new THREE.Color(0xffffff).multiplyScalar(f * 0.85);
      } else {
        b.mesh.userData.torso.material.emissive = new THREE.Color(0x000000);
        b.mesh.userData.head.material.emissive = new THREE.Color(0x000000);
      }

      // 扫描标记视觉
      b.mesh.userData.eyeMat.color.set(b.marked > 0 ? 0xffffff : new THREE.Color(b.color));
      if (b.marked > 0) b.mesh.userData.eyeMat.color.set(0xffffff);

      b.revealTimer = Math.max(0, b.revealTimer - dt);
    }
  },

  /* 把已经陷进障碍物的敌人沿最短轴推出来 */
  unstickBot(b, radius = 0.46) {
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (const o of this.obstacles) {
        if (o.maxY - b.pos.y <= 0.72 && o.maxY > b.pos.y) continue; // 可跨越的矮台阶
        if (b.pos.y + 1.7 <= o.minY || b.pos.y >= o.maxY) continue;
        if (b.pos.x + radius <= o.minX || b.pos.x - radius >= o.maxX ||
          b.pos.z + radius <= o.minZ || b.pos.z - radius >= o.maxZ) continue;
        const opts = [
          [Math.abs(o.minX - radius - b.pos.x), 'x', o.minX - radius - b.pos.x],
          [Math.abs(o.maxX + radius - b.pos.x), 'x', o.maxX + radius - b.pos.x],
          [Math.abs(o.minZ - radius - b.pos.z), 'z', o.minZ - radius - b.pos.z],
          [Math.abs(o.maxZ + radius - b.pos.z), 'z', o.maxZ + radius - b.pos.z],
        ].sort((a, c) => a[0] - c[0]);
        b.pos[opts[0][1]] += opts[0][2];
        moved = true;
      }
      if (!moved) break;
    }
  },

  botMove(b, step) {
    const radius = 0.46;
    // 先解穿透，否则一旦卡进墙里，碰撞回退会让它永远待在原地
    this.unstickBot(b, radius);
    const tryAxis = (axis) => {
      const before = b.pos[axis];
      b.pos[axis] += step[axis];
      for (const o of this.obstacles) {
        if (o.maxY - b.pos.y <= 0.72 && o.maxY > b.pos.y) continue; // 可跨过
        if (b.pos.y + 1.7 <= o.minY || b.pos.y >= o.maxY) continue;
        if (b.pos.x + radius > o.minX && b.pos.x - radius < o.maxX &&
          b.pos.z + radius > o.minZ && b.pos.z - radius < o.maxZ) {
          b.pos[axis] = before;
        }
      }
    };
    tryAxis('x'); tryAxis('z');
    this.unstickBot(b, radius);
    const half = this.mapData.size / 2 - 2;
    b.pos.x = Math.max(-half, Math.min(half, b.pos.x));
    b.pos.z = Math.max(-half, Math.min(half, b.pos.z));
  },

  botShoot(b, dist) {
    const p = this.player;
    const origin = b.pos.clone().setY(b.pos.y + 1.45);
    const target = p.pos.clone().setY(p.pos.y + 1.25);

    // 命中概率随距离与玩家移动下降
    const spreadF = b.spread * (1 + dist / b.range * 0.9);
    const hitChance = Math.max(0.18, 1 - spreadF * 7.2);

    // 枪口闪光
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeSoftTexture(), color: 0xffcc88, transparent: true,
      blending: THREE.AdditiveBlending, depthTest: false
    }));
    fl.scale.setScalar(0.42);
    fl.position.copy(b.mesh.userData.gun ? b.mesh.position.clone().setY(b.pos.y + 0.55) : origin);
    this.scene.add(fl);
    this.effects.push({ mesh: fl, life: 0.07, maxLife: 0.07, type: 'sprite' });

    // 曳光
    const dir = new THREE.Vector3().subVectors(target, origin).normalize();
    // 双重视线校验：卡在障碍里或射线被墙挡住时不许开火（之前会隔墙打人）
    if (this.posBlocked(b.pos.x, b.pos.z, 0.25, b.pos.y)) return;
    const fullD = origin.distanceTo(target);
    if (this.rayObstacles(origin, dir, fullD) < fullD - 0.35) return;
    const geo = new THREE.BufferGeometry().setFromPoints([origin, target]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({
      color: 0xff9955, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending
    }));
    this.scene.add(line);
    this.tracers.push({ mesh: line, life: 0.06, maxLife: 0.06 });

    this.sfx('shot', { vol: 0.045, suppressed: true, bot: true });
    if (Math.random() > 0.32) this.sfx('shot', { vol: 0.06, suppressed: true, bot: true });

    if (Math.random() < hitChance) {
      // 敌人有概率打中头部；头盔在这里生效
      const isHead = Math.random() < 0.14;
      this.damagePlayer(b.dmg, b.pos, isHead);
    }
  },

  damageBot(bot, dmg, dir, isHead, w) {
    bot.hp -= dmg;
    bot.hitFlash = 0.13;
    if (bot.isTarget) {
      // 靶场：显示浮动伤害数字，倒下后自动复位
      this.spawnDamageNumber(bot.pos.clone().setY(1.45), dmg, isHead);
      if (bot.hp <= 0) this.killTarget(bot);
      return;
    }
    bot.revealTimer = 1.5;
    bot.lastSeen = this.player.pos.clone();

    // 血雾
    this.spawnBlood(bot.pos.clone().setY(bot.pos.y + (isHead ? 1.68 : 1.05)), isHead);

    if (bot.hp <= 0) this.killBot(bot, isHead, w);
  },

  /* 靶场：命中伤害飘字 */
  spawnDamageNumber(pos, dmg, isHead) {
    const txt = Math.round(dmg).toString();
    const spr = makeTextSprite(txt, isHead ? '#ff4d4d' : '#ffd45e', 76);
    spr.scale.set(1.7, 0.85, 1);
    spr.position.copy(pos);
    spr.position.x += (Math.random() - 0.5) * 0.5;
    this.scene.add(spr);
    this.effects.push({ mesh: spr, life: 0.95, maxLife: 0.95, type: 'damage' });
  },

  /* 靶场：生成标准距离靶 */
  spawnTarget(pos, dist) {
    const mesh = buildTarget();
    mesh.position.copy(pos);
    this.scene.add(mesh);
    const label = makeTextSprite(`${dist}m`, '#7ff0ff', 62);
    label.scale.set(2.4, 1.2, 1);
    label.position.set(pos.x, 3.15, pos.z);
    this.scene.add(label);
    const t = {
      isTarget: true, mesh, label, pos: pos.clone(), dist,
      hp: 200, maxHp: 200, dead: false, hitFlash: 0,
      hitRadius: 1.02, hitHeight: 2.35, noHead: true,
      respawnT: 0,
    };
    this.bots.push(t);
    return t;
  },

  killTarget(t) {
    if (t.dead) return;
    t.dead = true;
    t.mesh.visible = false;
    t.respawnT = 2.2;
    this.spawnDeathBurst(t.pos, { body: 0xf2ede2, head: 0xd93a2a, pants: 0x3a3f42, accent: 0x2f5c8a });
  },

  updateTargets(dt) {
    for (const b of this.bots) {
      if (!b.isTarget) continue;
      if (b.dead) {
        b.respawnT -= dt;
        if (b.respawnT <= 0) {
          b.dead = false;
          b.hp = b.maxHp;
          b.mesh.visible = true;
          b.hitFlash = 0;
        }
        continue;
      }
      if (b.hitFlash > 0) {
        b.hitFlash = Math.max(0, b.hitFlash - dt);
        b.mesh.userData.faceMat.emissive.setRGB(b.hitFlash * 2.2, b.hitFlash * 1.6, b.hitFlash * 0.8);
      }
    }
  },

  killBot(bot, isHead, w) {
    if (bot.dead) return;
    bot.dead = true;
    this.player.kills++;
    this.killsSinceFood++;

    // 瓦解动画
    bot.mesh.userData.legL.rotation.z = 0.6;
    bot.mesh.userData.legR.rotation.z = -0.6;
    this.spawnDeathBurst(bot.pos, BOT_PALETTES[0]);
    this.scene.remove(bot.mesh);

    // 金钱奖励
    const reward = Math.round((isHead ? 62 : 38) * (1 + this.wave * 0.06));
    this.player.cash += reward;

    // 击杀信息
    this.addKillFeed(bot.typeName, isHead, reward);

    // 掉落
    const dropChance = 0.62;
    if (Math.random() < dropChance) {
      const r = Math.random();
      const type = r < 0.34 ? 'med' : r < 0.68 ? 'food' : 'ammo';
      this.spawnPickup(bot.pos, type);
    }
    // 击杀回饱食度
    this.player.food = Math.min(100, this.player.food + 3.5);

    // 弹药补充
    const idx = this.curSlot;
    this.reserve[idx] += Math.round(this.weapons[idx].finalMag * 0.22);

    this.sfx('hit', { head: true });
  },

  damagePlayer(dmg, fromPos, isHead = false) {
    const p = this.player;
    if (p.dead || p.invuln > 0) return;

    let final = dmg * (1 - p.armorDR);
    // 爆头倍率由头盔减免，护甲只减身体伤害
    if (isHead) final *= 2.1 * (1 - (p.helmetDR || 0));
    if (p.shieldTimer > 0) final *= 0.5;
    final = Math.max(1, final);

    p.hp -= final;
    p.invuln = 0.06;
    this.lastHurtT = performance.now();

    // 受击方向
    if (fromPos) this.showDamageDir(fromPos);
    this.sfx('hurt');
    this.hurtFlash = 1;

    if (p.hp <= 0) this.killPlayer('阵亡');
  },

  killPlayer(reason) {
    if (this.player.dead) return;
    this.player.dead = true;
    this.player.hp = 0;
    document.exitPointerLock && document.exitPointerLock();
    setTimeout(() => this.showResult(reason), 900);
  },

  updateDeathCamera(dt) {
    const p = this.player;
    this.camera.position.y += (0.6 - this.camera.position.y) * Math.min(1, dt * 3);
    this.camera.rotation.z += (1.2 - this.camera.rotation.z) * Math.min(1, dt * 2);
    if (this.hurtFlash) this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.5);
    this.updateHUD();
  },

  /* ===================================================================
     波次系统
     =================================================================== */
  updateWaves(dt) {
    if (this.isRange) {
      const alive = this.bots.filter(b => b.isTarget && !b.dead).length;
      document.getElementById('objectiveText').textContent = '靶场训练 · 无限弹药 · 命中显示伤害';
      document.getElementById('enemyLeft').textContent = alive;
      document.getElementById('waveNum').textContent = '∞';
      return;
    }
    // 载具体验场：无敌人，只做自由试驾
    if (this.mapData && this.mapData.id === 'vehiclepad') {
      document.getElementById('objectiveText').textContent =
        this.riding ? '驾驶中 · 左键机枪 · H 导弹 · M 下车'
          : '自由试驾 · M 上车 · F 武器桌/改枪桌 · P 切视角 · N 夜视';
      document.getElementById('enemyLeft').textContent = this.vehicles.filter(v => v.alive).length;
      document.getElementById('waveNum').textContent = '—';
      return;
    }
    const alive = this.bots.filter(b => !b.dead).length;

    if (this.waveState === 'intermission') {
      this.waveTimer -= dt;
      document.getElementById('objectiveText').textContent =
        `下一波敌人 ${Math.ceil(this.waveTimer)} 秒后抵达`;
      if (this.waveTimer <= 0) {
        this.startWave();
      }
    } else if (this.waveState === 'active') {
      // 分批刷怪
      if (this.waveSpawnQueue > 0 && alive < 2 + Math.ceil(this.wave * 0.75)) {
        this.spawnAcc = (this.spawnAcc || 0) + dt;
        if (this.spawnAcc > 0.7) {
          this.spawnAcc = 0;
          this.spawnBot();
          this.waveSpawnQueue--;
        }
      }
      document.getElementById('objectiveText').textContent =
        this.waveSpawnQueue > 0 ? '敌人正在涌入…' : '清除全部敌人';

      if (alive === 0 && this.waveSpawnQueue <= 0) {
        // 波次完成
        const bonus = 120 + this.wave * 45;
        this.player.cash += bonus;
        this.addPopup(`第 ${this.wave} 波完成  +$${bonus}`, '#ffb020');
        this.player.food = Math.min(100, this.player.food + 18);
        this.reserve[0] += this.weapons[0].finalMag;
        this.reserve[1] += this.weapons[1].finalMag;
        if (this.wave > SAVE.bestWave) { SAVE.bestWave = this.wave; persist(); }
        this.waveState = 'intermission';
        this.waveTimer = 6;
      }
    }
    document.getElementById('enemyLeft').textContent = alive + (this.waveSpawnQueue || 0);
  },

  startWave() {
    this.wave++;
    this.waveState = 'active';
    const count = Math.min(16, 3 + Math.floor(this.wave * 1.4));
    this.waveSpawnQueue = count;
    this.spawnAcc = 0;
    document.getElementById('waveNum').textContent = this.wave;
    this.addPopup(`第 ${this.wave} 波 · ${count} 名敌人`, '#ff6b2c');
    // 立即先刷两个
    this.spawnBot(); this.waveSpawnQueue--;
    if (count > 3) { setTimeout(() => { if (this.running && !this.paused) { this.spawnBot(); this.waveSpawnQueue--; } }, 900); }
  },

  /* ===================================================================
     拾取物
     =================================================================== */
  spawnPickup(pos, type) {
    const mesh = buildPickup(type);
    mesh.position.set(pos.x + (Math.random() - 0.5) * 1.2, 0.35, pos.z + (Math.random() - 0.5) * 1.2);
    this.scene.add(mesh);
    this.pickups.push({ mesh, type, pos: mesh.position.clone(), life: 40, bob: Math.random() * 6 });
  },

  updatePickups(dt) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      p.bob += dt * 2.6;
      p.mesh.position.y = 0.34 + Math.sin(p.bob) * 0.11;
      p.mesh.rotation.y += dt * 1.5;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
      }
    }
  },

  tryPickup() {
    const p = this.player;
    // 靶场体验桌 / 载具体验场武器桌：按 F 打开全武器选择器
    if (this.isRange && this.rangeTablePos && p.pos.distanceTo(this.rangeTablePos) < 5.5) {
      UI.openRangeWeaponPicker();
      return;
    }
    if (this.isPad && this.weaponTablePos && p.pos.distanceTo(this.weaponTablePos) < 5.5) {
      UI.openRangeWeaponPicker();
      return;
    }
    // 载具体验场改枪桌：按 F 打开自由改装台（临时，不写存档）
    if (this.isPad && this.modTablePos && p.pos.distanceTo(this.modTablePos) < 5.5) {
      UI.openPadModPicker();
      return;
    }
    let best = null, bd = 3.2;
    this.pickups.forEach(pk => {
      const d = pk.pos.distanceTo(p.pos);
      if (d < bd) { bd = d; best = pk; }
    });
    if (!best) return;
    this.applyPickup(best);
  },

  /* 靶场体验桌的靠近提示（只提示，不自动弹窗） */
  updateInteractHint() {
    const el = document.getElementById('interactHint');
    if (!el) return;
    if (this.riding) { el.classList.add('hidden'); return; }

    // 载具：靠近时提示 M 上车
    if (this.vehNear) {
      el.innerHTML = `按 <kbd>M</kbd> 登上 ${this.vehNear.def.name}`;
      el.classList.remove('hidden');
      return;
    }

    let show = false;
    const noModal = this.running && !this.paused && !this.rangePickerOpen && !this.padModOpen;
    // 改枪桌优先（两张桌相隔 6m，提示范围会有重叠，距离近的优先）
    if (noModal && this.isPad && this.modTablePos && this.weaponTablePos) {
      const dm = this.player.pos.distanceTo(this.modTablePos);
      const dw = this.player.pos.distanceTo(this.weaponTablePos);
      if (dm < 4.2 && dm <= dw) {
        show = true;
        el.innerHTML = '按 <kbd>F</kbd> 自由改装枪械（临时）';
      } else if (dw < 5.5) {
        show = true;
        el.innerHTML = '按 <kbd>F</kbd> 打开武器选择';
      }
    } else if (noModal && this.isRange && this.rangeTablePos &&
               this.player.pos.distanceTo(this.rangeTablePos) < 5.5) {
      show = true;
      el.innerHTML = '按 <kbd>F</kbd> 打开武器选择';
    }
    el.classList.toggle('hidden', !show);
  },

  /* ---------- 靶场体验桌 ---------- */
  openRangePicker() {
    if (!this.running) return;
    this.paused = true;
    this.rangePickerOpen = true;
    this.mouseDown = false;
    this.rmb = false;
    const hint = document.getElementById('interactHint');
    if (hint) hint.classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  },
  closeRangePicker() {
    if (!this.rangePickerOpen) return;
    this.rangePickerOpen = false;
    this.paused = false;
    this.updateInteractHint();
  },
  setRangeWeapon(id) {
    if (!this.testMap) return;
    const base = WEAPONS.find(w => w.id === id);
    if (!base) return;
    // 只替换本次试玩图的临时武器，绝不写入 SAVE.loadout
    this.trialWeapon = id;
    const w = resolveWeapon(id);
    this.weapons[0] = w;
    this.ammo[0] = w.finalMag;
    this.reserve[0] = 9999;
    this.curSlot = 0;
    this.spinT = 0;
    this.semiLatch = false;
    this.fireCooldown = 0.2;
    this.reloading = false;
    this.buildViewModel(w);
    document.getElementById('wpName').textContent = w.name + ' · 体验';
    this.updateAmmoUI();
    this.updateCrosshair();
    this.updateOpticButton();
    this.addPopup(`已切换体验武器：${w.name}`, '#7ff0ff');
    this.sfx('reload');
  },

  /* ---------- 载具体验场：改枪桌弹窗 ---------- */
  openPadModPicker() {
    if (!this.running) return;
    this.paused = true;
    this.padModOpen = true;
    this.mouseDown = false;
    this.rmb = false;
    const hint = document.getElementById('interactHint');
    if (hint) hint.classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  },
  closePadModPicker() {
    if (!this.padModOpen) return;
    this.padModOpen = false;
    this.paused = false;
    this.updateInteractHint();
  },

  /** 改枪桌改装：只写 GAME.trialMods，绝不写 SAVE */
  setTrialMod(weaponId, slot, attId) {
    if (!this.isPad || !weaponId) return;
    const m = this.trialMods[weaponId] || (this.trialMods[weaponId] = {});
    if (attId) m[slot] = attId;
    else delete m[slot];
    // 如果当前手上正是这把体验武器，立即重建视图模型与数值
    if (this.trialWeapon === weaponId && this.running) {
      const w = resolveWeapon(weaponId);
      if (w) {
        const keep = this.weapons[0];
        this.weapons[0] = w;
        this.ammo[0] = w.finalMag;
        this.reserve[0] = 9999;
        this.buildViewModel(w);
        this.updateAmmoUI();
        this.updateCrosshair();
        this.updateOpticButton();
        if (keep) this.spinT = 0;
      }
    }
  },

  /* ---------- 主镜 / 侧镜切换 ---------- */
  toggleOptic() {
    if (!this.running || this.paused || !this.weapons[this.curSlot]) return;
    const id = this.weapons[this.curSlot].id;
    const mods = getMods(id);
    if (!mods['侧瞄具']) {
      this.addPopup('未安装侧瞄具', '#ff4d4d');
      return;
    }
    SAVE.activeOptic = SAVE.activeOptic || {};
    const toSide = SAVE.activeOptic[id] !== 'side';
    SAVE.activeOptic[id] = toSide ? 'side' : 'main';
    persist();
    this.weapons[this.curSlot] = resolveWeapon(id);
    this.buildViewModel(this.weapons[this.curSlot]);
    this.updateAmmoUI();
    this.updateCrosshair();
    this.updateOpticButton();
    const name = toSide ? mods['侧瞄具'] : (mods['瞄具'] || '机械瞄具');
    const obj = ATTACHMENTS.find(a => a.id === name);
    this.addPopup(`切换至 ${obj ? obj.name : '机械瞄具'}`, '#7ff0ff');
    this.sfx('reload');
  },
  updateOpticButton() {
    const btn = document.getElementById('opticToggle');
    if (!btn) return;
    const w = this.weapons[this.curSlot];
    if (!w) return;
    const mods = getMods(w.id);
    const hasSide = !!mods['侧瞄具'];
    const side = (SAVE.activeOptic || {})[w.id] === 'side' && hasSide;
    btn.classList.toggle('has-side', hasSide && side);
    btn.innerHTML = `${side ? '侧镜' : '主镜'} <kbd>V</kbd>`;
    btn.title = hasSide ? `切换主镜 / 侧镜（V）· 当前：${side ? '侧镜' : '主镜'}` : '未安装侧瞄具';
  },

  applyPickup(pk) {
    const p = this.player;
    if (pk.type === 'med') {
      p.hp = Math.min(p.maxHp, p.hp + 38);
      this.addPopup('+38 生命', '#4ade80');
    } else if (pk.type === 'food') {
      p.food = Math.min(100, p.food + 42);
      this.addPopup('+42 饱食度', '#f5b942');
    } else if (pk.type === 'ammo') {
      this.reserve[0] += this.weapons[0].finalMag;
      this.reserve[1] += this.weapons[1].finalMag;
      this.addPopup('弹药补给', '#ffb020');
    }
    this.sfx('pickup');
    this.scene.remove(pk.mesh);
    const i = this.pickups.indexOf(pk);
    if (i >= 0) this.pickups.splice(i, 1);
  },

  /* ===================================================================
     粒子 / 特效
     =================================================================== */
  spawnBlood(pos, isHead) {
    const n = isHead ? 14 : 7;
    for (let i = 0; i < n; i++) {
      const geo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        color: isHead ? 0xff3322 : 0xbb1f1f, transparent: true, opacity: 0.9
      }));
      m.position.copy(pos);
      this.scene.add(m);
      this.particles.push({
        mesh: m, life: 0.5, maxLife: 0.5,
        vel: new THREE.Vector3((Math.random() - 0.5) * 5, Math.random() * 3.5, (Math.random() - 0.5) * 5),
        gravity: 9, shrink: true
      });
    }
  },

  spawnDeathBurst(pos, pal) {
    for (let i = 0; i < 26; i++) {
      const s = 0.1 + Math.random() * 0.16;
      const geo = new THREE.BoxGeometry(s, s, s);
      const colors = [pal.body, pal.head, pal.pants, pal.accent, 0xaa2222];
      const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
        color: colors[Math.floor(Math.random() * colors.length)], transparent: true
      }));
      m.position.set(pos.x, pos.y + 0.4 + Math.random() * 1.2, pos.z);
      this.scene.add(m);
      this.particles.push({
        mesh: m, life: 1.5 + Math.random() * 0.7, maxLife: 2.2,
        vel: new THREE.Vector3((Math.random() - 0.5) * 4.5, Math.random() * 5.5 + 1, (Math.random() - 0.5) * 4.5),
        gravity: 12, spin: true, shrink: false
      });
    }
    // 金币飘字
    this.addPopup('+$', '#ffb020');
  },

  spawnImpact(pos, dir, w) {
    const color = w.plasma ? w.plasma : 0xffddaa;
    for (let i = 0; i < 6; i++) {
      const s = 0.045 + Math.random() * 0.05;
      const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s),
        new THREE.MeshBasicMaterial({ color, transparent: true }));
      m.position.copy(pos);
      this.scene.add(m);
      this.particles.push({
        mesh: m, life: 0.32, maxLife: 0.32,
        vel: new THREE.Vector3(
          -dir.x * 2 + (Math.random() - 0.5) * 4,
          Math.random() * 3.4,
          -dir.z * 2 + (Math.random() - 0.5) * 4),
        gravity: 11, shrink: true
      });
    }
    // 灰尘圈
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.05, 0.12, 10),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
    );
    ring.position.copy(pos);
    ring.lookAt(pos.clone().add(dir));
    this.scene.add(ring);
    this.effects.push({ mesh: ring, life: 0.22, maxLife: 0.22, type: 'ring' });
  },

  spawnSpawnBurst(pos) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.55, 20),
      new THREE.MeshBasicMaterial({ color: 0xff5522, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, 0.1, pos.z);
    this.scene.add(ring);
    this.effects.push({ mesh: ring, life: 0.7, maxLife: 0.7, type: 'expand' });
  },

  spawnHealEffect() {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.45, 20),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(this.player.pos.x, 0.1, this.player.pos.z);
    this.scene.add(ring);
    this.effects.push({ mesh: ring, life: 0.8, maxLife: 0.8, type: 'expand' });
  },

  spawnScanRing() {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1, 1.4, 32),
      new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(this.player.pos.x, 0.15, this.player.pos.z);
    this.scene.add(ring);
    this.effects.push({ mesh: ring, life: 1.1, maxLife: 1.1, type: 'scan' });
  },

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= (p.gravity || 10) * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.05) {
        p.mesh.position.y = 0.05;
        p.vel.y *= -0.32;
        p.vel.x *= 0.7; p.vel.z *= 0.7;
      }
      if (p.spin) {
        p.mesh.rotation.x += dt * 6;
        p.mesh.rotation.y += dt * 4;
      }
      const k = p.life / p.maxLife;
      if (p.mesh.material.transparent) p.mesh.material.opacity = Math.min(1, k * 1.6);
      if (p.shrink) p.mesh.scale.setScalar(Math.max(0.2, k));
    }
  },

  updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;

      // 空空导弹：追踪最近的敌人
      if (b.guided) {
        if (!b.target || b.target.dead) {
          let best = null, bd = 220;
          this.bots.forEach(bot => {
            if (bot.dead) return;
            const d = bot.pos.distanceTo(b.pos);
            if (d < bd) { bd = d; best = bot; }
          });
          b.target = best;
        }
        if (b.target) {
          const aim = b.target.pos.clone().setY(b.target.pos.y + 0.9);
          const want = aim.sub(b.pos).normalize();
          // 转向速率限制，形成弧线弹道
          b.dir.lerp(want, Math.min(1, dt * 2.4)).normalize();
        }
      }

      const step = b.dir.clone().multiplyScalar(b.speed * dt);
      b.pos.add(step);
      b.mesh.position.copy(b.pos);
      if (b.guided || b.owner === 'veh') {
        b.mesh.lookAt(b.pos.clone().add(b.dir));
        const fl = b.mesh.userData.flame;
        if (fl) fl.scale.setScalar(0.8 + Math.random() * 0.5);
      }

      // 命中检测
      let hit = false;
      for (const bot of this.bots) {
        if (bot.dead) continue;
        if (bot.pos.clone().setY(bot.pos.y + 0.9).distanceTo(b.pos) < 1.0) {
          this.damageBot(bot, b.dmg, b.dir, false, {});
          hit = true; break;
        }
      }
      // 墙
      for (const o of this.obstacles) {
        if (b.pos.x > o.minX && b.pos.x < o.maxX && b.pos.y > o.minY && b.pos.y < o.maxY &&
          b.pos.z > o.minZ && b.pos.z < o.maxZ) { hit = true; break; }
      }
      if (b.pos.y < 0.1) hit = true;

      if (hit || b.life <= 0) {
        if (b.explode) {
          if (b.owner === 'veh') this.missileExplosion(b.pos, b.explode, b.dmg, b.color);
          else this.explodeAt(b.pos, b.explode, b.dmg, b.color);
        }
        else this.spawnImpact(b.pos, b.dir.clone().negate(), { plasma: b.color });
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
      }
    }
  },

  /**
   * 导弹专用爆炸特效：多层火球 + 双层冲击波 + 浓烟云 + 高速破片 + 强光 + 屏幕震动
   */
  missileExplosion(pos, radius, dmg, color) {
    this.sfx('explode');
    const r = Math.max(3, radius || 6);

    // 1) 核心火球：白热内核 + 橙红外层，先后爆开
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(r * 0.62, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    core.position.copy(pos);
    this.scene.add(core);
    this.effects.push({ mesh: core, life: 0.24, maxLife: 0.24, type: 'explode', radius: r });

    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(r, 18, 12),
      new THREE.MeshBasicMaterial({ color: 0xff7a28, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    shell.position.copy(pos);
    this.scene.add(shell);
    this.effects.push({ mesh: shell, life: 0.42, maxLife: 0.42, type: 'explode', radius: r });

    // 2) 两层冲击波环（水平 + 竖直交叉）
    [[0, 0, 0], [Math.PI / 2, 0, 0]].forEach((rot, i) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.75, 0.16, 8, 32),
        new THREE.MeshBasicMaterial({ color: i ? 0xffd08a : 0xffa044, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      ring.position.copy(pos);
      ring.rotation.set(rot[0], rot[1], rot[2]);
      this.scene.add(ring);
      this.effects.push({ mesh: ring, life: 0.5 + i * 0.12, maxLife: 0.5 + i * 0.12, type: 'ring' });
    });

    // 3) 强光（比普通爆炸更亮、范围更大）
    const light = new THREE.PointLight(0xffb55c, 12, r * 8, 2);
    light.position.copy(pos);
    this.scene.add(light);
    this.effects.push({ mesh: light, life: 0.42, maxLife: 0.42, type: 'light', power: 12 });

    // 4) 浓烟云：向上翻滚膨胀
    for (let i = 0; i < 18; i++) {
      const s = 0.35 + Math.random() * 0.5;
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(s, 7, 6),
        new THREE.MeshBasicMaterial({ color: i % 4 === 0 ? 0xffaa55 : 0x3a3a3a, transparent: true, opacity: 0.5 })
      );
      m.position.copy(pos).add(new THREE.Vector3(
        (Math.random() - 0.5) * r * 0.8,
        Math.random() * r * 0.4,
        (Math.random() - 0.5) * r * 0.8
      ));
      this.scene.add(m);
      this.effects.push({
        mesh: m,
        life: 2.2,
        maxLife: 2.2,
        type: 'smoke',
        baseOpacity: 0.55,
        vel: new THREE.Vector3((Math.random() - 0.5) * 3, 0.5 + Math.random() * 1.5, (Math.random() - 0.5) * 3),
      });
    }

    // 5) 高速破片（比普通爆炸更多、更远）
    for (let i = 0; i < 26; i++) {
      const s = 0.08 + Math.random() * 0.16;
      const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s),
        new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0xffdd88 : 0x2e2e2e, transparent: true }));
      m.position.copy(pos);
      this.scene.add(m);
      this.particles.push({
        mesh: m, life: 0.9 + Math.random() * 0.5, maxLife: 1.4,
        vel: new THREE.Vector3((Math.random() - 0.5) * 22, Math.random() * 15, (Math.random() - 0.5) * 22),
        gravity: 16, shrink: false, spin: true
      });
    }

    // 6) 范围伤害（与 explodeAt 一致）
    this.bots.forEach(b => {
      if (b.dead) return;
      const d = b.pos.clone().setY(b.pos.y + 0.9).distanceTo(pos);
      if (d < r) {
        this.damageBot(b, dmg * (1 - d / r * 0.55), b.pos.clone().sub(pos).normalize(), false, {});
        this.player.hits++;
      }
    });

    // 7) 屏幕震动（距离越近越强烈）
    const camDist = this.camera.position.distanceTo(pos);
    this.shake = Math.min(1.4, (this.shake || 0) + Math.max(0.15, 0.9 - camDist / 60));
  },

  explodeAt(pos, radius, dmg, color) {
    this.sfx('explode');
    // 爆炸球
    const sph = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xffaa44, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending })
    );
    sph.position.copy(pos);
    this.scene.add(sph);
    this.effects.push({ mesh: sph, life: 0.32, maxLife: 0.32, type: 'explode', radius });

    const light = new THREE.PointLight(0xffaa44, 6, radius * 5, 2);
    light.position.copy(pos);
    this.scene.add(light);
    this.effects.push({ mesh: light, life: 0.3, maxLife: 0.3, type: 'light' });

    // 伤害
    this.bots.forEach(b => {
      if (b.dead) return;
      const d = b.pos.clone().setY(b.pos.y + 0.9).distanceTo(pos);
      if (d < radius) {
        this.damageBot(b, dmg * (1 - d / radius * 0.55), b.pos.clone().sub(pos).normalize(), false, {});
        this.player.hits++;
      }
    });
    for (let i = 0; i < 16; i++) {
      const s = 0.08 + Math.random() * 0.11;
      const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffaa44 : 0x333333, transparent: true }));
      m.position.copy(pos);
      this.scene.add(m);
      this.particles.push({
        mesh: m, life: 0.6, maxLife: 0.6,
        vel: new THREE.Vector3((Math.random() - 0.5) * 12, Math.random() * 9, (Math.random() - 0.5) * 12),
        gravity: 13, shrink: false, spin: true
      });
    }
  },

  updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.life -= dt;
      const k = e.life / e.maxLife;
      if (e.life <= 0) {
        this.scene.remove(e.mesh);
        if (e.type === 'damage') {
          if (e.mesh.material.map) e.mesh.material.map.dispose();
          e.mesh.material.dispose();
        }
        this.effects.splice(i, 1);
        continue;
      }
      if (e.type === 'expand' || e.type === 'scan') {
        const targetScale = e.type === 'scan' ? 45 : 4;
        e.mesh.scale.setScalar(1 + (1 - k) * targetScale);
        e.mesh.material.opacity = k * 0.9;
      } else if (e.type === 'explode') {
        e.mesh.scale.setScalar(0.6 + (1 - k) * 1.1);
        e.mesh.material.opacity = k * 0.6;
      } else if (e.type === 'beam') {
        e.mesh.material.opacity = k * 0.95;
        e.mesh.scale.x = 0.4 + k * 0.8;
        e.mesh.scale.z = 0.4 + k * 0.8;
      } else if (e.type === 'ring') {
        e.mesh.scale.setScalar(1 + (1 - k) * 3);
        e.mesh.material.opacity = k * 0.7;
      } else if (e.type === 'sprite') {
        e.mesh.material.opacity = k;
      } else if (e.type === 'smoke') {
        if (e.vel) {
          e.mesh.position.addScaledVector(e.vel, dt);
          e.vel.multiplyScalar(Math.pow(0.25, dt));   // 阻力，喷出后逐渐停下
        }
        e.mesh.position.y += dt * 0.85;
        e.mesh.scale.multiplyScalar(1 + dt * 1.6);
        e.mesh.material.opacity = k * (e.baseOpacity || 0.3);
      } else if (e.type === 'light') {
        e.mesh.intensity = k * (e.power || 6);
      } else if (e.type === 'damage') {
        e.mesh.position.y += dt * 1.1;
        e.mesh.material.opacity = Math.min(1, k * 1.6);
      }
    }
    // 曳光淡出
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        this.tracers.splice(i, 1);
      } else {
        t.mesh.material.opacity = (t.life / t.maxLife) * 0.6;
      }
    }
  },

  /* ===================================================================
     天气 / 环境粒子
     =================================================================== */
  initWeather(type) {
    this.weatherGroup = new THREE.Group();
    this.scene.add(this.weatherGroup);
    this.weatherType = type;
    this.weatherParts = [];

    const counts = { snow: 900, rain: 1400, dust: 500, sparks: 260, leaves: 320 };
    const n = counts[type] || 300;
    if (type === 'snow' || type === 'rain') {
      const geo = new THREE.BoxGeometry(type === 'snow' ? 0.07 : 0.02, type === 'snow' ? 0.07 : 0.5, type === 'snow' ? 0.07 : 0.02);
      const m = new THREE.MeshBasicMaterial({
        color: type === 'snow' ? 0xffffff : 0xaaccee,
        transparent: true, opacity: type === 'snow' ? 0.85 : 0.4
      });
      const inst = new THREE.InstancedMesh(geo, m, n);
      this.weatherGroup.add(inst);
      this.weatherInst = inst;
      this.weatherData = [];
      const S = this.mapData.size / 2;
      const dummy = new THREE.Object3D();
      for (let i = 0; i < n; i++) {
        this.weatherData.push({
          x: (Math.random() - 0.5) * S * 2,
          y: Math.random() * 32,
          z: (Math.random() - 0.5) * S * 2,
          v: type === 'snow' ? 1.4 + Math.random() * 1.5 : 18 + Math.random() * 8,
          sw: Math.random() * Math.PI * 2
        });
      }
      this.weatherInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    } else {
      // 飘浮尘埃 / 火花
      const geo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
      const colors = { dust: 0xe0c8a0, sparks: 0xff9944, leaves: 0x6a9a3a };
      const mat = new THREE.MeshBasicMaterial({
        color: colors[type] || 0xffffff, transparent: true, opacity: 0.55
      });
      const inst = new THREE.InstancedMesh(geo, mat, n);
      this.weatherGroup.add(inst);
      this.weatherInst = inst;
      this.weatherData = [];
      const S = this.mapData.size / 2;
      for (let i = 0; i < n; i++) {
        this.weatherData.push({
          x: (Math.random() - 0.5) * S * 2,
          y: Math.random() * 16,
          z: (Math.random() - 0.5) * S * 2,
          v: 0.4 + Math.random() * 1.2,
          sw: Math.random() * Math.PI * 2,
          amp: 0.5 + Math.random() * 1.4
        });
      }
      this.weatherInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
  },

  updateWeather(dt) {
    if (!this.weatherInst) return;
    const dummy = new THREE.Object3D();
    const S = this.mapData.size / 2;
    const type = this.weatherType;
    const cx = this.player.pos.x, cz = this.player.pos.z;

    for (let i = 0; i < this.weatherData.length; i++) {
      const d = this.weatherData[i];
      d.y -= d.v * dt;
      d.sw += dt * 1.6;
      if (type === 'snow') {
        d.x += Math.sin(d.sw) * 0.7 * dt * 6;
      } else if (type === 'rain') {
        // 快速下落
      } else {
        d.x += Math.sin(d.sw * 0.7) * d.amp * dt;
        d.z += Math.cos(d.sw * 0.5) * d.amp * dt;
      }
      if (d.y < 0) {
        d.y = 30 + Math.random() * 6;
        d.x = cx + (Math.random() - 0.5) * S * 1.8;
        d.z = cz + (Math.random() - 0.5) * S * 1.8;
      }
      // 环绕玩家循环
      if (Math.abs(d.x - cx) > S) d.x = cx + (Math.random() - 0.5) * S;
      if (Math.abs(d.z - cz) > S) d.z = cz + (Math.random() - 0.5) * S;

      dummy.position.set(d.x, d.y, d.z);
      if (type === 'leaves' || type === 'sparks') {
        dummy.rotation.set(d.sw * 2, d.sw * 1.4, 0);
      }
      dummy.updateMatrix();
      this.weatherInst.setMatrixAt(i, dummy.matrix);
    }
    this.weatherInst.instanceMatrix.needsUpdate = true;
  },

  /* ===================================================================
     HUD 刷新
     =================================================================== */
  hudAcc: 0,
  updateHUD() {
    this.hudAcc += 0.016;
    const p = this.player;
    UI.syncHUD({
      hp: p.hp, maxHp: p.maxHp, food: p.food,
      armorDR: p.armorDR, helmetDR: p.helmetDR || 0, cash: Math.round(p.cash)
    });
    document.getElementById('hudKills').textContent = p.kills;
    const acc = p.shots > 0 ? (p.hits / this.maxShots()) * 100 : 0;
    document.getElementById('hudAcc').textContent = p.shots > 0 ? Math.min(100, acc).toFixed(0) + '%' : '--';

    // 受伤红屏
    if (this.hurtFlash > 0) {
      this.hurtFlash = Math.max(0, this.hurtFlash - 0.035);
      this.applyHurtVignette(this.hurtFlash);
    } else {
      this.applyHurtVignette(0);
    }
  },

  maxShots() {
    const w = this.weapons[this.curSlot];
    return this.player.shots;
  },

  applyHurtVignette(intensity) {
    let el = document.getElementById('hurtVignette');
    if (!el) {
      el = document.createElement('div');
      el.id = 'hurtVignette';
      el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9;transition:opacity .1s';
      el.style.background = 'radial-gradient(ellipse at center, transparent 42%, rgba(200,20,20,0.72) 100%)';
      document.body.appendChild(el);
    }
    el.style.opacity = intensity;
  },

  showDamageDir(fromPos) {
    const wrap = document.getElementById('damageDir');
    const p = this.player;
    const d = new THREE.Vector3().subVectors(fromPos, p.pos);
    const ang = Math.atan2(d.x, d.z) - (Math.PI - p.yaw);
    const deg = (ang * 180 / Math.PI);
    const el = document.createElement('div');
    el.className = 'dmg-arc';
    el.style.transform = `rotate(${deg}deg)`;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 1050);
  },

  addKillFeed(typeName, isHead, reward) {
    const feed = document.getElementById('killFeed');
    const el = document.createElement('div');
    el.className = 'kill-entry' + (isHead ? ' hs' : '');
    el.innerHTML = `<span style="color:#ffb020">击杀</span> ${typeName} ${isHead ? '<span style="color:#ff4d4d">· 爆头</span>' : ''} <span style="color:#6ee7a0">+$${reward}</span>`;
    feed.appendChild(el);
    setTimeout(() => el.remove(), 2900);
    // 限制数量
    while (feed.children.length > 5) feed.removeChild(feed.firstChild);
  },

  addPopup(text, color = '#fff') {
    const feed = document.getElementById('popupFeed');
    const el = document.createElement('div');
    el.className = 'pop-text';
    el.style.color = color;
    el.textContent = text;
    feed.appendChild(el);
    setTimeout(() => el.remove(), 1500);
    while (feed.children.length > 5) feed.removeChild(feed.firstChild);
  },

  /* ===================================================================
     暂停 / 结算
     =================================================================== */
  togglePause() {
    if (this.player.dead) return;
    this.paused = !this.paused;
    document.getElementById('pause').classList.toggle('hidden', !this.paused);
    if (this.paused) {
      document.exitPointerLock && document.exitPointerLock();
      this.mouseDown = false; this.rmb = false;
      const elapsed = ((performance.now() - this.startTime) / 1000).toFixed(0);
      document.getElementById('pauseStats').innerHTML = `
        <div class="ms"><span>当前波次</span><b>${this.wave}</b></div>
        <div class="ms"><span>击杀数</span><b>${this.player.kills}</b></div>
        <div class="ms"><span>作战时长</span><b>${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}</b></div>
        <div class="ms"><span>当前资金</span><b class="gold">$${Math.round(this.player.cash).toLocaleString()}</b></div>`;
    } else {
      this.requestLock();
    }
  },

  showResult(reason) {
    this.running = false;
    this.paused = false;
    const p = this.player;
    const elapsed = (performance.now() - this.startTime) / 1000;

    // 结算金币（保留所有赚到的）
    SAVE.cash = Math.round(p.cash);
    SAVE.level = Math.max(SAVE.level, 1 + Math.floor(SAVE.bestWave / 2));
    if (this.wave > SAVE.bestWave) SAVE.bestWave = this.wave;
    persist();

    document.getElementById('resultTitle').textContent = reason === '阵亡' ? '作战失败' : '撤离成功';
    document.getElementById('resultSub').textContent =
      `${this.mapData.name} · ${['新兵', '老兵', '精锐', '噩梦'][this.difficulty]}难度`;

    const acc = p.shots > 0 ? (p.hits / p.shots * 100).toFixed(1) : '0.0';
    document.getElementById('resultStats').innerHTML = `
      <div class="ms"><span>抵达波次</span><b>${this.wave}</b></div>
      <div class="ms"><span>击杀总数</span><b>${p.kills}</b></div>
      <div class="ms"><span>爆头击杀</span><b>${p.headshots}</b></div>
      <div class="ms"><span>命中率</span><b>${acc}%</b></div>
      <div class="ms"><span>作战时长</span><b>${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, '0')}</b></div>
      <div class="ms"><span>结算资金</span><b class="gold">$${SAVE.cash.toLocaleString()}</b></div>`;

    document.getElementById('hud').classList.add('hidden');
    document.getElementById('result').classList.remove('hidden');
    document.getElementById('pause').classList.add('hidden');

    this.backToLobbyPrep();
  },

  backToLobbyPrep() {
    document.getElementById('resultBack').onclick = () => {
      document.getElementById('result').classList.add('hidden');
      this.inLobby = true;
      this.running = false;
      document.getElementById('lobby').classList.remove('hidden');
      UI.refreshWallet();
      UI.buildArmory();
      UI.buildLoadout();
      UI.buildGunSelector();
      UI.buildModsPanel();
      UI.updateGunStats();
      Preview.show(UI.currentGun);
      Preview.resize();
    };
    document.getElementById('quitBtn').onclick = () => {
      document.getElementById('pause').classList.add('hidden');
      this.showResult('撤离');
    };
    document.getElementById('resumeBtn').onclick = () => {
      this.togglePause();
    };
  },
});
