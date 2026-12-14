// 入力処理（タッチ / マウス / ペンを Pointer Events で統一して扱う）。
// 現時点ではイベントを記録するだけで、ゲームには何も反映しない。
// 今後タッチ操作を追加するときは、main.js の update() で
// Game.input.pointers や Game.input.consumeEvents() を使う。
(function () {
  'use strict';

  const input = {
    // 現在押されているポインタ（マルチタッチ対応）: id -> { x, y, startX, startY }
    pointers: new Map(),
    // 前フレームから溜まったイベント（down / move / up）
    _events: [],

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
        canvas.setPointerCapture(e.pointerId);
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

      // 長押しメニューを出さない
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    },
  };

  window.Game.input = input;
})();
