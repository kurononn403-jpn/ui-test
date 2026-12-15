// 入力処理（タッチ / マウス / ペンを Pointer Events で統一して扱う）。
// PC での確認用に、スペースキー長押しもタッチ扱いにする。
(function () {
  'use strict';

  const input = {
    // 現在押されているポインタ（マルチタッチ対応）: id -> { x, y, startX, startY }
    pointers: new Map(),
    keyHeld: false,
    // 前フレームから溜まったイベント（down / move / up）
    _events: [],

    isPressed() { return this.pointers.size > 0 || this.keyHeld; },

    consumeEvents() {
      const ev = this._events;
      this._events = [];
      return ev;
    },

    attach(canvas) {
      const toLocal = (e) => {
        const r = canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      };

      canvas.addEventListener('pointerdown', (e) => {
        const p = toLocal(e);
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 無視 */ }
        this.pointers.set(e.pointerId, { x: p.x, y: p.y, startX: p.x, startY: p.y });
        this._events.push({ type: 'down', id: e.pointerId, x: p.x, y: p.y });
        e.preventDefault();
      });

      canvas.addEventListener('pointermove', (e) => {
        const ptr = this.pointers.get(e.pointerId);
        if (!ptr) return;
        const p = toLocal(e);
        ptr.x = p.x;
        ptr.y = p.y;
        this._events.push({ type: 'move', id: e.pointerId, x: p.x, y: p.y });
        e.preventDefault();
      });

      const end = (e) => {
        const p = toLocal(e);
        this.pointers.delete(e.pointerId);
        this._events.push({ type: 'up', id: e.pointerId, x: p.x, y: p.y });
      };
      canvas.addEventListener('pointerup', end);
      canvas.addEventListener('pointercancel', end);
      canvas.addEventListener('lostpointercapture', (e) => this.pointers.delete(e.pointerId));

      window.addEventListener('keydown', (e) => {
        if (e.code !== 'Space' || e.target.closest && e.target.closest('#panel')) return;
        if (!this.keyHeld) this._events.push({ type: 'down', id: 'key' });
        this.keyHeld = true;
        e.preventDefault();
      });
      window.addEventListener('keyup', (e) => {
        if (e.code === 'Space') this.keyHeld = false;
      });
      // 画面が隠れたら押しっぱなしを解除
      window.addEventListener('blur', () => { this.pointers.clear(); this.keyHeld = false; });

      // 長押しメニューを出さない
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    },
  };

  window.Game.input = input;
})();
