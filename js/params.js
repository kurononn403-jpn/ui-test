// 調整用パラメータ。画面右上の「調整」パネルから変更でき、端末に保存される。
(function () {
  'use strict';

  // [キー, ラベル, 初期値, 最小, 最大, 刻み]（刻みが 'toggle' のものはオン/オフ。1 = オン、0 = オフ）
  const GROUPS = [
    { title: '酸素', items: [
      ['o2Drain',      '酸素の減少（/秒）',                5,   0, 30,  0.5],
      ['o2Recover',    'タッチ中の酸素回復（/秒）',        20,  0, 100, 1],
      ['hpDrainNoO2',  '酸素0の時の体力減少（/秒）',       8,   0, 50,  0.5],
    ]},
    { title: '黄色フラッシュ', items: [
      ['flashEnabled',       '黄色フラッシュを起こす',      1,   0, 1,   'toggle'],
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
    { title: 'ゲージの見た目（位置は＋で右・下）', items: [
      ['gaugePivotX',    'ゲージ全体の位置・横（px）',          40,  0,   300, 1],
      ['gaugePivotY',    'ゲージ全体の位置・縦（px、＋で上）',  40,  0,   300, 1],
      ['gaugeLength',    'バーの長さ（px）',                    140, 30,  400, 1],
      ['gaugeThickness', 'バーの太さ（px）',                    8,   1,   60,  1],
      ['gaugeBgHeight',  '背景（bg）の縦の長さ（px）',          40,  8,   160, 1],
      ['gaugeBgStart',   '背景の根元側へのはみ出し（px）',      9,   -80, 120, 1],
      ['gaugeBgEnd',     '背景の先端側へのはみ出し（px）',      9,   -80, 120, 1],
      ['gaugeBgOffsetY', '背景の上下ずらし（px）',              0,   -60, 60,  1],
      ['gaugeBgAngle',   '背景の傾き（度）',                    0,   -30, 30,  0.5],
      ['hubSize',        '土台（base）の大きさ（px）',          52,  10,  200, 1],
      ['hubOffsetX',     '土台の位置・横（px）',                0,   -100, 100, 1],
      ['hubOffsetY',     '土台の位置・縦（px）',                0,   -100, 100, 1],
      ['hubFontSize',    '%の文字の大きさ（px）',               15,  6,   60,  1],
      ['pctOffsetX',     '%の文字の位置・横（px）',             0,   -100, 100, 1],
      ['pctOffsetY',     '%の文字の位置・縦（px）',             0,   -100, 100, 1],
    ]},
    { title: '演出', items: [
      ['dropTime',       '100到達時に体力・ゲージが減る時間（秒）', 0.8, 0, 3, 0.1],
      ['heartBpmMax',    '体力0付近の鼓動の速さ（回/分）',     170, 72, 300, 1],
      ['heartScaleMax',  '体力0付近の鼓動の大きさ（倍）',      2,   1,  4,   0.1],
      ['twitchFastest',  'ゲージ100の時の振れ間隔（%）',       15,  2,  100, 1],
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
