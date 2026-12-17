// ゲーム全体の状態。HUD はここの値を読むだけ。
(function () {
  'use strict';

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  const state = {
    health:  { value: 100, max: 100 }, // 体力
    oxygen:  { value: 100, max: 100 }, // 酸素
    gauge:   { value: 0,   max: 100 }, // 左下の角度ゲージ（0〜100）
    concentration: { value: 0, max: 100 }, // 濃度（専用表示なし。肺・酸素バー・視界の黄色さに反映）

    flash: 0,          // 背景の黄色の濃さ（0〜1）
    nextFlash: 0,      // 次の黄色フラッシュまでの秒数
    gaugeBase: 0,      // ゲージが 100 になった後に戻る初期値（10, 20, 30…）
    overflowCount: 0,  // ゲージが 100 になった回数
    elapsed: 0,        // 経過時間（秒）
    recovering: false, // タッチして酸素を回復中か
    o2Damage: false,   // 酸素切れで体力が減っているか（赤い点滅）
    concDamage: 0,     // 濃度で体力が減っている強さ 0〜1（黄色い点滅）
    paused: false,
    gameOver: false,
    gameOverT: 0,      // ゲーム終了からの経過秒

    // 値を安全に設定するためのヘルパー（範囲外は丸める）
    setHealth(v) { this.health.value = clamp(v, 0, this.health.max); },
    setOxygen(v) { this.oxygen.value = clamp(v, 0, this.oxygen.max); },
    setGauge(v)  { this.gauge.value  = clamp(v, 0, this.gauge.max); },
    setConcentration(v) { this.concentration.value = clamp(v, 0, this.concentration.max); },
    setFlash(v)  { this.flash = clamp(v, 0, 1); },

    reset() {
      this.health.value = this.health.max;
      this.oxygen.value = this.oxygen.max;
      this.gauge.value = 0;
      this.concentration.value = 0;
      this.flash = 0;
      this.gaugeBase = 0;
      this.overflowCount = 0;
      this.elapsed = 0;
      this.recovering = false;
      this.o2Damage = false;
      this.concDamage = 0;
      this.gameOver = false;
      this.gameOverT = 0;
    },
  };

  window.Game = window.Game || {};
  window.Game.state = state;
  window.Game.clamp = clamp;
})();
