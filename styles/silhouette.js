// 画风：复古剪影。月夜天空、地面、小屋、路灯、小人剪影——不带任何具体角色。
SilentFilm.registerStyle('silhouette', {
  INK: '#12100e',

  moonSky(k, mx, my, mr = 140) {
    const { g, rc, W, H, o } = k;
    const sky = g.createRadialGradient(mx, my, 20, mx, my + 20, 440);
    sky.addColorStop(0, '#fbf6e8'); sky.addColorStop(0.28, '#ddd3be');
    sky.addColorStop(0.65, '#867b6b'); sky.addColorStop(1, '#363029');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    rc.circle(mx, my, mr, o({ fill: '#fffaf0', fillStyle: 'solid', stroke: '#8c806f', strokeWidth: 1.5, roughness: 1.6 }));
  },

  // 黑夜：头顶近黑，地平线留一层暖暗光，好让黑剪影的轮廓还能从天上分出来
  nightSky(k, { horizon = 440, glow = 0.55 } = {}) {
    const { g, W, H, tick } = k;
    // 头顶留黑；人头那一高度（地平线往上一截）起一层淡淡的暖暗光，黑剪影的头和耳朵才分得出来（不然头快和天融成一片）
    const sky = g.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#060608'); sky.addColorStop(0.28, '#0b0a0e'); sky.addColorStop(0.46, 'rgba(34,29,24,1)');
    sky.addColorStop(0.6, `rgba(70,58,44,${Math.min(1, glow + 0.35)})`);
    sky.addColorStop(1, `rgba(150,120,82,${Math.min(1, glow + 0.3)})`);
    g.fillStyle = '#060608'; g.fillRect(0, 0, W, H);
    g.fillStyle = sky; g.fillRect(0, 0, W, horizon + 20);
    const r = this._fixed(31);
    for (let i = 0; i < 40; i++) {
      const x = r() * W, y = r() * horizon * 0.8, tw = 0.5 + 0.5 * Math.sin(tick * 0.7 + i * 1.7);
      g.fillStyle = `rgba(255,250,235,${0.25 + 0.45 * tw})`;
      g.fillRect(x, y, 2, 2);
    }
  },

  // 一盏天灯：size 是大小倍数，bright 0~1 是亮度（光晕跟着变大）。
  // 想让灯照亮人，先画灯再画人：光晕在人身后，人的轮廓被衬出来。
  skyLantern(k, x, y, size = 1, bright = 1) {
    const { g, rc, o } = k;
    const R = 46 * size * (0.4 + bright);
    const halo = g.createRadialGradient(x, y, 2 * size, x, y, R);
    halo.addColorStop(0, `rgba(255,214,140,${0.8 * bright})`);
    halo.addColorStop(0.35, `rgba(255,190,110,${0.32 * bright})`);
    halo.addColorStop(1, 'rgba(255,190,110,0)');
    g.fillStyle = halo;
    g.fillRect(x - R, y - R, R * 2, R * 2);
    const w = 26 * size, h = 34 * size, top = y - h / 2, bot = y + h / 2;
    rc.polygon([[x - w * 0.38, top], [x + w * 0.38, top], [x + w / 2, bot], [x - w / 2, bot]],
      o({ fill: '#e9b46c', fillStyle: 'solid', stroke: '#4a3825', strokeWidth: Math.max(1, 1.8 * size), roughness: 1.1 }));
    if (size >= 0.8) {
      for (const f of [-0.2, 0.2]) {
        rc.line(x + w * f * 0.8, top, x + w * f, bot, o({ stroke: 'rgba(90,60,30,0.6)', strokeWidth: 1.2 * size, roughness: 0.8 }));
      }
    }
    const flame = g.createRadialGradient(x, bot - h * 0.22, 0, x, bot - h * 0.22, w * 0.45);
    flame.addColorStop(0, `rgba(255,252,230,${bright})`); flame.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = flame; g.fillRect(x - w, top, w * 2, h);
  },

  // 远处飘着的一片小天灯，按时间慢慢往上飘；位置固定种子，不随帧乱跳
  lanternField(k, { count = 18, seed = 7, horizon = 440, speed = 14 } = {}) {
    const r = this._fixed(seed), t = k.tick / SilentFilm.FPS;
    for (let i = 0; i < count; i++) {
      const x = 30 + r() * (k.W - 60), base = r() * horizon, size = 0.18 + r() * 0.22, sway = r() * 6;
      const y = ((base - t * speed * (0.6 + size)) % horizon + horizon) % horizon;
      this.skyLantern(k, x + Math.sin(t * 0.8 + sway) * 4, y, size, 0.45 + size);
    }
  },

  _fixed(seed) {
    let a = seed * 2654435761;
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  },

  ground(k, pts) {
    const ink = '#12100e';
    if (pts) k.rc.polygon(pts, k.o({ fill: ink, fillStyle: 'solid', stroke: ink }));
    else k.rc.rectangle(0, 440, k.W, 170, k.o({ fill: ink, fillStyle: 'solid', stroke: ink }));
  },

  glow(k, x, y, r0, r1, a, box) {
    const gr = k.g.createRadialGradient(x, y, r0, x, y, r1);
    gr.addColorStop(0, `rgba(255,246,214,${a})`); gr.addColorStop(1, 'rgba(255,246,214,0)');
    k.g.fillStyle = gr; k.g.fillRect(box[0], box[1], box[2], box[3]);
  },

  lamp(k, lx, lit) {
    const { rc, o, g } = k, ink = '#12100e';
    rc.line(lx, 442, lx, 220, o({ stroke: ink, strokeWidth: 6 }));
    rc.curve([[lx, 232], [lx + 18, 206], [lx + 38, 218]], o({ stroke: ink, strokeWidth: 4 }));
    if (lit) {
      const gr = g.createRadialGradient(lx + 38, 232, 4, lx + 38, 232, 65);
      gr.addColorStop(0, 'rgba(255,248,220,0.85)'); gr.addColorStop(1, 'rgba(255,248,220,0)');
      g.fillStyle = gr; g.fillRect(lx - 30, 165, 140, 140);
    }
    rc.polygon([[lx + 28, 220], [lx + 48, 220], [lx + 44, 244], [lx + 32, 244]],
      o({ fill: lit ? '#fff8df' : '#2a2520', fillStyle: 'solid', stroke: ink, strokeWidth: 2.5 }));
  },

  // 小屋：x 是左墙，roof 是屋檐高度
  cottage(k, x, roofY, w, h) {
    const { rc, o } = k, ink = '#12100e';
    rc.polygon([[x - 30, roofY], [x + w / 2, roofY - 105], [x + w + 30, roofY]], o({ fill: ink, fillStyle: 'solid', stroke: ink }));
    rc.rectangle(x, roofY - 2, w, h, o({ fill: ink, fillStyle: 'solid', stroke: ink }));
  },

  window(k, x, y, w, h, bars = true) {
    const { rc, o } = k, ink = '#12100e';
    rc.rectangle(x, y, w, h, o({ fill: '#fff6da', fillStyle: 'solid', stroke: ink, strokeWidth: 4 }));
    if (bars) {
      rc.line(x + w / 2, y, x + w / 2, y + h, o({ stroke: ink, strokeWidth: 4 }));
      rc.line(x, y + h / 2, x + w, y + h / 2, o({ stroke: ink, strokeWidth: 4 }));
    }
  },

  // 通用小人剪影（马尾＋长外套），step 是迈步幅度
  walker(k, x, y, step = 0, scale = 1) {
    const { g, rc, o } = k, ink = '#110f0d';
    g.save(); g.translate(x, y); g.scale(scale, scale);
    rc.circle(0, -112, 30, o({ fill: ink, fillStyle: 'solid', stroke: ink }));
    rc.curve([[-14, -116], [-32, -104], [-28, -84]], o({ stroke: ink, strokeWidth: 9 }));
    rc.polygon([[-10, -96], [12, -96], [28, -18], [-28, -18]], o({ fill: ink, fillStyle: 'solid', stroke: ink }));
    rc.line(-8, -18, -10 - step, 14, o({ stroke: ink, strokeWidth: 7 }));
    rc.line(8, -18, 10 + step, 14, o({ stroke: ink, strokeWidth: 7 }));
    g.restore();
  }
});

