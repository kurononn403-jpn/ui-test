// 調整用パラメータ。画面右上の「調整」パネルから変更でき、端末に保存される。
(function () {
  'use strict';

  // [キー, ラベル, 初期値, 最小, 最大, 刻み]
  const GROUPS = [
    { title: '酸素', items: [
      ['o2Drain',      '酸素の減少（/秒）',                5,   0, 30,  0.5],
      ['o2Recover',    'タッチ中の酸素回復（/秒）',        20,  0, 100, 1],
      ['hpDrainNoO2',  '酸素0の時の体力減少（/秒）',       8,   0, 50,  0.5],
    ]},
    { title: '黄色フラッシュ', items: [
      ['flashIntervalStart', '間隔・開始時（秒）',          10,  1, 30,  0.5],
      ['flashIntervalMin',   '間隔・最短（秒）',            2.5, 0.5, 15, 0.5],
      ['flashIntervalDecay', '1分ごとの間隔の短縮（秒）',   2,   0, 10,  0.1],
      ['flashRandom',        '間隔のばらつき（±%）',        25,  0, 80,  1],
      ['flashFade',          '黒に戻るまで（秒）',          3,   0.3, 10, 0.1],
      ['flashThreshold',     '「濃い」とみなす黄色（%）',   35,  0, 100, 1],
    ]},
    { title: '肺の濃度', items: [
      ['concUp',      '濃い時に回復: 濃度増加（/秒・黄色100%時）', 40, 0, 150, 1],
      ['concDown',    '薄い時に回復: 濃度減少（/秒）',             4,  0, 30,  0.5],
      ['concHeal',    '濃度0〜20: 体力回復（/秒）',                2,  0, 20,  0.5],
      ['concDmgMin',  '濃度50: 体力減少（/秒）',                   1,  0, 30,  0.5],
      ['concDmgMax',  '濃度100: 体力減少（/秒）',                  12, 0, 50,  0.5],
      ['vignetteMax', '視界の滲みの最大濃さ（%）',                 85, 0, 100, 1],
    ]},
    { title: '左下のゲージ', items: [
      ['gaugeUp',       '濃い時に回復: ゲージ増加（/秒・黄色100%時）', 35, 0, 150, 1],
      ['gaugeLowHpMin', '体力半分: ゲージ増加（/秒）',                 1,  0, 30,  0.5],
      ['gaugeLowHpMax', '体力0付近: ゲージ増加（/秒）',                8,  0, 50,  0.5],
      ['gaugeBaseStep', '100到達ごとの初期値の増加',                   10, 0, 50,  1],
      ['gaugeBaseMax',  '初期値の上限',                                90, 0, 99,  1],
    ]},
    { title: '演出', items: [
      ['heartBpmMax',    '体力0付近の鼓動の速さ（回/分）',     170, 72, 300, 1],
      ['heartScaleMax',  '体力0付近の鼓動の大きさ（倍）',      2,   1,  4,   0.1],
      ['twitchFastest',  'ゲージ100の時の振れ間隔（%）',       15,  2,  100, 1],
      ['damageFlashMax', 'ダメージ点滅の濃さ（%）',            35,  0,  100, 1],
      ['damageFlashHz',  'ダメージ点滅の速さ（回/秒）',        10,  1,  30,  0.5],
      ['sfxVolume',      '効果音の音量（%）',                  80,  0,  100, 1],
    ]},
  ];

  const STORAGE_KEY = 'hud-test-params-v1';
  const defaults = {};
  GROUPS.forEach((g) => g.items.forEach(([k, , d]) => { defaults[k] = d; }));

  const params = Object.assign({}, defaults);
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    for (const k in saved) if (k in defaults && typeof saved[k] === 'number') params[k] = saved[k];
  } catch (e) { /* 保存領域が使えない環境では初期値のまま */ }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(params)); } catch (e) { /* 無視 */ }
  }
  function resetAll() {
    Object.assign(params, defaults);
    save();
  }

  window.Game.params = params;
  window.Game.paramGroups = GROUPS;
  window.Game.saveParams = save;
  window.Game.resetParams = resetAll;
})();
