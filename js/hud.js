// HUD の描画とアニメーション。座標は CSS ピクセル単位（DPR は main.js 側で吸収）。
(function () {
  'use strict';

  const deg2rad = (d) => (d * Math.PI) / 180;
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const lerp = (a, b, t) => a + (b - a) * t;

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
    oxygen: {
      iconColor: '#ff8fb8',     // ピンクの肺
      barColor: '#ffffff',      // 白のバー
      tintColor: '#ffd21f',     // 濃度が上がると染まる黄色
    },

    // ハートの鼓動（ドクン・ドクン → 休み）
    heartbeat: {
      bpm: 72,
      beat1: { at: 0.00, scale: 0.22 }, // 1回目（強い）: 周期内の位置と拡大量
      beat2: { at: 0.22, scale: 0.12 }, // 2回目（弱い）
      width: 0.07,                      // 1拍の長さ（周期に対する割合）
    },

    angleGauge: {
      minAngle: 10,       // 最小角（度）
      maxAngle: 80,       // 最大角（度）
      length: 140,        // バーの長さ
      thickness: 8,       // バーの太さ
      bgPadding: 9,       // 水色背景がバーより外にはみ出す量（太さ）
      emptyColor: '#ff8fb8', // ゲージが空の部分（ピンク）
      fillColor: '#ffffff',  // ゲージがたまった部分（白）
      bgColor: '#7fd8ff',    // 水色
      pivotOffsetX: 40,   // 画面左下からの根元位置
      pivotOffsetY: 40,

      // たまに上下へ「ぴくっ」と振れる
      twitch: {
        intervalMin: 1.5, // 次の振れまでの秒数（最小）
        intervalMax: 4.5, // 〃（最大）
        duration: 0.18,   // 1回の振れの長さ（秒）
        amplitude: 4,     // 振れ幅（度）
      },
    },
  };

  // 角度 = 最小角 + (最大角 − 最小角) × (ゲージ/100)²
  function gaugeToAngle(gauge) {
    const g = CONFIG.angleGauge;
    const t = clamp01(gauge / 100);
    return g.minAngle + (g.maxAngle - g.minAngle) * t * t;
  }

  // ---- 色 ---------------------------------------------------------------
  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mixColor(a, b, t) {
    const A = hexToRgb(a), B = hexToRgb(b);
    const c = A.map((v, i) => Math.round(lerp(v, B[i], clamp01(t))));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  // ---- アニメーション状態 ----------------------------------------------
  const anim = {
    time: 0,
    twitchTimer: 0,     // 次の振れまでの残り秒
    twitchT: -1,        // 振れの経過秒（-1 = 振れていない）
    twitchDir: 1,       // +1 上 / -1 下
  };
  function nextTwitchDelay() {
    const t = CONFIG.angleGauge.twitch;
    return lerp(t.intervalMin, t.intervalMax, Math.random());
  }
  anim.twitchTimer = nextTwitchDelay();

  function update(dt) {
    anim.time += dt;

    const tw = CONFIG.angleGauge.twitch;
    if (anim.twitchT >= 0) {
      anim.twitchT += dt;
      if (anim.twitchT >= tw.duration) {
        anim.twitchT = -1;
        anim.twitchTimer = nextTwitchDelay();
      }
    } else {
      anim.twitchTimer -= dt;
      if (anim.twitchTimer <= 0) {
        anim.twitchT = 0;
        anim.twitchDir = Math.random() < 0.5 ? 1 : -1;
      }
    }
  }

  // ハートの拡大率：短いパルスを2つ（ドクン、ドクン）
  function heartScale() {
    const hb = CONFIG.heartbeat;
    const phase = (anim.time * hb.bpm / 60) % 1;
    const pulse = (b) => {
      const d = (phase - b.at) / hb.width;
      return d >= 0 && d <= 1 ? Math.sin(d * Math.PI) * b.scale : 0;
    };
    return 1 + pulse(hb.beat1) + pulse(hb.beat2);
  }

  // 角度ゲージの振れ（度）：素早く振れて戻る
  function twitchOffset() {
    if (anim.twitchT < 0) return 0;
    const tw = CONFIG.angleGauge.twitch;
    const p = anim.twitchT / tw.duration;
    // 前半で一気に振れ、後半で少し反対側に返して収まる
    const wave = Math.sin(p * Math.PI * 2) * (1 - p);
    return wave * tw.amplitude * anim.twitchDir;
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

  // ---- アイコン（パスだけ作る） -----------------------------------------
  function heartPath(ctx, s) {
    ctx.beginPath();
    ctx.moveTo(0, s * 0.95);
    ctx.bezierCurveTo(-s * 1.05, s * 0.25, -s * 1.0, -s * 0.75, -s * 0.5, -s * 0.8);
    ctx.bezierCurveTo(-s * 0.15, -s * 0.85, 0, -s * 0.55, 0, -s * 0.4);
    ctx.bezierCurveTo(0, -s * 0.55, s * 0.15, -s * 0.85, s * 0.5, -s * 0.8);
    ctx.bezierCurveTo(s * 1.0, -s * 0.75, s * 1.05, s * 0.25, 0, s * 0.95);
    ctx.closePath();
  }

  function drawHeart(ctx, cx, cy, size, color) {
    ctx.save();
    ctx.translate(cx, cy);
    const k = heartScale();
    ctx.scale(k, k);
    heartPath(ctx, size / 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  // 肺の形を描く（塗り色だけ指定）
  function drawLungShape(ctx, s, size, color) {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * s * 0.15, -s * 0.35);
      ctx.bezierCurveTo(dir * s * 0.55, -s * 0.85, dir * s * 1.0, -s * 0.2, dir * s * 0.95, s * 0.55);
      ctx.bezierCurveTo(dir * s * 0.92, s * 0.95, dir * s * 0.35, s * 0.95, dir * s * 0.18, s * 0.7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.lineWidth = Math.max(2, size * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.95);
    ctx.lineTo(0, -s * 0.15);
    ctx.lineTo(-s * 0.3, s * 0.15);
    ctx.moveTo(0, -s * 0.15);
    ctx.lineTo(s * 0.3, s * 0.15);
    ctx.stroke();
  }

  // 肺：濃度に応じて下から黄色く染まる
  function drawLungs(ctx, cx, cy, size, color, tint, tintRatio) {
    const s = size / 2;
    ctx.save();
    ctx.translate(cx, cy);
    drawLungShape(ctx, s, size, color);

    if (tintRatio > 0) {
      // アイコンの上端〜下端（線の太さ分の余白込み）を基準に、下から tintRatio だけ切り抜く
      const top = -s * 1.05;
      const bottom = s * 1.0;
      const h = (bottom - top) * clamp01(tintRatio);
      ctx.save();
      ctx.beginPath();
      ctx.rect(-size, bottom - h, size * 2, h);
      ctx.clip();
      drawLungShape(ctx, s, size, tint);
      ctx.restore();
    }
    ctx.restore();
  }

  // ---- 横棒ゲージ（アイコン + バー） ----------------------------------
  function drawStatusRow(ctx, x, y, ratio, drawIcon, barColor) {
    const c = CONFIG.statusBar;
    const iconCx = x + c.iconSize / 2;
    const rowCy = y + c.iconSize / 2;
    drawIcon(ctx, iconCx, rowCy, c.iconSize);

    const bx = x + c.iconSize + c.gap;
    const by = rowCy - c.height / 2;

    roundRect(ctx, bx, by, c.width, c.height, c.radius);
    ctx.fillStyle = c.trackColor;
    ctx.fill();

    const w = c.width * clamp01(ratio);
    if (w > 0) {
      ctx.save();
      roundRect(ctx, bx, by, c.width, c.height, c.radius);
      ctx.clip();
      ctx.fillStyle = barColor;
      ctx.fillRect(bx, by, w, c.height);
      ctx.restore();
    }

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
    const angle = gaugeToAngle(gaugeValue) + twitchOffset();

    ctx.save();
    ctx.translate(px, py);
    // 根元を軸に回転（画面上方向へ持ち上がる向きを正とする）
    ctx.rotate(-deg2rad(angle));

    // 背景：端が丸い細長い水色の長方形
    const bgH = g.thickness + g.bgPadding * 2;
    roundRect(ctx, -g.bgPadding, -bgH / 2, g.length + g.bgPadding * 2, bgH, bgH / 2);
    ctx.fillStyle = g.bgColor;
    ctx.fill();

    // バー本体：空の部分はピンク、根元から値に応じて白がたまる
    ctx.fillStyle = g.emptyColor;
    ctx.fillRect(0, -g.thickness / 2, g.length, g.thickness);
    const fillLen = g.length * clamp01(gaugeValue / 100);
    if (fillLen > 0) {
      ctx.fillStyle = g.fillColor;
      ctx.fillRect(0, -g.thickness / 2, fillLen, g.thickness);
    }

    ctx.restore();
  }

  // ---- HUD 全体 ---------------------------------------------------------
  function draw(ctx, width, height, state, safe) {
    safe = safe || { top: 0, right: 0, bottom: 0, left: 0 };
    const m = CONFIG.margin;
    const c = CONFIG.statusBar;
    const x = safe.left + m;
    const y = safe.top + m;
    const conc = clamp01(state.concentration.value / state.concentration.max);

    // 左上：体力（鼓動するハート）
    drawStatusRow(ctx, x, y,
      state.health.value / state.health.max,
      (ctx, cx, cy, size) => drawHeart(ctx, cx, cy, size, CONFIG.health.iconColor),
      CONFIG.health.barColor);

    // 左上：酸素（濃度に応じて肺もバーも黄色く）
    const ox = CONFIG.oxygen;
    drawStatusRow(ctx, x, y + c.iconSize + c.rowGap,
      state.oxygen.value / state.oxygen.max,
      (ctx, cx, cy, size) => drawLungs(ctx, cx, cy, size, ox.iconColor, ox.tintColor, conc),
      mixColor(ox.barColor, ox.tintColor, conc));

    // 左下：角度ゲージ
    drawAngleGauge(ctx, height, state.gauge.value, safe);
  }

  window.Game.hud = { update, draw, gaugeToAngle, CONFIG };
})();
