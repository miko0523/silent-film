// 默片工作室 · 放映机内核
// 只管：片子注册、时间轴、字幕卡、老胶片滤镜、按时刻渲染一帧。
// 不认识任何具体角色或道具——那些在 styles/（画风）和 films/（剧本）里。
(function (root) {
  'use strict';

  const W = 800, H = 600;
  const FPS = 16;                       // 一秒 16 帧（老默片 16～18 帧）；原来 10 帧，跑起来一顿一顿
  const FONT_SERIF = '"Songti SC", "STSong", "Noto Serif CJK SC", "LXGW WenKai", Georgia, serif';

  // 老胶片效果的默认强度。原先每帧乱抖、线条每帧重画，看着眼晕。
  // 改成：片门慢慢漂（不是每帧跳）、线条每 BOIL 帧才重画一次、亮度轻闪、划痕停留几帧。
  // 某部片想更狠或更稳，在 film.fx 里覆盖这几个数。
  // boil、scratchHold 用秒算（原来按帧：10 帧时 2 帧、3 帧），改帧率不会改手感
  const FX_DEFAULT = { weave: 1.5, boil: 0.2, flicker: 0.07, scratchHold: 0.3 };

  const films = {};
  const styles = {};

  // ---------- 固定种子随机数：同一时刻每次渲染都一样 ----------
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // ---------- 演职表（片名框、胶片边字、署名） ----------
  // 放映机本身不写死任何人家的名字；主题包（如 themes/<你家>/studio.js）调 configureStudio 覆盖。
  const studio = { name: '老电影院', edgeMark: 'SAFETY FILM', director: '' };
  function configureStudio(cfg) { Object.assign(studio, cfg || {}); }

  // ---------- 注册 ----------
  const SLIDE_TYPES = ['title', 'intertitle', 'scene', 'end'];
  const TONES = ['silver', 'sepia', 'night'];

  // 剧本格式校验：出错一次把所有问题列全，带上第几格，写剧本的人一眼能改
  function validateFilm(film) {
    const errs = [];
    const where = i => `第 ${i + 1} 格`;
    if (!film || typeof film !== 'object') return ['片子不是对象'];
    if (typeof film.key !== 'string' || !/^[a-z][a-z0-9_-]*$/.test(film.key)) errs.push('key 要是小写英文开头的短名，如 oyster');
    if (!film.name) errs.push('缺 name（片名）');
    if (film.style && !styles[film.style]) errs.push(`画风 ${film.style} 没注册（先引入 styles/${film.style}.js）`);
    if (film.defaultTone && !TONES.includes(film.defaultTone)) errs.push(`defaultTone 只能是 ${TONES.join(' / ')}`);
    if (!Array.isArray(film.slides) || film.slides.length === 0) { errs.push('slides 要是非空数组'); return errs; }
    film.slides.forEach((s, i) => {
      if (!s || typeof s !== 'object' || Array.isArray(s)) { errs.push(`${where(i)}：每一格要是一个对象 {type, duration, ...}`); return; }
      if (!SLIDE_TYPES.includes(s.type)) errs.push(`${where(i)}：type 只能是 ${SLIDE_TYPES.join(' / ')}`);
      if (!(typeof s.duration === 'number' && s.duration >= 1 / FPS && s.duration <= 60)) errs.push(`${where(i)}：duration 要在 ${1 / FPS}~60 秒之间（最短一帧）`);
      if (s.key !== undefined && !(typeof s.key === 'number' && s.key >= 0 && s.key <= 1)) errs.push(`${where(i)}：key 要在 0~1 之间`);
      if (s.type === 'intertitle' && !(Array.isArray(s.lines) && s.lines.length && s.lines.every(l => typeof l === 'string'))) errs.push(`${where(i)}：字幕卡要有 lines（字符串数组）`);
      if (s.type === 'scene' && s.scene && typeof s.scene === 'object') {
        // 数据场景（shot）：元件、姿势、坐标由 engine/elements.js 校验
        const shot = root.SilentFilm && root.SilentFilm.validateShot;
        if (!shot) errs.push(`${where(i)}：数据场景要先引入 engine/elements.js`);
        else errs.push(...shot(film, s.scene).map(e => `${where(i)}：${e}`));
      } else if (s.type === 'scene' && typeof (film.scenes || {})[s.scene] !== 'function') errs.push(`${where(i)}：找不到场景 ${s.scene}`);
      if (s.type === 'scene' && !s.label) errs.push(`${where(i)}：场景要有 label（长胶卷里的说明）`);
    });
    const score = root.SilentFilm && root.SilentFilm.validateScore;   // 配乐写法（engine/score.js）
    if (score) errs.push(...score(film));
    return errs;
  }
  function registerStyle(name, helpers) { styles[name] = helpers; }
  function registerFilm(film) {
    const errs = validateFilm(film);
    if (errs.length) throw new Error(`剧本 ${film && film.key} 有问题：\n- ${errs.join('\n- ')}`);
    films[film.key] = film;
  }

  // ---------- 时间轴 ----------
  function totalDuration(film) { return film.slides.reduce((a, s) => a + s.duration, 0); }
  function slideStart(film, idx) {
    let acc = 0;
    for (let i = 0; i < idx && i < film.slides.length; i++) acc += film.slides[i].duration;
    return acc;
  }
  function slideAt(film, t) {
    let acc = 0;
    const sl = film.slides;
    for (let i = 0; i < sl.length; i++) {
      if (t < acc + sl[i].duration || i === sl.length - 1) {
        return { index: i, slide: sl[i], localT: Math.max(0, Math.min(sl[i].duration, t - acc)) };
      }
      acc += sl[i].duration;
    }
    return { index: 0, slide: sl[0], localT: 0 };
  }
  // 每一格的代表时刻：slide.key（0~1）指定，默认取中点
  function keyTime(film, idx) {
    const s = film.slides[idx];
    const k = typeof s.key === 'number' ? s.key : 0.5;
    // key=1 正好落在下一格开头，会截到下一幕；往回让一点点，留在本格最后一帧
    return slideStart(film, idx) + Math.min(k * s.duration, s.duration - 1 / (FPS * 4));
  }
  function isCard(slide) { return slide.type === 'title' || slide.type === 'intertitle' || slide.type === 'end'; }

  // ---------- 渲染器 ----------
  function createRenderer(canvas) {
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const buf = document.createElement('canvas');
    buf.width = W; buf.height = H;
    const g = buf.getContext('2d');
    const rc = root.rough.canvas(buf);

    const grain = document.createElement('canvas');
    grain.width = 200; grain.height = 150;
    const gctx = grain.getContext('2d');
    const grainImg = gctx.createImageData(200, 150);

    function makeKit(film, tick) {
      const fx = Object.assign({}, FX_DEFAULT, film.fx || {});
      const rand = mulberry32(hashStr(film.key) ^ (tick * 2654435761));
      const boilTick = Math.floor(tick / Math.max(1, Math.round(fx.boil * FPS)));
      const o = (extra = {}) => Object.assign({
        seed: 100 + (boilTick % 97) * 17,
        roughness: 1.9, bowing: 1.3, stroke: '#1a1612', strokeWidth: 3.2,
        hachureGap: 6, fillWeight: 1.3
      }, extra);
      return { g, rc, W, H, o, tick, rand, fx, filmKey: film.key, FONT_SERIF, style: styles[film.style] || {} };
    }

    function drawBorder(k) {
      rc.rectangle(42, 36, W - 84, H - 72, k.o({ stroke: 'rgba(242,236,224,0.85)', strokeWidth: 2, roughness: 1.4 }));
      rc.rectangle(54, 48, W - 108, H - 96, k.o({ stroke: 'rgba(242,236,224,0.45)', strokeWidth: 1.2, roughness: 1.3 }));
    }
    function drawCard(k, s) {
      g.fillStyle = '#0c0b0a'; g.fillRect(0, 0, W, H); drawBorder(k);
      g.fillStyle = '#f4eee2'; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (s.type === 'title') {
        g.font = `600 44px ${FONT_SERIF}`; g.fillText(s.title, W / 2, H / 2 - 32);
        rc.line(W / 2 - 120, H / 2 + 12, W / 2 + 120, H / 2 + 12, k.o({ stroke: 'rgba(243,237,224,0.6)', strokeWidth: 1.2 }));
        g.font = '15px Georgia, serif'; g.fillStyle = 'rgba(243,237,224,0.78)'; g.fillText(s.subtitle || '', W / 2, H / 2 + 40);
        g.font = `19px ${FONT_SERIF}`; g.fillStyle = 'rgba(243,237,224,0.9)'; g.fillText(s.credit || '', W / 2, H / 2 + 86);
      } else if (s.type === 'intertitle') {
        g.font = `600 46px ${FONT_SERIF}`;
        const lineH = 68, y0 = H / 2 - ((s.lines.length - 1) * lineH) / 2;
        s.lines.forEach((line, i) => g.fillText(line, W / 2, y0 + i * lineH));
      } else {
        g.font = `600 52px ${FONT_SERIF}`; g.fillText(s.title || '剧 终', W / 2, H / 2 - 18);
        g.font = '18px Georgia, serif'; g.fillStyle = 'rgba(244,238,226,0.72)'; g.fillText(s.subtitle || 'THE END', W / 2, H / 2 + 38);
      }
      g.textAlign = 'start'; g.textBaseline = 'alphabetic';
    }

    function filmFX(k, card, tone) {
      const r = k.rand, fx = k.fx, s = k.tick / FPS;
      // 片门漂移：几条慢正弦叠起来，像胶片在片门里轻轻晃，不是每帧乱跳
      const jx = fx.weave * (Math.sin(s * 1.3) + 0.5 * Math.sin(s * 3.1 + 1.0));
      const jy = fx.weave * (1.2 * Math.sin(s * 0.9 + 2.0) + 0.4 * Math.sin(s * 2.7));
      const flicker = 1 - fx.flicker + fx.flicker * (Math.sin(s * 7.3) + (r() - 0.5));
      const blurPx = card ? 0.6 : 0.95;
      ctx.save();
      ctx.fillStyle = '#040404'; ctx.fillRect(0, 0, W, H);
      if (tone === 'silver') {
        ctx.filter = `grayscale(100%) blur(${blurPx}px) contrast(${card ? 124 : 136}%) brightness(${Math.round(flicker * 96)}%)`;
      } else if (tone === 'sepia') {
        ctx.filter = `grayscale(100%) sepia(70%) blur(${blurPx}px) contrast(${card ? 120 : 130}%) brightness(${Math.round(flicker * 95)}%)`;
      } else {
        ctx.filter = `grayscale(100%) sepia(42%) hue-rotate(175deg) saturate(165%) blur(${blurPx}px) contrast(132%) brightness(${Math.round(flicker * 88)}%)`;
      }
      ctx.drawImage(buf, jx, jy);
      ctx.globalAlpha = 0.20; ctx.globalCompositeOperation = 'screen';
      ctx.filter = 'grayscale(100%) blur(4px) contrast(138%)';
      ctx.drawImage(buf, jx, jy);
      ctx.restore();

      const d = grainImg.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = r() < 0.5 ? 20 : 235;
        d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = Math.floor(14 + r() * 42);
      }
      gctx.putImageData(grainImg, 0, 0);
      ctx.save();
      ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = card ? 0.40 : 0.58;
      ctx.imageSmoothingEnabled = false; ctx.drawImage(grain, 0, 0, W, H);
      ctx.restore();

      ctx.save();
      const specks = card ? 220 : 340;
      for (let i = 0; i < specks; i++) {
        ctx.fillStyle = r() > 0.42 ? 'rgba(255,248,230,0.22)' : 'rgba(8,6,4,0.25)';
        ctx.fillRect(r() * W, r() * H, r() < 0.8 ? 1.5 : 3, 1.8);
      }
      // 划痕：同一道停留 scratchHold 帧再换位置
      const rs = mulberry32(hashStr(k.filmKey) ^ (Math.floor(k.tick / Math.max(1, Math.round(fx.scratchHold * FPS))) * 40503));
      for (let i = 0; i < 2; i++) {
        const sx = rs() * W;
        ctx.strokeStyle = rs() > 0.4 ? 'rgba(255,246,225,0.20)' : 'rgba(0,0,0,0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx + (rs() - 0.5) * 5, H); ctx.stroke();
      }
      const grad = ctx.createRadialGradient(W / 2, H / 2, W * 0.20, W / 2, H / 2, W * 0.58);
      grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(0.62, 'rgba(0,0,0,0.22)'); grad.addColorStop(1, 'rgba(0,0,0,0.86)');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // 渲染片子在 t 秒时的那一帧。opts.fade=false 时不画转场黑（截胶卷用）；opts.fx=false 时不加老胶片滤镜。
    function renderAt(film, t, opts = {}) {
      const tone = opts.tone || film.defaultTone || 'silver';
      const tick = Math.floor(t * FPS);
      const { index, slide, localT } = slideAt(film, t);
      const k = makeKit(film, tick);
      g.save();
      g.textAlign = 'center'; g.textBaseline = 'middle';
      if (isCard(slide)) drawCard(k, slide);
      else if (typeof slide.scene === 'object') root.SilentFilm.drawShot(k, film, slide, Math.min(1, localT / slide.duration));
      else film.scenes[slide.scene](k, Math.min(1, localT / slide.duration));
      g.restore();
      if (opts.fx === false) {
        // 不加老胶片滤镜，原样输出（元件总览图用）
        ctx.drawImage(buf, 0, 0);
        return { index, slide, localT };
      }
      if (opts.fade !== false) {
        const fd = 0.25;
        let a = 0;
        if (localT < fd) a = 1 - localT / fd;
        else if (slide.duration - localT < fd) a = 1 - (slide.duration - localT) / fd;
        if (a > 0) { g.fillStyle = `rgba(0,0,0,${a.toFixed(2)})`; g.fillRect(0, 0, W, H); }
      }
      filmFX(k, isCard(slide), tone);
      return { index, slide, localT };
    }

    return { canvas, renderAt };
  }

  root.SilentFilm = {
    W, H, FPS, FONT_SERIF, FX_DEFAULT,
    films, styles, studio, registerFilm, registerStyle, validateFilm, configureStudio,
    totalDuration, slideStart, slideAt, keyTime, isCard, createRenderer
  };
})(window);
