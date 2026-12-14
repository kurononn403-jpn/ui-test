// ゲーム全体の状態。HUD はここの値を読むだけ。
(function () {
  'use strict';

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  const state = {
    health:  { value: 100, max: 100 }, // 体力
    oxygen:  { value: 100, max: 100 }, // 酸素
    gauge:   { value: 0,   max: 100 }, // 左下の角度ゲージ（0〜100、初期 0）
    concentration: { value: 0, max: 100 }, // 濃度ゲージ（0〜100、初期 0）。専用の表示はなく、肺と酸素バーの黄色さに反映

    // 値を安全に設定するためのヘルパー（範囲外は丸める）
    setHealth(v) { this.health.value = clamp(v, 0, this.health.max); },
    setOxygen(v) { this.oxygen.value = clamp(v, 0, this.oxygen.max); },
    setGauge(v)  { this.gauge.value  = clamp(v, 0, this.gauge.max); },
    setConcentration(v) { this.concentration.value = clamp(v, 0, this.concentration.max); },
  };

  window.Game = window.Game || {};
  window.Game.state = state;
  window.Game.clamp = clamp;
})();
