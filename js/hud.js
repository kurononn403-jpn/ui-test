// HUD の描画。座標は CSS ピクセル単位（DPR は main.js 側で吸収）。
(function () {
  'use strict';

  const deg2rad = (d) => (d * Math.PI) / 180;

  // ---- 設定値（見た目の調整はここで） ---------------------------------
  const CONFIG = {
    margin: 20,

    statusBar: {
      iconSize: 26,
      gap: 10,          // アイコンとバーの間
      rowGap: 12,       // 行の間
      width: 180,
      height: 14,
      radius: 4,
      trackColor: '#222',
      borderColor: '#555',
    },
    health: { iconColor: '#e53935', barColor: '#43c443' }, // 赤いハート / 緑のバー
    oxygen: { iconColor: '#ff8fb8', barColor: '#ffffff' }, // ピンクの肺 / 白のバー

    angleGauge: {
      minAngle: 10,     // 最小角（度）
      maxAngle: 80,     // 最大角（度）
      length: 140,      // 白いバーの長さ
      thickness: 8,     // 白いバーの太さ
      bgPadding: 5,     // 水色背景が白いバーより外にはみ出す量
      barColor: '#ffffff',
      bgColor: '#7fd8ff', // 水色
      pivotOffsetX: 40, // 画面左下からの根元位置
      pivotOffsetY: 40,
    },
  };

  // 角度 = 最小角 + (最大角 − 最小角) × (ゲージ/100)²
  function gaugeToAngle(gauge) {
    const g = CONFIG.angleGauge;
    const t = Math.min(100, Math.max(0, gauge)) / 100;
    return g.minAngle + (g.maxAngle - g.minAngle) * t * t;
  }

  // ---- 基本図形 ---------------------------------------------------------
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---- アイコン ---------------------------------------------------------
  function drawHeart(ctx, cx, cy, size, color) {
    const s = size / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(0, s * 0.95);
    ctx.bezierCurveTo(-s * 1.05, s * 0.25, -s * 1.0, -s * 0.75, -s * 0.5, -s * 0.8);
    ctx.bezierCurveTo(-s * 0.15, -s * 0.85, 0, -s * 0.55, 0, -s * 0.4);
    ctx.bezierCurveTo(0, -s * 0.55, s * 0.15, -s * 0.85, s * 0.5, -s * 0.8);
    ctx.bezierCurveTo(s * 1.0, -s * 0.75, s * 1.05, s * 0.25, 0, s * 0.95);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function drawLungs(ctx, cx, cy, size, color) {
    const s = size / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;

    // 左右の肺（下が広い丸みのある形）
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * s * 0.15, -s * 0.35);
      ctx.bezierCurveTo(dir * s * 0.55, -s * 0.85, dir * s * 1.0, -s * 0.2, dir * s * 0.95, s * 0.55);
      ctx.bezierCurveTo(dir * s * 0.92, s * 0.95, dir * s * 0.35, s * 0.95, dir * s * 0.18, s * 0.7);
      ctx.closePath();
      ctx.fill();
    }

    // 気管と気管支
    ctx.lineWidth = Math.max(2, size * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.95);
    ctx.lineTo(0, -s * 0.15);
    ctx.moveTo(0, -s * 0.15);
    ctx.lineTo(-s * 0.3, s * 0.15);
    ctx.moveTo(0, -s * 0.15);
    ctx.lineTo(s * 0.3, s * 0.15);
    ctx.stroke();
    ctx.restore();
  }

  // ---- 横棒ゲージ（アイコン + バー） ----------------------------------
  function drawStatusRow(ctx, x, y, ratio, iconFn, iconColor, barColor) {
    const c = CONFIG.statusBar;
    const iconCx = x + c.iconSize / 2;
    const rowCy = y + c.iconSize / 2;
    iconFn(ctx, iconCx, rowCy, c.iconSize, iconColor);

    const bx = x + c.iconSize + c.gap;
    const by = rowCy - c.height / 2;

    // 背景トラック
    roundRect(ctx, bx, by, c.width, c.height, c.radius);
    ctx.fillStyle = c.trackColor;
    ctx.fill();

    // 中身
    const w = c.width * Math.min(1, Math.max(0, ratio));
    if (w > 0) {
      ctx.save();
      roundRect(ctx, bx, by, c.width, c.height, c.radius);
      ctx.clip();
      ctx.fillStyle = barColor;
      ctx.fillRect(bx, by, w, c.height);
      ctx.restore();
    }

    // 枠
    roundRect(ctx, bx, by, c.width, c.height, c.radius);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = c.borderColor;
    ctx.stroke();
  }

  // ---- 左下の角度ゲージ -----------------------------------------------
  function drawAngleGauge(ctx, screenH, gaugeValue, safe) {
    const g = CONFIG.angleGauge;
    const px = safe.left + CONFIG.margin + g.pivotOffsetX;
    const py = screenH - safe.bottom - CONFIG.margin - g.pivotOffsetY;
    const angle = gaugeToAngle(gaugeValue);

    ctx.save();
    ctx.translate(px, py);
    // 根元を軸に回転（画面上方向へ持ち上がる向きを正とする）
    ctx.rotate(-deg2rad(angle));

    // 背景：端が丸い細長い水色の長方形（白いバーより一回り大きい）
    const bgH = g.thickness + g.bgPadding * 2;
    roundRect(ctx, -g.bgPadding, -bgH / 2, g.length + g.bgPadding * 2, bgH, bgH / 2);
    ctx.fillStyle = g.bgColor;
    ctx.fill();

    // 白いバー（根元 = 原点 から +X 方向へ伸びる）
    ctx.fillStyle = g.barColor;
    ctx.fillRect(0, -g.thickness / 2, g.length, g.thickness);

    ctx.restore();
  }

  // ---- HUD 全体 ---------------------------------------------------------
  function draw(ctx, width, height, state, safe) {
    safe = safe || { top: 0, right: 0, bottom: 0, left: 0 };
    const m = CONFIG.margin;
    const c = CONFIG.statusBar;
    const x = safe.left + m;
    const y = safe.top + m;

    // 左上：体力 → 酸素
    drawStatusRow(ctx, x, y,
      state.health.value / state.health.max,
      drawHeart, CONFIG.health.iconColor, CONFIG.health.barColor);
    drawStatusRow(ctx, x, y + c.iconSize + c.rowGap,
      state.oxygen.value / state.oxygen.max,
      drawLungs, CONFIG.oxygen.iconColor, CONFIG.oxygen.barColor);

    // 左下：角度ゲージ
    drawAngleGauge(ctx, height, state.gauge.value, safe);
  }

  window.Game.hud = { draw, gaugeToAngle, CONFIG };
})();
