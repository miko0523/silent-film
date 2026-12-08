// 画风：火柴人喜剧。通用的纸面背景和小道具，任何火柴人片子都能用。
// 每个函数第一个参数是放映机给的 kit：{ g, rc, W, H, o, tick, rand }。
SilentFilm.registerStyle('stickman', {
  GROUND_Y: 455,

  paper(k) {
    const { g, rc, W, H, o } = k;
    g.fillStyle = '#eae2d2'; g.fillRect(0, 0, W, H);
    rc.rectangle(0, 0, W, H, o({ fill: '#ddd4c2', fillStyle: 'hachure', hachureGap: 26, stroke: 'none', fillWeight: 0.5 }));
    rc.line(30, 455, W - 30, 455, o({ strokeWidth: 3.5 }));
  },

  bowlerHat(k, x, y, rot = 0) {
    const { g, rc, o } = k;
    g.save(); g.translate(x, y); g.rotate(rot);
    rc.line(-34, 0, 34, 0, o({ strokeWidth: 3.5 }));
    rc.arc(0, 0, 44, 38, Math.PI, Math.PI * 2, true, o({ fill: '#221d18', fillStyle: 'hachure', hachureGap: 3, strokeWidth: 2.8 }));
    g.restore();
  },

  // 火柴人的头：mood = smile | o | none；dots 是脸上的泥点 [[dx,dy,r]]
  head(k, x, y, { r = 54, eyes = 'dot', mood = 'smile', dots = [], look = 0 } = {}) {
    const { rc, o } = k;
    rc.circle(x, y, r, o({ fill: '#faf5ea', fillStyle: 'solid' }));
    for (const [dx, dy, rr] of dots) rc.circle(x + dx, y + dy, rr, o({ fill: '#4b4034', fillStyle: 'solid', stroke: 'none' }));
    const er = eyes === 'wide' ? 7 : 5;
    rc.circle(x - 8 + look, y - 4, er, o({ fill: '#1a1612', fillStyle: 'solid' }));
    rc.circle(x + 12 + look, y - 4, er, o({ fill: '#1a1612', fillStyle: 'solid' }));
    if (mood === 'smile') rc.curve([[x - 4, y + 10], [x + 6, y + 17], [x + 16, y + 8]], o({ strokeWidth: 2.5 }));
    if (mood === 'o') rc.circle(x + 4, y + 12, 7, o({ fill: '#1a1612', fillStyle: 'solid' }));
  },

  mudPuddle(k, x, y, w, h, gap = 5) {
    k.rc.ellipse(x, y, w, h, k.o({ fill: '#574c3f', fillStyle: 'cross-hatch', hachureGap: gap, strokeWidth: 3 }));
  },

  say(k, text, x, y, size = 26) {
    const { g } = k;
    g.fillStyle = '#241f1a'; g.font = `bold ${size}px ${SilentFilm.FONT_SERIF}`;
    g.fillText(text, x, y);
  }
});

