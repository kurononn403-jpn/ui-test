// 自作素材の読み込み。ファイルが無ければ何もしない（図形描画 / 無音のまま）。
//
//  左下のゲージの画像  assets/gauge/bg.png    … 背景（水色の部分）
//                      assets/gauge/empty.png … ゲージの空の部分（ピンクの部分）
//                      assets/gauge/fill.png  … ゲージがたまった部分（白の部分）
//                      assets/gauge/base.png  … 根元に固定表示する土台（中央に % を表示）
//    → 1 枚だけ置けばその部分だけ差し替わる。横長の画像を想定（根元が左、先端が右）。
//
//  黄色フラッシュの効果音  assets/sounds/flash/ に音声ファイルを置き、
//                          assets/sounds/flash/list.json にファイル名を並べる。
//                          （tools/update_sound_list.py で自動生成できる）
//    → 鳴るたびにランダムで 1 つ選ばれる。リストが空なら無音。
(function () {
  'use strict';

  const G = window.Game;

  // ---- ゲージ画像 ----
  const gauge = {};
  ['bg', 'empty', 'fill', 'base'].forEach((name) => {
    const img = new Image();
    img.onload = () => { gauge[name] = img; };
    img.onerror = () => { /* 無ければ図形で描く */ };
    img.src = `assets/gauge/${name}.png`;
  });

  // ---- 効果音 ----
  const AC = window.AudioContext || window.webkitAudioContext;
  let actx = null;
  const flashBuffers = [];
  let lastIndex = -1;

  function getContext() {
    if (!actx && AC) {
      try { actx = new AC(); } catch (e) { actx = null; }
    }
    return actx;
  }

  async function loadFlashSounds() {
    const base = 'assets/sounds/flash/';
    let list = [];
    try {
      const res = await fetch(base + 'list.json', { cache: 'no-cache' });
      if (res.ok) list = await res.json();
    } catch (e) { return; }
    if (!Array.isArray(list) || !list.length) return;
    const ctx = getContext();
    if (!ctx) return;
    for (const file of list) {
      if (typeof file !== 'string') continue;
      try {
        const res = await fetch(base + encodeURIComponent(file));
        if (!res.ok) continue;
        const data = await res.arrayBuffer();
        const buf = await new Promise((ok, ng) => ctx.decodeAudioData(data, ok, ng));
        flashBuffers.push(buf);
      } catch (e) { /* 読めないファイルは飛ばす */ }
    }
  }

  const sound = {
    // 最初のタッチ / キー入力で呼ぶ（それまでブラウザは音を鳴らせない）
    unlock() {
      const ctx = getContext();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    playFlash() {
      if (!flashBuffers.length || !actx || actx.state !== 'running') return;
      const vol = (G.params.sfxVolume ?? 80) / 100;
      if (vol <= 0) return;
      // 同じ音が続かないように選ぶ
      let i = Math.floor(Math.random() * flashBuffers.length);
      if (flashBuffers.length > 1 && i === lastIndex) i = (i + 1) % flashBuffers.length;
      lastIndex = i;
      const src = actx.createBufferSource();
      const gain = actx.createGain();
      src.buffer = flashBuffers[i];
      gain.gain.value = vol;
      src.connect(gain).connect(actx.destination);
      src.start();
    },
    get flashCount() { return flashBuffers.length; },
  };

  loadFlashSounds();

  G.assets = { gauge };
  G.sound = sound;
})();
