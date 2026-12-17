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
      bgPadding: 9,       // 水色背景がバーより左右にはみ出す量（縦の長さは調整パネルの gaugeBgHeight）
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

      // 100 到達時：白くフラッシュして激しく震える
      // 根元に固定表示する土台（回転・振動しない）。中央にゲージの % を表示
      hub: {
        size: 52,              // 直径（px）。画像を使う場合もこの大きさの正方形に収める
        bgColor: '#10161d',
        borderColor: '#7fd8ff',
        borderWidth: 3,
        textColor: '#ffffff',
        fontSize: 15,
      },

      overflow: {
        duration: 0.9,    // 秒
        angleShake: 14,   // 角度の震え幅（度）
        posShake: 6,      // 位置の震え幅（px）
      },
    },

    flashColor: '#ffd21f',   // 黄色フラッシュ / 視界の滲みの色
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
    heartPhase: 0,      // 鼓動の位相（0〜1）。速さが変わっても途切れないよう積算する
    heartAmp: 1,        // 鼓動の大きさの倍率
    twitchTimer: 0,     // 次の振れまでの残り秒
    twitchT: -1,        // 振れの経過秒（-1 = 振れていない）
    twitchDir: 1,       // +1 上 / -1 下
    overflowT: -1,      // 100 到達演出の経過秒（-1 = なし）
  };
  // 100 到達時：体力とゲージは即座に減らさず、表示上は from から現在値へアニメーションで減らす
  const drop = { t: -1, health: 0, gauge: 0 };
  function triggerOverflow(fromHealth, fromGauge) {
    anim.overflowT = 0;
    if (fromHealth !== undefined) {
      drop.t = 0;
      drop.health = fromHealth;
      drop.gauge = fromGauge;
    }
  }
  // 表示用の値（減少アニメーション中は補間した値）
  function shownValue(key, actual) {
    if (drop.t < 0) return actual;
    const dur = window.Game.params.dropTime;
    if (dur <= 0) return actual;
    const p = clamp01(drop.t / dur);
    const e = 1 - Math.pow(1 - p, 3); // 最初速く、最後ゆっくり
    return lerp(drop[key], actual, e);
  }
  // ゲージが高いほど振れの間隔が短くなる（params.twitchFastest% まで）
  let twitchRate = 1;
  function nextTwitchDelay() {
    const t = CONFIG.angleGauge.twitch;
    return lerp(t.intervalMin, t.intervalMax, Math.random()) * twitchRate;
  }
  anim.twitchTimer = nextTwitchDelay();

  function update(dt, state) {
    const P = window.Game.params;
    anim.time += dt;
    if (drop.t >= 0) {
      drop.t += dt;
      if (drop.t >= P.dropTime) drop.t = -1;
    }

    // 体力が少ないほど、鼓動を速く大きく
    const danger = state ? 1 - clamp01(state.health.value / state.health.max) : 0;
    const bpm = lerp(CONFIG.heartbeat.bpm, P.heartBpmMax, danger);
    anim.heartPhase = (anim.heartPhase + dt * bpm / 60) % 1;
    anim.heartAmp = lerp(1, P.heartScaleMax, danger);

    // ゲージが高いほど振れの頻度を上げる
    const g = state ? clamp01(state.gauge.value / state.gauge.max) : 0;
    const newRate = lerp(1, P.twitchFastest / 100, g);
    if (newRate < twitchRate) anim.twitchTimer *= newRate / twitchRate; // 上がった時はすぐ反映
    twitchRate = newRate;

    if (anim.overflowT >= 0) {
      anim.overflowT += dt;
      if (anim.overflowT >= CONFIG.angleGauge.overflow.duration) anim.overflowT = -1;
    }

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
    const phase = anim.heartPhase;
    const pulse = (b) => {
      const d = (phase - b.at) / hb.width;
      return d >= 0 && d <= 1 ? Math.sin(d * Math.PI) * b.scale : 0;
    };
    return 1 + (pulse(hb.beat1) + pulse(hb.beat2)) * anim.heartAmp;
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
  function drawLungs(ctx, cx, cy, size, color, tint, tintRatio, breathing) {
    const s = size / 2;
    ctx.save();
    ctx.translate(cx, cy);
    if (breathing) {
      // タッチ中（回復中）は肺がふくらんだりしぼんだりする
      const k = 1 + 0.1 * (0.5 + 0.5 * Math.sin(anim.time * 9));
      ctx.scale(k, k);
    }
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
    const P = window.Game.params;
    // 大きさ・位置は調整パネル（ゲージの見た目）の値を使う
    const g = Object.assign({}, CONFIG.angleGauge, {
      length: P.gaugeLength,
      thickness: P.gaugeThickness,
      pivotOffsetX: P.gaugePivotX,
      pivotOffsetY: P.gaugePivotY,
    });
    const px = safe.left + CONFIG.margin + g.pivotOffsetX;
    const py = screenH - safe.bottom - CONFIG.margin - g.pivotOffsetY;
    let angle = gaugeToAngle(gaugeValue) + twitchOffset();
    let shakeX = 0, shakeY = 0, whiteAlpha = 0;
    if (anim.overflowT >= 0) {
      const o = g.overflow;
      const p = anim.overflowT / o.duration;
      const k = 1 - p;
      angle += (Math.random() * 2 - 1) * o.angleShake * k;
      shakeX = (Math.random() * 2 - 1) * o.posShake * k;
      shakeY = (Math.random() * 2 - 1) * o.posShake * k;
      whiteAlpha = Math.min(1, k * 1.4);
    }

    ctx.save();
    ctx.translate(px + shakeX, py + shakeY);
    // 根元を軸に回転（画面上方向へ持ち上がる向きを正とする）
    ctx.rotate(-deg2rad(angle));

    // 自作素材（assets/gauge/ に置いた画像）があればそれを使い、無ければ図形で描く
    const img = window.Game.assets ? window.Game.assets.gauge : {};
    const bgH = P.gaugeBgHeight;                                  // 背景（bg）の縦の長さ
    const bgX = -P.gaugeBgStart;                                  // 根元側へのはみ出し
    const bgW = g.length + P.gaugeBgStart + P.gaugeBgEnd;         // 先端側へのはみ出し込みの長さ
    const bgY = -bgH / 2 + P.gaugeBgOffsetY;                      // 上下のずらし（＋で下）
    const bgAngle = deg2rad(P.gaugeBgAngle);                      // 背景だけの傾き
    const withBgTransform = (draw) => {
      ctx.save();
      ctx.rotate(-bgAngle);
      draw();
      ctx.restore();
    };
    const barY = -g.thickness / 2;

    // 背景：端が丸い細長い水色の長方形
    withBgTransform(() => {
      if (img.bg) {
        ctx.drawImage(img.bg, bgX, bgY, bgW, bgH);
      } else {
        roundRect(ctx, bgX, bgY, bgW, bgH, bgH / 2);
        ctx.fillStyle = g.bgColor;
        ctx.fill();
      }
    });

    // バー本体：空の部分はピンク、根元から値に応じて白がたまる
    if (img.empty) {
      ctx.drawImage(img.empty, 0, barY, g.length, g.thickness);
    } else {
      ctx.fillStyle = g.emptyColor;
      ctx.fillRect(0, barY, g.length, g.thickness);
    }
    const fillLen = g.length * clamp01(gaugeValue / 100);
    if (fillLen > 0) {
      if (img.fill) {
        // 画像は引き伸ばさず、根元から fillLen の分だけ見せる
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, barY, fillLen, g.thickness);
        ctx.clip();
        ctx.drawImage(img.fill, 0, barY, g.length, g.thickness);
        ctx.restore();
      } else {
        ctx.fillStyle = g.fillColor;
        ctx.fillRect(0, barY, fillLen, g.thickness);
      }
    }

    // 100 到達時の白フラッシュ（背景ごと白く光る）
    if (whiteAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = whiteAlpha;
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 24 * whiteAlpha;
      ctx.rotate(-bgAngle);
      if (img.bg) {
        // 画像の形のまま白く光らせる
        ctx.drawImage(whiteSilhouette(img.bg), bgX, bgY, bgW, bgH);
      } else {
        roundRect(ctx, bgX, bgY, bgW, bgH, bgH / 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();

    drawGaugeHub(ctx, px, py, gaugeValue, img.base, whiteAlpha);
  }

  // 根元の土台：位置は固定（バーの回転・震えの影響を受けない）
  // 画像の不透明部分だけを白で塗った画像（白フラッシュ用。画像ごとに 1 回だけ作る）
  const silhouettes = new WeakMap();
  function whiteSilhouette(image) {
    let c = silhouettes.get(image);
    if (!c) {
      c = document.createElement('canvas');
      c.width = image.width;
      c.height = image.height;
      const x = c.getContext('2d');
      x.drawImage(image, 0, 0);
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = '#ffffff';
      x.fillRect(0, 0, c.width, c.height);
      silhouettes.set(image, c);
    }
    return c;
  }

  function drawGaugeHub(ctx, px, py, gaugeValue, image, whiteAlpha) {
    const P = window.Game.params;
    const h = Object.assign({}, CONFIG.angleGauge.hub, { size: P.hubSize, fontSize: P.hubFontSize });
    px += P.hubOffsetX;  // ＋で右
    py += P.hubOffsetY;  // ＋で下
    const r = h.size / 2;
    if (image) {
      // 縦横比を保ったまま size × size に収める
      const k = Math.min(h.size / image.width, h.size / image.height);
      const w = image.width * k, hh = image.height * k;
      ctx.drawImage(image, px - w / 2, py - hh / 2, w, hh);
      if (whiteAlpha > 0) {
        ctx.save();
        ctx.globalAlpha = whiteAlpha;
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 24 * whiteAlpha;
        ctx.drawImage(whiteSilhouette(image), px - w / 2, py - hh / 2, w, hh);
        ctx.restore();
      }
    } else {
      ctx.beginPath();
      ctx.arc(px, py, r - h.borderWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = h.bgColor;
      ctx.fill();
      ctx.lineWidth = h.borderWidth;
      ctx.strokeStyle = h.borderColor;
      ctx.stroke();
    }
    const pct = Math.floor(clamp01(gaugeValue / 100) * 100);
    ctx.save();
    ctx.font = `700 ${h.fontSize}px system-ui, -apple-system, "Hiragino Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    const tx = px + P.pctOffsetX, ty = py + 1 + P.pctOffsetY;
    ctx.strokeText(`${pct}%`, tx, ty);
    ctx.fillStyle = h.textColor;
    ctx.fillText(`${pct}%`, tx, ty);
    ctx.restore();
  }

  // ---- 背景・視界 -------------------------------------------------------
  // 背景：黒。黄色フラッシュの濃さ（0〜1）だけ黄色に近づく
  function drawBackground(ctx, w, h, flash) {
    ctx.fillStyle = mixColor('#000000', CONFIG.flashColor, flash);
    ctx.fillRect(0, 0, w, h);
  }

  // 視界の滲み：濃度が上がるほど外側から黄色が内側へ広がる
  function drawVignette(ctx, w, h, conc, maxAlpha) {
    if (conc <= 0 || maxAlpha <= 0) return;
    const cx = w / 2, cy = h / 2;
    const R = Math.hypot(w, h) / 2;
    const inner = R * lerp(0.95, 0.15, conc);
    const [r, g, b] = hexToRgb(CONFIG.flashColor);
    const a = maxAlpha * Math.min(1, conc * 1.3);
    const grad = ctx.createRadialGradient(cx, cy, inner, cx, cy, R);
    grad.addColorStop(0, `rgba(${r},${g},${b},0)`);
    grad.addColorStop(0.6, `rgba(${r},${g},${b},${a * 0.6})`);
    grad.addColorStop(1, `rgba(${r},${g},${b},${a})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function drawText(ctx, text, x, y, size, align, weight) {
    ctx.save();
    ctx.font = `${weight || 700} ${size}px system-ui, -apple-system, "Hiragino Sans", sans-serif`;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size / 6);
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawOverlay(ctx, w, h, state, safe) {
    // 経過時間（右上、「調整」ボタンの下）
    drawText(ctx, formatTime(state.elapsed), w - safe.right - CONFIG.margin, safe.top + 12 + 44 + 22, 20, 'right', 700);

    if (state.paused && !state.gameOver) {
      drawText(ctx, '一時停止中', w / 2, h / 2, 26, 'center', 700);
    }

    if (state.gameOver) {
      const t = Math.min(1, state.gameOverT / 0.6);
      ctx.fillStyle = `rgba(0,0,0,${0.7 * t})`;
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.globalAlpha = t;
      drawText(ctx, 'GAME OVER', w / 2, h / 2 - 34, 44, 'center', 800);
      drawText(ctx, `記録 ${formatTime(state.elapsed)}`, w / 2, h / 2 + 18, 22, 'center', 700);
      if (state.gameOverT > 0.8) {
        drawText(ctx, 'タップでリスタート', w / 2, h / 2 + 62, 16, 'center', 500);
      }
      ctx.restore();
    }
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
      shownValue('health', state.health.value) / state.health.max,
      (ctx, cx, cy, size) => drawHeart(ctx, cx, cy, size, CONFIG.health.iconColor),
      CONFIG.health.barColor);

    // 左上：酸素（濃度に応じて肺もバーも黄色く）
    const ox = CONFIG.oxygen;
    drawStatusRow(ctx, x, y + c.iconSize + c.rowGap,
      state.oxygen.value / state.oxygen.max,
      (ctx, cx, cy, size) => drawLungs(ctx, cx, cy, size, ox.iconColor, ox.tintColor, conc, state.recovering),
      mixColor(ox.barColor, ox.tintColor, conc));

    // 左下：角度ゲージ
    drawAngleGauge(ctx, height, shownValue('gauge', state.gauge.value), safe);

    drawOverlay(ctx, width, height, state, safe);
  }

  window.Game.hud = { update, draw, drawBackground, drawVignette, triggerOverflow, gaugeToAngle, CONFIG };
})();