// ---------- 火柴人元件库 ----------
// 剧本里写 { el: 'cat', pose: 'walk', from: [100, 455], to: [600, 455] } 就能用，不用自己画。
// 形状在 styles/parts.js，这里定颜色、线条和尺寸。
(function () {
  const P = SilentFilm.parts;
  const INK = '#1a1612', PAPER = '#faf5ea';
  const paint = k => ({
    face: true,
    ink: () => k.o({ fill: INK, fillStyle: 'solid', strokeWidth: 1 }),
    skin: () => k.o({ fill: PAPER, fillStyle: 'solid' }),
    dark: () => k.o({ fill: '#221d18', fillStyle: 'hachure', hachureGap: 3, strokeWidth: 2.8 }),
    light: () => k.o({ fill: PAPER, fillStyle: 'solid', strokeWidth: 2 }),
    mid: () => k.o({ fill: '#8a7d6a', fillStyle: 'hachure', hachureGap: 5, strokeWidth: 2.6 }),
    cloth: () => k.o({ fill: '#8a7d6a', fillStyle: 'hachure', hachureGap: 4.5, strokeWidth: 2.8 }),
    warm: () => k.o({ fill: '#5a4d40', fillStyle: 'hachure', hachureGap: 4, strokeWidth: 2.6 }),
    shine: () => k.o({ stroke: PAPER, strokeWidth: 3 }),
    window: () => k.o({ fill: '#fff6da', fillStyle: 'solid', strokeWidth: 2.5 }),
    leaf: () => k.o({ fill: '#7d725f', fillStyle: 'hachure', hachureGap: 7, strokeWidth: 2.6 }),
    glowFill: () => k.o({ fill: '#fbf3dc', fillStyle: 'solid', strokeWidth: 2.6 }),
    crater: () => k.o({ fill: '#d8ccb4', fillStyle: 'solid', strokeWidth: 1.5 }),
    cloud: () => k.o({ fill: '#fbf7ee', fillStyle: 'solid', strokeWidth: 2.6 }),
    rain: () => k.o({ stroke: 'rgba(26,22,18,0.55)', strokeWidth: 1.6, roughness: 0.4 }),
    line: w => k.o({ strokeWidth: w })
  });
  const reg = (name, fn, meta) => SilentFilm.registerElement('stickman', name,
    (k, x, y, opts) => P.place(k, x, y, opts, () => fn(k, paint(k), opts)), meta);

  const BODY = { legU: 42, legL: 42, torso: 74, neck: 8, headR: 27, armU: 36, armL: 34, legW: 3.4, armW: 3.2 };
  reg('person', (k, pt, o) => P.person(k, pt, o, BODY, 'stick'),
    { label: '火柴人', kind: 'character', poses: P.PERSON_POSES, height: 220, stride: { walk: 136, run: 300 },
      params: ['look'], checks: { look: P.checkLook } });

  reg('cat', P.cat, { label: '猫', kind: 'animal', poses: ['stand', 'walk', 'run', 'sit'], height: 86, stride: { walk: 50, run: 120 } });
  reg('dog', P.dog, { label: '狗', kind: 'animal', poses: ['stand', 'walk', 'run', 'sit'], height: 120, stride: { walk: 60, run: 170 } });
  reg('wolf', P.wolf, { label: '狼', kind: 'animal', poses: ['stand', 'walk', 'run', 'sit'], height: 120, stride: { walk: 60, run: 170 } });
  reg('rabbit', P.rabbit, { label: '兔子', kind: 'animal', poses: ['stand', 'walk'], height: 106, stride: { walk: 70 } });
  reg('bird', P.bird, { label: '小鸟', kind: 'animal', poses: ['stand', 'walk', 'fly'], height: 46, stride: { walk: 24, fly: 120 } });

  // 道具：grip 是拿在手里时握点离底部多高
  reg('hat', P.hat, { label: '礼帽', kind: 'prop', poses: ['still'], height: 50, grip: 46 });
  reg('umbrella', P.umbrella, { label: '雨伞', kind: 'prop', poses: ['open'], height: 245, grip: 20 });
  reg('flower', P.flower, { label: '花', kind: 'prop', poses: ['still'], height: 78, grip: 16 });
  reg('bag', P.bag, { label: '提包', kind: 'prop', poses: ['still'], height: 52, grip: 50 });
  reg('heart', P.heart, { label: '爱心', kind: 'prop', poses: ['beat'], height: 44, grip: 22 });
  reg('balloon', P.balloon, { label: '气球', kind: 'prop', poses: ['still'], height: 218, grip: 0 });
  reg('lantern', P.lanternLine, { label: '天灯', kind: 'prop', poses: ['lit', 'dim'], height: 66, grip: 0 });
  reg('star', P.star, { label: '星星', kind: 'prop', poses: ['twinkle'], height: 48, grip: 24 });

  reg('house', P.house, { label: '房子', kind: 'scenery', poses: ['lit', 'dark'], height: 206 });
  reg('tree', P.tree, { label: '树', kind: 'scenery', poses: ['still'], height: 236 });
  reg('bench', P.bench, { label: '长椅', kind: 'scenery', poses: ['still'], height: 96 });
  reg('lamp', P.lampPost, { label: '路灯', kind: 'scenery', poses: ['on', 'off'], height: 250 });
  reg('moon', P.moon, { label: '月亮', kind: 'scenery', poses: ['full', 'crescent'], height: 100 });
  reg('sun', P.sun, { label: '太阳', kind: 'scenery', poses: ['still'], height: 124 });
  reg('cloud', P.cloud, { label: '云', kind: 'scenery', poses: ['still'], height: 66 });
  // 下雨画满全屏，不管 at 在哪；放在 items 最后，盖在人上面
  SilentFilm.registerElement('stickman', 'rain', (k, x, y, opts) => P.rain(k, paint(k), opts),
    { label: '下雨', kind: 'effect', poses: ['still'], height: 600, params: ['amount'], checks: { amount: SilentFilm.PARAM.int(0, 300) } });

  // 背景：纸面，地面线跟着 ground 走
  SilentFilm.registerElement('stickman', 'paper', (k, x, y, opts) => {
    const { g, rc, W, H, o } = k;
    g.fillStyle = '#eae2d2'; g.fillRect(0, 0, W, H);
    rc.rectangle(0, 0, W, H, o({ fill: '#ddd4c2', fillStyle: 'hachure', hachureGap: 26, stroke: 'none', fillWeight: 0.5 }));
    rc.line(30, opts.ground, W - 30, opts.ground, o({ strokeWidth: 3.5 }));
  }, { label: '纸面', kind: 'background', poses: ['still'], height: 600, ground: 455 });
})();