// ---------- 剪影元件库 ----------
// 形状在 styles/parts.js，这里定颜色；路灯、天灯、小屋、天空直接用上面原有的函数。
(function () {
  const P = SilentFilm.parts, st = SilentFilm.styles.silhouette;
  const INK = '#12100e', LIGHT = '#fff6da';
  const solid = (k, c = INK) => k.o({ fill: c, fillStyle: 'solid', stroke: c, strokeWidth: 1.8, roughness: 1.0 });
  const paint = k => ({
    face: false,
    ink: () => solid(k),
    skin: () => solid(k),
    dark: () => solid(k),
    mid: () => solid(k),
    leaf: () => solid(k),
    light: () => k.o({ fill: '#f3e6c8', fillStyle: 'solid', stroke: INK, strokeWidth: 1.5 }),
    warm: () => k.o({ fill: '#e9b46c', fillStyle: 'solid', stroke: '#4a3825', strokeWidth: 1.8, roughness: 1.1 }),
    shine: () => k.o({ stroke: 'rgba(255,246,220,0.85)', strokeWidth: 2.5 }),
    window: () => k.o({ fill: LIGHT, fillStyle: 'solid', stroke: INK, strokeWidth: 3 }),
    glowFill: () => k.o({ fill: '#fffaf0', fillStyle: 'solid', stroke: '#8c806f', strokeWidth: 1.5, roughness: 1.4 }),
    crater: () => k.o({ fill: '#e8dfcb', fillStyle: 'solid', stroke: 'none' }),
    cloud: () => solid(k, '#3a322a'),
    rain: () => k.o({ stroke: 'rgba(235,225,205,0.55)', strokeWidth: 1.6, roughness: 0.4 }),
    line: w => k.o({ stroke: INK, strokeWidth: w, roughness: 1.1 })
  });
  const reg = (name, fn, meta) => SilentFilm.registerElement('silhouette', name,
    (k, x, y, opts) => P.place(k, x, y, opts, () => fn(k, paint(k), opts)), meta);
  const halo = (k, x, y, r0, r1, a) => st.glow(k, x, y, r0, r1, a, [x - r1, y - r1, r1 * 2, r1 * 2]);

  const ADULT = { legU: 46, legL: 46, torso: 74, neck: 6, headR: 16, armU: 38, armL: 34, legW: 10, armW: 7,
    coatTop: 12, coatHem: 22, coatLen: 26, brim: true };
  const CHILD = { legU: 26, legL: 26, torso: 44, neck: 4, headR: 15, armU: 22, armL: 20, legW: 7, armW: 5.5,
    coatTop: 9, coatHem: 20, coatLen: 12, pigtails: true };
  reg('person', (k, pt, o) => P.person(k, pt, o, ADULT, 'shadow'),
    { label: '剪影大人', kind: 'character', poses: P.PERSON_POSES, height: 222, stride: { walk: 150, run: 330 },
      params: ['look'], checks: { look: P.checkLook } });
  reg('child', (k, pt, o) => P.person(k, pt, o, CHILD, 'shadow'),
    { label: '剪影小孩', kind: 'character', poses: P.PERSON_POSES, height: 136, stride: { walk: 85, run: 185 },
      params: ['look'], checks: { look: P.checkLook } });

  reg('cat', P.cat, { label: '猫', kind: 'animal', poses: ['stand', 'walk', 'run', 'sit'], height: 86, stride: { walk: 50, run: 120 } });
  reg('dog', P.dog, { label: '狗', kind: 'animal', poses: ['stand', 'walk', 'run', 'sit'], height: 120, stride: { walk: 60, run: 170 } });
  reg('wolf', P.wolf, { label: '狼', kind: 'animal', poses: ['stand', 'walk', 'run', 'sit'], height: 120, stride: { walk: 60, run: 170 } });
  reg('rabbit', P.rabbit, { label: '兔子', kind: 'animal', poses: ['stand', 'walk'], height: 106, stride: { walk: 70 } });
  reg('bird', P.bird, { label: '小鸟', kind: 'animal', poses: ['stand', 'walk', 'fly'], height: 46, stride: { walk: 24, fly: 120 } });

  reg('hat', P.hat, { label: '礼帽', kind: 'prop', poses: ['still'], height: 50, grip: 46 });
  reg('umbrella', P.umbrella, { label: '雨伞', kind: 'prop', poses: ['open'], height: 245, grip: 20 });
  reg('flower', P.flower, { label: '花', kind: 'prop', poses: ['still'], height: 78, grip: 16 });
  reg('bag', P.bag, { label: '提包', kind: 'prop', poses: ['still'], height: 52, grip: 50 });
  reg('heart', P.heart, { label: '爱心', kind: 'prop', poses: ['beat'], height: 44, grip: 22 });
  reg('balloon', P.balloon, { label: '气球', kind: 'prop', poses: ['still'], height: 218, grip: 0 });
  reg('star', (k, pt, o) => { halo(k, 0, -24, 2, 46, 0.55); P.star(k, pt, o); },
    { label: '星星', kind: 'prop', poses: ['twinkle'], height: 48, grip: 24 });
  // 天灯：包一层原有的 skyLantern（它以灯身中心为原点，这里换成底部中点）
  reg('lantern', (k, pt, o) => st.skyLantern(k, 0, -17, 1, o.pose === 'dim' ? 0.35 : 1),
    { label: '天灯', kind: 'prop', poses: ['lit', 'dim'], height: 40, grip: 0 });

  // 小屋：包一层原有的 cottage + window
  reg('house', (k, pt, o) => {
    st.cottage(k, -90, -150, 180, 152);
    if (o.pose === 'dark') k.rc.rectangle(18, -112, 50, 42, k.o({ fill: '#2a2520', fillStyle: 'solid', stroke: INK, strokeWidth: 3 }));
    else { st.glow(k, 43, -91, 8, 90, 0.5, [-50, -190, 190, 190]); st.window(k, 18, -112, 50, 42); }
  }, { label: '小屋', kind: 'scenery', poses: ['lit', 'dark'], height: 255 });
  reg('tree', P.tree, { label: '树', kind: 'scenery', poses: ['still'], height: 236 });
  reg('bench', P.bench, { label: '长椅', kind: 'scenery', poses: ['still'], height: 96 });
  // 路灯：原有的 lamp 画在 y=442 的地面上，这里挪到原点
  reg('lamp', (k, pt, o) => { k.g.translate(0, -442); st.lamp(k, 0, o.pose !== 'off'); },
    { label: '路灯', kind: 'scenery', poses: ['on', 'off'], height: 236 });
  reg('moon', (k, pt, o) => { halo(k, 0, -50, 40, 120, 0.45); P.moon(k, pt, o); },
    { label: '月亮', kind: 'scenery', poses: ['full', 'crescent'], height: 100 });
  reg('sun', (k, pt, o) => { halo(k, 0, -60, 30, 130, 0.5); P.sun(k, Object.assign(pt, { line: w => k.o({ stroke: '#f3d9a4', strokeWidth: w }) }), o); },
    { label: '太阳', kind: 'scenery', poses: ['still'], height: 124 });
  reg('cloud', P.cloud, { label: '云', kind: 'scenery', poses: ['still'], height: 66 });
  SilentFilm.registerElement('silhouette', 'rain', (k, x, y, opts) => P.rain(k, paint(k), opts),
    { label: '下雨', kind: 'effect', poses: ['still'], height: 600, params: ['amount'], checks: { amount: SilentFilm.PARAM.int(0, 300) } });

  // ---------- 背景：天空＋地面，地面线跟着 ground 走 ----------
  const earth = (k, gy) => k.rc.rectangle(-10, gy, k.W + 20, k.H - gy + 20, solid(k));
  SilentFilm.registerElement('silhouette', 'moonSky', (k, x, gy, o) => {
    const [mx, my] = o.moon || [560, 150];
    st.moonSky(k, mx, my, o.r || 130);
    earth(k, gy);
  }, { label: '月夜', kind: 'background', poses: ['still'], height: 600, ground: 440, params: ['moon', 'r'], checks: { moon: SilentFilm.PARAM.point(), r: SilentFilm.PARAM.num(20, 300) } });

  SilentFilm.registerElement('silhouette', 'nightSky', (k, x, gy, o) => {
    st.nightSky(k, { horizon: gy, glow: o.glow ?? 0.55 });
    if (o.lanterns) st.lanternField(k, { count: o.lanterns, horizon: gy });
    earth(k, gy);
  }, { label: '黑夜', kind: 'background', poses: ['still'], height: 600, ground: 440, params: ['glow', 'lanterns'], checks: { glow: SilentFilm.PARAM.num(0, 1), lanterns: SilentFilm.PARAM.int(0, 80) } });

  SilentFilm.registerElement('silhouette', 'dusk', (k, x, gy, o) => {
    const { g, W, H } = k, sx = o.sun ?? 560;
    const sky = g.createLinearGradient(0, 0, 0, gy);
    sky.addColorStop(0, '#2c2430'); sky.addColorStop(0.45, '#8a5a4a'); sky.addColorStop(0.8, '#e0a068'); sky.addColorStop(1, '#f6d49a');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    st.glow(k, sx, gy, 30, 260, 0.7, [0, 0, W, gy]);
    k.rc.arc(sx, gy, 120, 120, Math.PI, Math.PI * 2, true, k.o({ fill: '#fff0c8', fillStyle: 'solid', stroke: '#e8b878', strokeWidth: 1.5 }));
    for (const [y, w, x0] of [[gy - 90, 220, sx - 300], [gy - 60, 160, sx + 40], [gy - 150, 260, 80]]) {
      k.rc.line(x0, y, x0 + w, y, k.o({ stroke: 'rgba(60,40,40,0.45)', strokeWidth: 5, roughness: 0.8 }));
    }
    earth(k, gy);
  }, { label: '黄昏', kind: 'background', poses: ['still'], height: 600, ground: 440, params: ['sun'], checks: { sun: SilentFilm.PARAM.num(0, 800) } });

  // 拟声字：剪影的天是暗的，用亮字描黑边
  st.say = function (k, text, x, y, size = 30) {
    const { g } = k;
    g.font = `bold ${size}px ${SilentFilm.FONT_SERIF}`;
    g.lineWidth = 5; g.strokeStyle = INK; g.strokeText(text, x, y);
    g.fillStyle = '#f6ecd4'; g.fillText(text, x, y);
  };
})();
