// ゲームのルール（酸素・体力・濃度・ゲージ・黄色フラッシュ）。
(function () {
  'use strict';

  const { state, params: P, input } = window.Game;
  const lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));

  // 次の黄色フラッシュまでの秒数。時間が経つほど短くなる。
  function currentFlashInterval() {
    const minutes = state.elapsed / 60;
    return Math.max(P.flashIntervalMin, P.flashIntervalStart - P.flashIntervalDecay * minutes);
  }
  function rollFlashDelay() {
    const r = P.flashRandom / 100;
    return Math.max(0.2, currentFlashInterval() * (1 + (Math.random() * 2 - 1) * r));
  }

  function triggerFlash() {
    state.flash = 1;
    if (window.Game.sound) window.Game.sound.playFlash();
    state.nextFlash = rollFlashDelay();
  }

  function restart() {
    state.reset();
    state.paused = false;
    state.nextFlash = rollFlashDelay();
  }

  // ゲージが 100 に達した：体力半減、初期値を段階的に上げて戻す
  function gaugeOverflow() {
    state.setHealth(state.health.value / 2);
    state.overflowCount += 1;
    state.gaugeBase = Math.min(P.gaugeBaseMax, state.gaugeBase + P.gaugeBaseStep);
    state.setGauge(state.gaugeBase);
    window.Game.hud.triggerOverflow();
  }

  // 濃度による体力の変化（/秒）
  function concentrationHpRate(c) {
    if (c < 20) return P.concHeal;
    if (c <= 50) return 0;
    return -lerp(P.concDmgMin, P.concDmgMax, (c - 50) / 50);
  }

  function update(dt, events) {
    if (state.gameOver) {
      state.gameOverT += dt;
      // 終了直後の誤タップを避けて、少し待ってからタップでリスタート
      if (state.gameOverT > 0.8 && events.some((e) => e.type === 'down')) restart();
      return;
    }
    if (state.paused) { state.recovering = false; return; }

    state.elapsed += dt;

    // 黄色フラッシュ：発生 → 徐々に黒へ
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt / P.flashFade);
    state.nextFlash -= dt;
    if (state.nextFlash <= 0) triggerFlash();

    const pressed = input.isPressed();
    state.recovering = pressed;
    let hpRate = 0;

    // 酸素：何もしないと減る / タッチ中は回復
    if (pressed) {
      state.setOxygen(state.oxygen.value + P.o2Recover * dt);
      const dense = state.flash > 0 && state.flash >= P.flashThreshold / 100;
      if (dense) {
        // 黄色が濃い時に回復しようとすると、濃度とゲージが上がる
        state.setConcentration(state.concentration.value + P.concUp * state.flash * dt);
        state.setGauge(state.gauge.value + P.gaugeUp * state.flash * dt);
      } else {
        state.setConcentration(state.concentration.value - P.concDown * dt);
      }
    } else {
      state.setOxygen(state.oxygen.value - P.o2Drain * dt);
    }
    state.o2Damage = state.oxygen.value <= 0 && P.hpDrainNoO2 > 0;
    if (state.o2Damage) hpRate -= P.hpDrainNoO2;

    // 濃度による体力変化（ダメージ中は濃度 50→100 で点滅の強さ 0.4→1）
    const concRate = concentrationHpRate(state.concentration.value);
    hpRate += concRate;
    state.concDamage = concRate < 0 ? lerp(0.4, 1, (state.concentration.value - 50) / 50) : 0;

    // 体力が半分を切ると、ゲージが時間で増える（少ないほど速い）
    const half = state.health.max / 2;
    if (state.health.value < half) {
      const t = 1 - state.health.value / half;
      state.setGauge(state.gauge.value + lerp(P.gaugeLowHpMin, P.gaugeLowHpMax, t) * dt);
    }

    state.setHealth(state.health.value + hpRate * dt);

    if (state.gauge.value >= state.gauge.max) gaugeOverflow();

    if (state.health.value <= 0) {
      state.gameOver = true;
      state.o2Damage = false;
      state.concDamage = 0;
      state.gameOverT = 0;
      state.recovering = false;
    }
  }

  window.Game.game = { update, restart, triggerFlash, currentFlashInterval, concentrationHpRate };
})();
