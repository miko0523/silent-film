// 默片放映机 · 元件库和数据场景（shot）
// 元件 = 画风里事先画好的角色、动物、道具、场景件、背景。剧本里一幕可以只写数据：
//   scene: { background: 'paper', ground: 455, items: [{ el: 'cat', pose: 'walk', from: [100, 455], to: [600, 455] }, ...] }
// 放映机按 items 的顺序逐件画（后面的盖在前面）。放映机只认元件名，不认识具体画法。
(function (root) {
  'use strict';
  const SF = root.SilentFilm;

  const KINDS = ['character', 'animal', 'prop', 'scenery', 'background', 'effect'];
  const EASES = {
    linear: u => u,
    in: u => u * u,
    out: u => 1 - (1 - u) * (1 - u),
    inOut: u => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u))
  };
  // items 里每件能写的键；元件自己的参数写在 meta.params 里
  const EL_KEYS = ['el', 'at', 'from', 'to', 'ease', 'between', 'pose', 'scale', 'facing', 'phase', 'hold', 'show'];
  const SAY_KEYS = ['say', 'at', 'from', 'until', 'size'];
  const DEFAULT_GROUND = 455;

  const elements = {};   // elements[画风][名字] = { draw, meta }

  // ---------- 注册 ----------
  // draw(k, x, y, opts)：(x, y) 是脚底中点（道具、场景件是底部中点，背景忽略 x）。
  // opts：scale、facing（1 朝右 / -1 朝左）、pose、phase（0~1 循环相位）、hold（角色手里画道具的函数）、ground，以及 meta.params 里列的参数。
  // meta：{ label, kind, poses: [...], height, stride?: {pose: 一个循环走多远}, grip?: 拿在手里时握点离底多高, params?: [...], ground?: 背景的地面线,
  //         checks?: { 参数名: 值 => [问题, ...] }（参数自己的校验，如人的 look） }
  // 自然步频：每秒走几个循环（一个循环＝左右脚各一步）。走路一秒两步、跑一秒三四步、鸟扇翅一秒三下
  const CADENCE = { walk: 1.0, run: 1.7, fly: 3.0 };

  // 速度提醒（不算错，只提醒）：带 walk/run 姿势在移动，但每秒移动的距离远小于自然步频×步长，
  // 看起来就是慢动作或原地滑步。给剧本作者的修法：加大 from→to 的距离，或用 between 把移动压进更短的时间。
  function paceWarnings(film) {
    const out = [];
    const lib = elements[film.style] || {};
    film.slides.forEach((s, i) => {
      if (!s || s.type !== 'scene' || !s.scene || typeof s.scene !== 'object') return;
      (s.scene.items || []).forEach((it, n) => {
        const e = it && lib[it.el];
        if (!e || !it.from || !it.to) return;
        const poses = typeof it.pose === 'string' ? [it.pose] : Array.isArray(it.pose) ? it.pose.map(x => x && x.pose) : [];
        const span = Array.isArray(it.between) ? Math.max(0.05, it.between[1] - it.between[0]) : 1;
        const secs = s.duration * span, dist = Math.hypot(it.to[0] - it.from[0], it.to[1] - it.from[1]);
        for (const pose of new Set(poses)) {
          const stride = (e.meta.stride || {})[pose], cad = CADENCE[pose];
          if (!stride || !cad) continue;
          const want = stride * (it.scale || 1) * cad, got = dist / secs;
          if (got < want * 0.5) {
            out.push(`第 ${i + 1} 格：第 ${n + 1} 件（${it.el}）${pose} 每秒只移动 ${Math.round(got)} 像素，自然速度约 ${Math.round(want)}，会像慢动作；加大距离或用 between 缩短移动时间`);
          }
        }
      });
    });
    return out;
  }

  // ---------- 参数类型 ----------
  // 元件的每个参数都要配一个校验（meta.checks），校验函数带 desc（给 tools/catalog.py 列出来）。
  // 写错类型（比如该写数字写成坐标数组）在注册剧本时就报，不拖到渲染时才崩。
  function describe(fn, desc) { fn.desc = desc; return fn; }
  const PARAM = {
    num: (min, max) => describe(v => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? [] : [`要是 ${min}～${max} 之间的数字`]), `数字 ${min}～${max}`),
    int: (min, max) => describe(v => (Number.isInteger(v) && v >= min && v <= max ? [] : [`要是 ${min}～${max} 之间的整数`]), `整数 ${min}～${max}`),
    point: () => describe(v => (Array.isArray(v) && v.length === 2 && v.every(n => typeof n === 'number' && Number.isFinite(n)) ? [] : ['要是 [x, y] 两个数字']), '坐标 [x, y]'),
    oneOf: (...vals) => describe(v => (vals.includes(v) ? [] : [`只能是 ${vals.join(' / ')}`]), vals.join(' / '))
  };

  function registerElement(style, name, draw, meta) {
    const errs = [];
    if (typeof style !== 'string' || !style) errs.push('style 要是画风名');
    if (typeof name !== 'string' || !/^[a-z][a-zA-Z0-9]*$/.test(name)) errs.push('名字要是英文小写开头，如 cat、moonSky');
    if (typeof draw !== 'function') errs.push('draw 要是函数 (k, x, y, opts)');
    const m = meta || {};
    if (typeof m.label !== 'string' || !m.label) errs.push('meta.label 要写中文名');
    if (!KINDS.includes(m.kind)) errs.push(`meta.kind 只能是 ${KINDS.join(' / ')}`);
    if (!Array.isArray(m.poses) || !m.poses.length || !m.poses.every(p => typeof p === 'string')) errs.push('meta.poses 要是非空字符串数组');
    if (!(typeof m.height === 'number' && m.height > 0)) errs.push('meta.height 要是正数（原始高度像素）');
    if (m.checks !== undefined && !(m.checks && typeof m.checks === 'object' && Object.values(m.checks).every(f => typeof f === 'function'))) errs.push('meta.checks 要是 { 参数名: 校验函数 }');
    for (const prm of m.params || []) if (!(m.checks && typeof m.checks[prm] === 'function')) errs.push(`参数 ${prm} 没配校验（meta.checks.${prm}，可用 SilentFilm.PARAM.num / int / point / oneOf）`);
    if (errs.length) throw new Error(`元件 ${style}/${name} 注册不了：\n- ${errs.join('\n- ')}`);
    (elements[style] = elements[style] || {})[name] = { draw, meta: Object.assign({ params: [], grip: 0, checks: {} }, m) };
  }
  function getElement(style, name) { return (elements[style] || {})[name] || null; }

  // ---------- 校验 ----------
  const isNum = v => typeof v === 'number' && Number.isFinite(v);
  const isPt = v => Array.isArray(v) && v.length === 2 && v.every(isNum);
  const in01 = v => isNum(v) && v >= 0 && v <= 1;

  function posesOf(pose) {
    if (typeof pose === 'string') return [pose];
    if (Array.isArray(pose)) return pose.length ? pose.map(s => (s && typeof s === 'object' ? s.pose : undefined)) : null;   // 空数组不算：能过校验却会在渲染时崩
    return null;
  }

  // 返回这一幕的问题列表（不带格号，core.validateFilm 会加上）
  function validateShot(film, shot) {
    const errs = [];
    const style = film.style;
    if (!style) return ['数据场景要先在片子上写 style（画风）'];
    const lib = elements[style] || {};
    const names = kind => Object.keys(lib).filter(n => !kind || lib[n].meta.kind === kind).join(' / ') || '（空）';

    // 背景
    const bg = shot.background;
    const bgName = typeof bg === 'string' ? bg : (bg && typeof bg === 'object' ? bg.name : undefined);
    if (bgName === undefined) errs.push(`background 要写背景名（${names('background')}），或 { name: ..., 参数 }`);
    else if (!lib[bgName] || lib[bgName].meta.kind !== 'background') errs.push(`没有背景 ${bgName}（${style} 里有：${names('background')}）`);
    else if (typeof bg === 'object') {
      for (const key of Object.keys(bg)) {
        if (key === 'name') continue;
        if (!lib[bgName].meta.params.includes(key)) errs.push(`背景 ${bgName} 不认识参数 ${key}（能写：${lib[bgName].meta.params.join(' / ') || '无'}）`);
        else errs.push(...lib[bgName].meta.checks[key](bg[key]).map(msg => `背景 ${bgName} 的 ${key}：${msg}`));
      }
    }
    if (shot.ground !== undefined && !isNum(shot.ground)) errs.push('ground 要是数字（地面线高度）');
    if (!Array.isArray(shot.items)) { errs.push('items 要是数组'); return errs; }

    shot.items.forEach((it, j) => {
      const at = `第 ${j + 1} 件`;
      if (!it || typeof it !== 'object' || Array.isArray(it)) { errs.push(`${at}：要是一个对象`); return; }
      if ('say' in it) { errs.push(...checkSay(it).map(e => `${at}（拟声字）：${e}`)); return; }
      if (typeof it.el !== 'string') { errs.push(`${at}：要有 el（元件名）或 say（拟声字）`); return; }
      const tag = `${at}（${it.el}）`;
      const e = lib[it.el];
      if (!e) { errs.push(`${tag}：没有元件 ${it.el}（${style} 里有：${names()}）`); return; }
      if (e.meta.kind === 'background') { errs.push(`${tag}：背景只能写在 background 里`); return; }
      for (const key of Object.keys(it)) {
        if (!EL_KEYS.includes(key) && !e.meta.params.includes(key)) errs.push(`${tag}：不认识 ${key}`);
        else if (e.meta.checks[key]) errs.push(...e.meta.checks[key](it[key]).map(m => `${tag}：${m.startsWith(key) ? m : `${key} ${m}`}`));
      }
      // 位置
      if (it.at !== undefined && !isPt(it.at)) errs.push(`${tag}：at 要是 [x, y] 两个数字`);
      if (it.from !== undefined && !isPt(it.from)) errs.push(`${tag}：from 要是 [x, y] 两个数字`);
      if (it.to !== undefined && !isPt(it.to)) errs.push(`${tag}：to 要是 [x, y] 两个数字`);
      if (it.at === undefined && it.from === undefined && e.meta.kind !== 'effect') errs.push(`${tag}：要写 at（固定位置）或 from/to（移动）`);
      if (it.at !== undefined && (it.from !== undefined || it.to !== undefined)) errs.push(`${tag}：at 和 from/to 只能写一种`);
      if (it.from !== undefined && it.to === undefined) errs.push(`${tag}：写了 from 就要写 to`);
      if (it.to !== undefined && it.from === undefined) errs.push(`${tag}：写了 to 就要写 from`);
      if (it.ease !== undefined && !EASES[it.ease]) errs.push(`${tag}：ease 只能是 ${Object.keys(EASES).join(' / ')}`);
      for (const key of ['between', 'show']) {
        const v = it[key];
        if (v !== undefined && !(Array.isArray(v) && v.length === 2 && in01(v[0]) && in01(v[1]) && v[0] < v[1])) errs.push(`${tag}：${key} 要是 [开始, 结束]，0~1 之间且开始小于结束`);
      }
      // 姿势
      if (it.pose !== undefined) {
        const ps = posesOf(it.pose);
        if (!ps) errs.push(`${tag}：pose 要是字符串，或 [{ until: 0.5, pose: 'run' }, { pose: 'fall' }]`);
        else {
          ps.forEach(p => { if (!e.meta.poses.includes(p)) errs.push(`${tag}：姿势 ${p} 不支持（${it.el} 有：${e.meta.poses.join(' / ')}）`); });
          if (Array.isArray(it.pose)) {
            let last = 0;
            it.pose.forEach((s, n) => {
              if (!s || typeof s !== 'object') return;
              const final = n === it.pose.length - 1;
              if (!final && !in01(s.until)) errs.push(`${tag}：pose 第 ${n + 1} 段要写 until（0~1）`);
              else if (!final && s.until <= last) errs.push(`${tag}：pose 的 until 要一段比一段大`);
              if (in01(s.until)) last = s.until;
            });
          }
        }
      }
      if (it.scale !== undefined && !(isNum(it.scale) && it.scale > 0 && it.scale <= 10)) errs.push(`${tag}：scale 要是 0~10 的正数`);
      if (it.facing !== undefined && it.facing !== 1 && it.facing !== -1) errs.push(`${tag}：facing 只能是 1（朝右）或 -1（朝左）`);
      if (it.phase !== undefined && !in01(it.phase)) errs.push(`${tag}：phase 要在 0~1 之间`);
      if (it.hold !== undefined) {
        if (e.meta.kind !== 'character') errs.push(`${tag}：只有角色能 hold`);
        else if (!lib[it.hold] || lib[it.hold].meta.kind !== 'prop') errs.push(`${tag}：hold 的 ${it.hold} 不是道具（${style} 里有：${names('prop')}）`);
      }
    });
    return errs;
  }

  function checkSay(it) {
    const errs = [];
    for (const key of Object.keys(it)) if (!SAY_KEYS.includes(key)) errs.push(`不认识 ${key}`);
    if (typeof it.say !== 'string' || !it.say.trim()) errs.push('say 缺字（要写出来的拟声字，如「喵！」）');
    if (!isPt(it.at)) errs.push('at 要是 [x, y] 两个数字');
    if (it.from !== undefined && !in01(it.from)) errs.push('from 要在 0~1 之间（这一幕里什么时候出现）');
    if (it.until !== undefined && !in01(it.until)) errs.push('until 要在 0~1 之间（什么时候消失）');
    if (in01(it.from) && in01(it.until) && it.from >= it.until) errs.push('from 要小于 until');
    if (it.size !== undefined && !(isNum(it.size) && it.size > 0)) errs.push('size 要是正数（字号）');
    return errs;
  }

  // ---------- 画一幕 ----------
  function poseAt(it, meta, p) {
    if (typeof it.pose === 'string') return it.pose;
    if (Array.isArray(it.pose)) {
      for (const s of it.pose) if (s.until === undefined || p < s.until) return s.pose;
      return it.pose[it.pose.length - 1].pose;
    }
    return meta.poses[0];
  }

  function placeAt(it, p) {
    if (it.at) return { x: it.at[0], y: it.at[1], moved: 0, dir: 0 };
    if (!it.from) return { x: 0, y: 0, moved: 0, dir: 0 };   // 满屏效果（下雨）不用位置
    const [b0, b1] = it.between || [0, 1];
    const u = EASES[it.ease || 'linear'](Math.max(0, Math.min(1, (p - b0) / (b1 - b0))));
    const dx = it.to[0] - it.from[0], dy = it.to[1] - it.from[1];
    return { x: it.from[0] + dx * u, y: it.from[1] + dy * u, moved: Math.hypot(dx, dy) * u, dir: Math.sign(dx) };
  }

  function drawShot(k, film, slide, p) {
    const lib = elements[film.style] || {};
    const shot = slide.scene;
    const localT = p * slide.duration;
    const bg = typeof shot.background === 'string' ? { name: shot.background } : shot.background;
    const bgEl = lib[bg.name];
    const ground = isNum(shot.ground) ? shot.ground : (bgEl.meta.ground || DEFAULT_GROUND);
    const bgOpts = Object.assign({}, bg, { ground, phase: (localT * 0.5) % 1 });
    delete bgOpts.name;
    k.g.save(); bgEl.draw(k, k.W / 2, ground, bgOpts); k.g.restore();

    for (const it of shot.items) {
      if ('say' in it) { drawSay(k, it, p); continue; }
      if (it.show && (p < it.show[0] || p > it.show[1])) continue;
      const e = lib[it.el];
      const pos = placeAt(it, p);
      const pose = poseAt(it, e.meta, p);
      const scale = it.scale || 1;
      const stride = (e.meta.stride || {})[pose];
      let phase = it.phase;
      if (phase === undefined) {
        // 腿按走过的距离摆（脚不打滑）；可走得太慢时腿也不能慢成慢动作，最低按自然步频的 60% 摆（宁可轻微滑步）
        const natural = CADENCE[pose] || 1.25;
        const byDist = stride && pos.moved > 0 ? pos.moved / (stride * scale) : 0;
        phase = (stride ? Math.max(byDist, localT * natural * 0.6) : localT * natural) % 1;
      }
      const opts = { scale, facing: it.facing || pos.dir || 1, pose, phase, ground, t: localT, p };
      for (const key of e.meta.params) if (key in it) opts[key] = it[key];
      if (it.hold) opts.hold = heldDrawer(k, lib[it.hold], localT);
      k.g.save(); e.draw(k, pos.x, pos.y, opts); k.g.restore();
    }
  }

  // 角色在自己的坐标系里（已平移、缩放、翻转）调 hold(k, 手的 x, 手的 y)，道具的握点对准手
  function heldDrawer(k, prop, localT) {
    return (kk, hx, hy) => {
      kk.g.save();
      prop.draw(kk, hx, hy + prop.meta.grip, { scale: 1, facing: 1, pose: prop.meta.poses[0], phase: (localT * 1.25) % 1, held: true });
      kk.g.restore();
    };
  }

  function drawSay(k, it, p) {
    if (p < (it.from ?? 0) || p > (it.until ?? 1)) return;
    const st = k.style;
    k.g.save();
    if (st && typeof st.say === 'function') st.say(k, it.say, it.at[0], it.at[1], it.size || 30);
    else {
      k.g.fillStyle = '#241f1a'; k.g.font = `bold ${it.size || 30}px ${SF.FONT_SERIF}`;
      k.g.fillText(it.say, it.at[0], it.at[1]);
    }
    k.g.restore();
  }

  // 只放一个元件的一格小片（总览图、测试用）：不注册，直接交给 renderAt
  function previewFilm(style, name, pose, extra = {}) {
    const lib = elements[style] || {};
    const e = lib[name];
    const bgName = e.meta.kind === 'background' ? name : (extra.background || Object.keys(lib).find(n => lib[n].meta.kind === 'background'));
    const ground = extra.ground || 470;
    const items = [];
    if (e.meta.kind !== 'background') {
      const scale = extra.scale || Math.min(3, 330 / e.meta.height);
      items.push({ el: name, pose, at: [400, ground], scale, phase: extra.phase ?? 0.25, ...(extra.hold ? { hold: extra.hold } : {}), ...(extra.look ? { look: extra.look } : {}) });
    }
    const bg = e.meta.kind === 'background' ? name : { name: bgName, ...(extra.bgParams || {}) };
    return {
      key: 'preview', name: `${name} · ${pose}`, style,
      slides: [{ type: 'scene', duration: 2, label: `${name} · ${pose}`, scene: { background: bg, ground, items } }]
    };
  }

  Object.assign(SF, { PARAM, CADENCE, paceWarnings, elements, registerElement, getElement, validateShot, drawShot, previewFilm, ELEMENT_KINDS: KINDS, EASES });
})(window);
