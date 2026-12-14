// エントリポイント：キャンバス初期化とゲームループ。
(function () {
  'use strict';

  const { state, input, hud } = window.Game;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  let viewW = 0;
  let viewH = 0;

  // 高 DPI 画面でもくっきり描くため、内部解像度を devicePixelRatio 倍にする
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    viewW = rect.width;
    viewH = rect.height;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
  resize();

  // セーフエリア（ノッチ・ホームバー）を読み取る
  const safeEl = document.getElementById('safe');
  function readSafeArea() {
    const cs = getComputedStyle(safeEl);
    return {
      top: parseFloat(cs.paddingTop) || 0,
      right: parseFloat(cs.paddingRight) || 0,
      bottom: parseFloat(cs.paddingBottom) || 0,
      left: parseFloat(cs.paddingLeft) || 0,
    };
  }

  input.attach(canvas);

  function update(dt) {
    // 現在は操作なし。将来はここで input.consumeEvents() を処理して
    // state.setGauge() などを呼ぶ。
    input.consumeEvents();
    hud.update(dt);
  }

  function render() {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, viewW, viewH);
    hud.draw(ctx, viewW, viewH, state, readSafeArea());
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
