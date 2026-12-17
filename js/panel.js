// 右上の「調整」パネル：テスト用スライダー（現在値を直接変更）とパラメータ調整。
(function () {
  'use strict';

  const G = window.Game;
  const { state, params, paramGroups } = G;

  // テスト用スライダー：[キー, ラベル, 取得, 設定]
  const TESTS = [
    ['health',  '体力',         () => state.health.value,        (v) => state.setHealth(v)],
    ['oxygen',  '酸素',         () => state.oxygen.value,        (v) => state.setOxygen(v)],
    ['conc',    '肺の濃度',     () => state.concentration.value, (v) => state.setConcentration(v)],
    ['gauge',   '左下のゲージ', () => state.gauge.value,         (v) => state.setGauge(v)],
    ['flash',   '背景の黄色（%）', () => state.flash * 100,       (v) => state.setFlash(v / 100)],
  ];

  const fmt = (v, step) => {
    const d = step < 1 ? (String(step).split('.')[1] || '').length : 0;
    return Number(v).toFixed(d);
  };

  const row = (id, label, min, max, step, value) => `
    <label class="row" for="${id}">
      <span class="name">${label}</span><output id="${id}-out">${fmt(value, step)}</output>
      <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}">
    </label>`;

  const panel = document.getElementById('panel');
  const toggle = document.getElementById('panel-toggle');

  panel.innerHTML = `
    <div class="bar">
      <button type="button" id="btn-pause">一時停止</button>
      <button type="button" id="btn-restart">リスタート</button>
      <button type="button" id="btn-flash">フラッシュ</button>
      <button type="button" id="btn-sound">効果音テスト</button>
      <button type="button" id="btn-close" aria-label="閉じる">閉じる</button>
    </div>
    <div class="status" id="status"></div>
    <h2>テスト（現在値を直接変更）</h2>
    ${TESTS.map(([k, label]) => row('t-' + k, label, 0, 100, 1, 0)).join('')}
    ${paramGroups.map((g) => `
      <h2>${g.title}</h2>
      ${g.items.map(([k, label, , min, max, step]) => step === 'toggle'
        ? `<label class="row toggle" for="p-${k}"><span class="name">${label}</span><input type="checkbox" id="p-${k}"${params[k] ? ' checked' : ''}></label>`
        : row('p-' + k, label, min, max, step, params[k])).join('')}
    `).join('')}
    <div class="bar">
      <button type="button" id="btn-copy">調整値をコピー</button>
      <button type="button" id="btn-reset">パラメータを初期値に戻す</button>
    </div>
    <textarea id="copy-box" readonly hidden></textarea>
    <p class="hint">スライダーの値はこの端末に保存されます。他の端末でも同じにしたい時は「調整値をコピー」して Claude に貼り付けてください。</p>
  `;

  // ---- テスト用スライダー ----
  const dragging = new Set();
  const testEls = TESTS.map(([k, , get, set]) => {
    const input = document.getElementById('t-' + k);
    const out = document.getElementById('t-' + k + '-out');
    input.addEventListener('input', () => { set(Number(input.value)); out.textContent = input.value; });
    const start = () => dragging.add(input);
    const stop = () => dragging.delete(input);
    input.addEventListener('pointerdown', start);
    input.addEventListener('pointerup', stop);
    input.addEventListener('pointercancel', stop);
    input.addEventListener('change', stop);
    input.addEventListener('blur', stop);
    return { input, out, get };
  });

  // ---- パラメータスライダー ----
  const paramEls = [];
  paramGroups.forEach((g) => g.items.forEach(([k, , , , , step]) => {
    const input = document.getElementById('p-' + k);
    if (step === 'toggle') {
      input.addEventListener('change', () => { params[k] = input.checked ? 1 : 0; G.saveParams(); });
      paramEls.push({ k, input, toggle: true });
      return;
    }
    const out = document.getElementById('p-' + k + '-out');
    input.addEventListener('input', () => {
      params[k] = Number(input.value);
      out.textContent = fmt(input.value, step);
      G.saveParams();
    });
    paramEls.push({ k, input, out, step });
  }));

  // ---- ボタン ----
  const btnPause = document.getElementById('btn-pause');
  btnPause.addEventListener('click', () => { state.paused = !state.paused; });
  document.getElementById('btn-restart').addEventListener('click', () => G.game.restart());
  document.getElementById('btn-flash').addEventListener('click', () => G.game.triggerFlash());
  document.getElementById('btn-sound').addEventListener('click', () => {
    G.sound.unlock();
    // resume は少し遅れて反映されることがあるので、わずかに待って鳴らす
    setTimeout(() => G.sound.playFlash(), 60);
  });
  // 調整値を JSON でコピー（コピーできない環境では下の欄に表示して手動でコピー）
  const copyBox = document.getElementById('copy-box');
  const btnCopy = document.getElementById('btn-copy');
  btnCopy.addEventListener('click', async () => {
    const text = JSON.stringify(params);
    copyBox.value = text;
    copyBox.hidden = false;
    copyBox.select();
    try {
      await navigator.clipboard.writeText(text);
      btnCopy.textContent = 'コピーしました';
    } catch (e) {
      btnCopy.textContent = '下の欄からコピーしてください';
    }
    setTimeout(() => { btnCopy.textContent = '調整値をコピー'; }, 2500);
  });

  document.getElementById('btn-reset').addEventListener('click', () => {
    G.resetParams();
    paramEls.forEach(({ k, input, out, step, toggle }) => {
      if (toggle) { input.checked = !!params[k]; return; }
      input.value = params[k];
      out.textContent = fmt(params[k], step);
    });
  });

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.addEventListener('click', () => setOpen(panel.hidden));
  document.getElementById('btn-close').addEventListener('click', () => setOpen(false));
  setOpen(false);

  // ---- 表示の更新（約 10 回/秒） ----
  const statusEl = document.getElementById('status');
  let acc = 0;
  function update(dt) {
    acc += dt;
    if (panel.hidden || acc < 0.1) return;
    acc = 0;
    btnPause.textContent = state.paused ? '再開' : '一時停止';
    testEls.forEach(({ input, out, get }) => {
      if (dragging.has(input)) return;
      const v = Math.round(get());
      input.value = v;
      out.textContent = v;
    });
    const hpRate = G.game.concentrationHpRate(state.concentration.value);
    statusEl.textContent =
      `経過 ${state.elapsed.toFixed(1)}秒 / 次のフラッシュまで ${Math.max(0, state.nextFlash).toFixed(1)}秒` +
      ` / 現在の間隔 ${G.game.currentFlashInterval().toFixed(1)}秒\n` +
      `ゲージ初期値 ${state.gaugeBase} / 100到達 ${state.overflowCount}回` +
      ` / 濃度による体力 ${hpRate >= 0 ? '+' : ''}${hpRate.toFixed(1)}/秒\n` +
      `効果音 ${G.sound.flashCount}件（音声: ${G.sound.state}） / ゲージ画像 ${['bg', 'empty', 'fill', 'base'].filter((k) => G.assets.gauge[k]).join('・') || 'なし'}`;
  }

  G.panel = { update };
})();
