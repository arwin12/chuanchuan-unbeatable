/* ===================================================================
   GUNFORCE — 启动入口
   =================================================================== */
(function boot() {
  const loaderText = document.getElementById('loaderText');
  const steps = [
    '正在装配武器…',
    '加载地形数据…',
    '校准弹道参数…',
    '生成战区…',
  ];
  let si = 0;
  const tick = setInterval(() => {
    si = (si + 1) % steps.length;
    loaderText.textContent = steps[si];
  }, 380);

  function afterInit() {
    clearInterval(tick);
    const loading = document.getElementById('loading');
    loading.style.opacity = '0';
    setTimeout(() => {
      loading.classList.add('hidden');
      loading.style.opacity = '1';
    }, 380);
  }

  // 等一帧，确保 canvas 有尺寸
  requestAnimationFrame(() => {
    try {
      GAME.init();
      window.GAME = GAME;
      UI.init();
      afterInit();
    } catch (err) {
      clearInterval(tick);
      loaderText.innerHTML = '初始化失败：' + err.message +
        '<br><span style="color:#7d8b99;font-size:11px">请使用支持 WebGL 的现代浏览器打开</span>';
      console.error(err);
    }
  });

  // 全局兜底
  window.addEventListener('error', (e) => {
    console.error('Runtime error:', e.message, e.filename, e.lineno);
  });

  // 离开页面提醒（防止误关）
  addEventListener('beforeunload', (e) => {
    if (GAME.running && !GAME.player.dead) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
})();
