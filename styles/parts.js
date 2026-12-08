// 画风共用的形状：人的骨架和姿势、动物、道具、场景件。
// 这里只管「形状」，颜色和线条粗细由画风传进来的 paint 决定（见 styles/stickman.js、styles/silhouette.js）。
// 坐标都在元件自己的坐标系里：原点是脚底（底部）中点，朝右（+x）为前方，往上是负 y。
// 规矩：画线只用 k.rc 和 k.o()（经 paint），不用 Math.random。
(function () {
  'use strict';
  const PI = Math.PI;

  // 平移到 (x, y)，按 scale 缩放，facing=-1 时左右翻转
  function place(k, x, y, opts, fn) {
    const s = opts.scale || 1;
    k.g.save(); k.g.translate(x, y); k.g.scale((opts.facing || 1) * s, s);
    fn();
    k.g.restore();
  }

  // 固定种子的小随机（雨点位置之类），和帧号无关
  function fixed(seed) {
    let a = seed * 2654435761;
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- 人：骨架＋姿势 ----------
  // 角度一律从「竖直朝下」量起，正值往前（+x）转；π 是竖直朝上。
  // legs/arms 的第 0 条是近侧（画在身前），第 1 条是远侧。
  const PERSON_POSES = ['stand', 'walk', 'run', 'wave', 'fall', 'bow', 'sit', 'point'];

  function poseAngles(pose, phase) {
    const s = Math.sin(phase * 2 * PI), c = Math.cos(phase * 2 * PI);
    switch (pose) {
      case 'walk': {
        const a = 0.42 * s;
        return {
          lean: 0.04, lift: 2 * Math.abs(c),
          legs: [[a, a - 0.55 * Math.max(0, c)], [-a, -a - 0.55 * Math.max(0, -c)]],
          arms: [[-0.4 * s, -0.4 * s + 0.25], [0.4 * s, 0.4 * s + 0.25]]
        };
      }
      case 'run': {
        // 两条腿不能对称地前后摆（看起来像一直劈着叉）：往前收的那条腿（恢复腿）膝盖大幅弯、脚跟往屁股收，
        // 从支撑腿旁边经过再迈出去；往后蹬的那条腿（支撑腿）基本伸直。用大腿的摆动方向（c 的正负）区分两条腿。
        const a = 0.85 * s;
        const fold = v => 0.2 + 1.7 * Math.max(0, v);           // v>0：这条腿正往前收
        return {
          lean: 0.32, lift: 10 * Math.abs(c),
          legs: [[a + 0.15 * Math.max(0, c), a - fold(c)], [-a + 0.15 * Math.max(0, -c), -a - fold(-c)]],
          arms: [[-0.8 * s, -0.8 * s + 1.5], [0.8 * s, 0.8 * s + 1.5]]
        };
      }
      case 'wave':
        return {
          lean: -0.03, lift: 0,
          legs: [[0.1, 0.06], [-0.1, -0.06]],
          arms: [[1.95, 2.65 + 0.45 * s], [-0.3, -0.15]]
        };
      case 'point':
        return {
          lean: 0.06, lift: 0,
          legs: [[0.2, 0.14], [-0.16, -0.1]],
          arms: [[1.55, 1.6], [-0.25, -0.12]]
        };
      case 'bow':
        return {
          lean: 0.95, lift: 0, look: 0.45,
          legs: [[-0.02, -0.02], [-0.08, -0.06]],
          arms: [[-0.05, 0.05], [-1.0, -0.4]]
        };
      case 'sit':
        return {
          lean: -0.06, lift: 0,
          legs: [[1.52, 0.06], [1.42, -0.02]],
          arms: [[0.45, 1.35], [0.25, 1.25]]
        };
      case 'fall':
        // 仰面滑倒：身子往后躺平，两腿朝前翘起，手乱挥
        return {
          lean: -1.38, lift: 0, mood: 'o',
          legs: [[2.25 + 0.1 * s, 2.6], [1.85 - 0.1 * s, 2.15]],
          arms: [[2.7 + 0.35 * s, 3.1], [2.0 - 0.35 * s, 2.5]]
        };
      default:   // stand
        return {
          lean: 0.0, lift: 0,
          legs: [[0.09, 0.05], [-0.09, -0.05]],
          arms: [[0.32, 0.18], [-0.32, -0.18]]
        };
    }
  }

  // 按尺寸和姿势算出各关节；最低的脚／膝／胯／头底落在 y=0（摔倒时躺在地上、坐下时脚踩地）
  function skeleton(dim, pose, phase) {
    const a = poseAngles(pose, phase);
    const seg = (from, ang, L) => [from[0] + L * Math.sin(ang), from[1] + L * Math.cos(ang)];
    const hip = [pose === 'bow' ? -10 : 0, 0];
    const legs = a.legs.map(([u, l]) => { const kn = seg(hip, u, dim.legU); return [hip, kn, seg(kn, l, dim.legL)]; });
    const up = ang => [Math.sin(ang), -Math.cos(ang)];
    const u = up(a.lean);
    const sh = [hip[0] + u[0] * dim.torso, hip[1] + u[1] * dim.torso];
    const hu = up(a.lean + (a.look || 0));
    const head = [sh[0] + hu[0] * (dim.neck + dim.headR), sh[1] + hu[1] * (dim.neck + dim.headR)];
    const arms = a.arms.map(([au, al]) => { const el = seg(sh, au, dim.armU); return [sh, el, seg(el, al, dim.armL)]; });
    const low = Math.max(hip[1], head[1] + dim.headR, ...legs.flatMap(l => [l[1][1], l[2][1]]));
    const dy = -low - a.lift;
    const mv = p => [p[0], p[1] + dy];
    return {
      hip: mv(hip), shoulder: mv(sh), head: mv(head), lean: a.lean, mood: a.mood || 'smile', look: a.look || 0,
      legs: legs.map(l => l.map(mv)), arms: arms.map(l => l.map(mv))
    };
  }

  function limb(k, pt, pts, w) { k.rc.linearPath(pts, pt.line(w)); }

  // ---------- 外貌 look：发型、衣服、帽子 ----------
  // 八个姿势共用一套骨架；头发、裙子按骨架里头的位置和朝向现算，不为每种外貌重做动作。
  // 不写 look（或写了但都是默认）= 原来的样子，一个像素不变。
  const LOOK = {
    hair: ['none', 'short', 'long', 'ponytail', 'twintails', 'bun'],
    outfit: ['plain', 'pants', 'skirt', 'dress']
  };
  const LOOK_KEYS = ['hair', 'outfit', 'hat'];
  function checkLook(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return ["look 要是对象，如 { hair: 'long', outfit: 'skirt', hat: false }"];
    const errs = [];
    for (const key of Object.keys(v)) if (!LOOK_KEYS.includes(key)) errs.push(`look 不认识 ${key}（能写：${LOOK_KEYS.join(' / ')}）`);
    for (const key of ['hair', 'outfit']) {
      if (v[key] !== undefined && !LOOK[key].includes(v[key])) errs.push(`look.${key} 不支持 ${JSON.stringify(v[key])}（能写：${LOOK[key].join(' / ')}）`);
    }
    if (v.hat !== undefined && typeof v.hat !== 'boolean') errs.push('look.hat 只能是 true / false');
    return errs;
  }

  // 人。dim 是尺寸；art 决定画风细节：'stick' 火柴人（白脸有表情）、'shadow' 剪影（实心外套）
  function person(k, pt, opts, dim, art) {
    const sk = skeleton(dim, opts.pose, opts.phase || 0);
    const look = opts.look || {};
    const hair = look.hair || 'none', outfit = look.outfit || 'plain';
    // 帽子：写了就听它的；没写时，有发型就不戴（不然头发被帽子盖住），没发型保持原样（剪影大人戴礼帽）
    const hat = typeof look.hat === 'boolean' ? look.hat : (hair === 'none' && !!dim.brim);
    const shadow = art === 'shadow';
    const skirted = outfit === 'skirt' || outfit === 'dress';
    const [nearLeg, farLeg] = sk.legs, [nearArm, farArm] = sk.arms;
    let lw = dim.legW;
    if (outfit === 'pants') lw = shadow ? dim.legW + 5 : dim.legW + 3.4;    // 裤腿比光腿粗
    else if (skirted && shadow) lw = dim.legW * 0.75;                      // 裙子下面露细腿
    const aw = dim.armW;
    const env = hairEnv(sk, opts);
    if (hair !== 'none' && !shadow) stickHairBack(k, pt, sk, dim.headR, hair, env);
    limb(k, pt, farArm, aw);
    limb(k, pt, farLeg, lw);
    if (shadow) shadowBody(k, pt, sk, dim, outfit);
    else k.rc.line(sk.hip[0], sk.hip[1], sk.shoulder[0], sk.shoulder[1], pt.line(dim.legW));
    limb(k, pt, nearLeg, lw);
    if (!shadow && outfit !== 'plain') stickOutfit(k, pt, sk, dim, outfit);
    if (shadow) {
      shadowHead(k, pt, sk, dim, { pigtails: dim.pigtails && hair === 'none', hat: hat && hair === 'none' });
      if (hair !== 'none') shadowHair(k, pt, sk, dim.headR, hair, env);
      if (hat && hair !== 'none') shadowHat(k, pt, sk, dim.headR);
    } else {
      stickHead(k, pt, sk, dim);
      if (hair !== 'none') stickHairFront(k, pt, sk, dim.headR, hair, env);
      if (hat) stickHat(k, pt, sk, dim.headR);
    }
    limb(k, pt, nearArm, aw);
    if (opts.hold) opts.hold(k, nearArm[2][0], nearArm[2][1]);
  }

  // 火柴人的头：脖子接到肩上，五官跟着身子一起转（躺下时脸朝天，鞠躬时脸朝下），不会像头掉下来
  function stickHead(k, pt, sk, dim) {
    const [x, y] = sk.head, r = dim.headR;
    const [sx, sy] = sk.shoulder, dx = x - sx, dy = y - sy, L = Math.hypot(dx, dy) || 1;
    k.rc.line(sx, sy, x - (dx / L) * r, y - (dy / L) * r, pt.line(dim.legW));
    k.rc.circle(x, y, r * 2, pt.skin());
    const ey = sk.look ? 6 : 0;
    const er = sk.mood === 'o' ? 7 : 5;
    k.g.save(); k.g.translate(x, y); k.g.rotate(sk.lean + sk.look);
    k.rc.circle(6, -4 + ey, er, pt.ink());
    k.rc.circle(19, -4 + ey, er, pt.ink());
    if (sk.mood === 'o') k.rc.circle(10, 12, 8, pt.ink());
    else k.rc.curve([[0, 9 + ey], [9, 15 + ey], [18, 7 + ey]], pt.line(2.4));
    k.g.restore();
  }

  function coat(k, pt, sk, dim) {
    const [hx, hy] = sk.hip, [sx, sy] = sk.shoulder;
    const ux = sx - hx, uy = sy - hy, L = Math.hypot(ux, uy) || 1;
    const u = [ux / L, uy / L], n = [-u[1], u[0]];
    const w0 = dim.coatTop, w1 = dim.coatHem, hem = dim.coatLen;
    const P = (b, s, w) => [b[0] + n[0] * w * s, b[1] + n[1] * w * s];
    const hemBase = [hx - u[0] * hem, hy - u[1] * hem];
    k.rc.polygon([P(sk.shoulder, 1, w0), P(sk.shoulder, -1, w0), P(hemBase, -1, w1), P(hemBase, 1, w1)], pt.skin());
  }

  // 身子的方向（胯→肩）和裙摆的方向（胯→两膝中点），裙摆宽度够盖住两条大腿
  function bodyAxes(sk, dim) {
    const [hx, hy] = sk.hip, [sx, sy] = sk.shoulder;
    const L = Math.hypot(sx - hx, sy - hy) || 1;
    const u = [(sx - hx) / L, (sy - hy) / L];
    const k0 = sk.legs[0][1], k1 = sk.legs[1][1];
    const mx = (k0[0] + k1[0]) / 2 - hx, my = (k0[1] + k1[1]) / 2 - hy, M = Math.hypot(mx, my) || 1;
    const d = [mx / M, my / M];
    const spread = Math.abs((k0[0] - k1[0]) * -d[1] + (k0[1] - k1[1]) * d[0]);
    return { u, n: [-u[1], u[0]], d, dn: [-d[1], d[0]], spread, len: dim.legU };
  }
  const off = (b, dir, t, nrm, w) => [b[0] + dir[0] * t + nrm[0] * w, b[1] + dir[1] * t + nrm[1] * w];

  // 剪影的衣服：plain 长外套（原样）；pants 短上衣＋粗裤腿；skirt 收腰上衣＋梯形半裙；dress 一整块连衣裙
  function shadowBody(k, pt, sk, dim, outfit) {
    if (outfit === 'plain') { coat(k, pt, sk, dim); return; }
    const A = bodyAxes(sk, dim), w0 = dim.coatTop, hip = sk.hip, sh = sk.shoulder;
    const T = dim.torso;
    if (outfit === 'pants') {
      k.rc.polygon([off(sh, A.u, 0, A.n, w0), off(sh, A.u, 0, A.n, -w0), off(hip, A.u, -3, A.n, -(w0 + 2)), off(hip, A.u, -3, A.n, w0 + 2)], pt.skin());
      return;
    }
    const hemW = Math.max(dim.coatHem + 3, A.spread / 2 + dim.legW + 4);
    const hemT = A.len * 0.95;
    const waist = [off(hip, A.u, T * 0.3, A.n, w0 * 0.62), off(hip, A.u, T * 0.3, A.n, -w0 * 0.62)];
    const skirt = [off(hip, A.d, hemT, A.dn, -hemW), off(hip, A.d, hemT, A.dn, hemW)];
    // 两个方向的法线朝向可能相反：让裙摆的「左右」跟腰的左右对上，不交叉
    const sameSide = A.n[0] * A.dn[0] + A.n[1] * A.dn[1] > 0;
    const [hemA, hemB] = sameSide ? [skirt[1], skirt[0]] : skirt;
    if (outfit === 'dress') {
      k.rc.polygon([off(sh, A.u, 0, A.n, w0), waist[0], hemA, hemB, waist[1], off(sh, A.u, 0, A.n, -w0)], pt.skin());
    } else {
      k.rc.polygon([off(sh, A.u, 0, A.n, w0), off(sh, A.u, 0, A.n, -w0), waist[1], waist[0]], pt.skin());
      k.rc.polygon([off(hip, A.u, T * 0.34, A.n, w0 * 0.66), hemA, hemB, off(hip, A.u, T * 0.34, A.n, -w0 * 0.66)], pt.skin());
    }
  }

  // 火柴人的衣服：裤子＝粗腿＋腰带一横；裙子＝腰到膝的三角形；连衣裙＝肩到膝的三角形
  function stickOutfit(k, pt, sk, dim, outfit) {
    const A = bodyAxes(sk, dim), hip = sk.hip;
    if (outfit === 'pants') {
      k.rc.line(...off(hip, A.u, 4, A.n, 10), ...off(hip, A.u, 4, A.n, -10), pt.line(4));
      return;
    }
    const hemW = Math.max(26, A.spread / 2 + 10);
    const top = outfit === 'dress' ? sk.shoulder : off(hip, A.u, dim.torso * 0.3, A.n, 0);
    k.rc.polygon([top, off(hip, A.d, A.len * 0.95, A.dn, hemW), off(hip, A.d, A.len * 0.95, A.dn, -hemW)], pt.cloth());
  }

  function shadowHead(k, pt, sk, dim, wear) {
    const [x, y] = sk.head, r = dim.headR;
    const [sx, sy] = sk.shoulder;
    k.rc.line(sx, sy, x, y, pt.line(dim.armW + 2));
    k.rc.circle(x, y, r * 2, pt.skin());
    // 鼻尖：朝哪边一眼看得出
    const a = sk.lean + sk.look;
    const fx = Math.cos(a), fy = Math.sin(a);
    k.rc.polygon([[x + fx * (r - 3) - fy * 4, y + fy * (r - 3) - 4], [x + fx * (r + 6), y + fy * (r + 6) + 2], [x + fx * (r - 3), y + fy * (r - 3) + 5]], pt.skin());
    if (wear.pigtails) {
      for (const [dx, dy] of [[-r * 0.9, -r * 0.5], [-r * 0.2, -r * 1.05]]) {
        const bx = x + dx * Math.cos(a) - dy * Math.sin(a), by = y + dx * Math.sin(a) + dy * Math.cos(a);
        k.rc.circle(bx, by, r * 0.9, pt.skin());
      }
    }
    if (wear.hat) shadowHat(k, pt, sk, r);
  }

  // 礼帽，让大人剪影一眼是个人
  function shadowHat(k, pt, sk, r) {
    const [x, y] = sk.head, a = sk.lean + sk.look;
    const tx = x - Math.sin(-a) * 0, ty = y;
    k.g.save(); k.g.translate(tx, ty); k.g.rotate(a);
    k.rc.line(-r - 5, -r + 4, r + 7, -r + 4, pt.line(4));
    k.rc.rectangle(-r + 2, -r - 16, 2 * r - 4, 20, pt.skin());
    k.g.restore();
  }
  function stickHat(k, pt, sk, r) {
    const [x, y] = sk.head;
    k.g.save(); k.g.translate(x, y); k.g.rotate(sk.lean + sk.look);
    k.rc.line(-r - 8, -r + 6, r + 8, -r + 6, pt.line(3.5));
    k.rc.rectangle(-r * 0.7, -r - 26, r * 1.4, 32, pt.dark());
    k.g.restore();
  }

  // ---------- 头发 ----------
  // 头的局部坐标（以头半径为单位，+x 朝脸前、-y 朝头顶）随头转；发丝从头上长出来，再受重力、迎面风拉，碰到地面就贴地铺开。
  function headFrame(sk, r) {
    const a = sk.lean + sk.look, c = Math.cos(a), s = Math.sin(a), [hx, hy] = sk.head;
    return {
      a,
      at: (x, y) => [hx + (x * c - y * s) * r, hy + (x * s + y * c) * r],
      dir: (x, y) => [x * c - y * s, x * s + y * c],
      arc: (t0, t1, R, n = 10) => Array.from({ length: n + 1 }, (_, i) => {
        const t = t0 + (t1 - t0) * i / n; return [hx + Math.cos(t + a) * R * r, hy + Math.sin(t + a) * R * r];
      })
    };
  }
  function hairEnv(sk, opts) {
    const pose = opts.pose, ph = opts.phase || 0;
    const wind = { run: 1.5, walk: 0.35 }[pose] || 0;
    const flutter = { run: 0.22, walk: 0.1 }[pose] || 0;
    return { wind, flutter, ph, away: Math.sign(sk.head[0] - sk.hip[0]) || -1 };
  }
  // 一绺头发：从 p0 沿 d0 出发，每一段往（重力＋风）拐一点
  function strand(p0, d0, L, env, n = 8, stiff = 0.3, floor = -1.5) {
    const pts = [p0];
    let [x, y] = p0, [dx, dy] = d0;
    for (let i = 1; i <= n; i++) {
      const f = env.flutter * Math.sin(env.ph * 4 * PI + i * 0.8);
      let px = -env.wind, py = 1;
      [px, py] = [px * Math.cos(f) - py * Math.sin(f), px * Math.sin(f) + py * Math.cos(f)];
      const pl = Math.hypot(px, py);
      dx += (px / pl - dx) * stiff; dy += (py / pl - dy) * stiff;
      const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      x += dx * L / n; y += dy * L / n;
      if (y > floor) { y = floor; dy = 0; dx = env.away; }   // 碰地：贴着地面往离身子的方向铺
      pts.push([x, y]);
    }
    return pts;
  }
  // 辫子：从扎的地方沿头的方向伸出去；头歪得越多，起头越早往下垂（鞠躬时不朝天翘）
  function tail(F, x, y, dx, dy, L, env) {
    const d = F.dir(dx, dy), dl = Math.hypot(...d), g = 0.15 + 0.6 * Math.min(1, Math.abs(F.a));
    const d0 = [d[0] / dl * (1 - g), d[1] / dl * (1 - g) + g], l0 = Math.hypot(...d0);
    return strand(F.at(x, y), [d0[0] / l0, d0[1] / l0], L, env, 8, 0.34, -L * 0.12);
  }

  // 发丝变成有宽度的一片：w0 起头宽、w1 末梢宽
  function ribbon(pts, w0, w1) {
    const L = pts.length - 1, left = [], right = [];
    pts.forEach((p, i) => {
      const q = pts[Math.min(L, i + 1)], o = pts[Math.max(0, i - 1)];
      const tx = q[0] - o[0], ty = q[1] - o[1], tl = Math.hypot(tx, ty) || 1;
      const w = w0 + (w1 - w0) * i / L;
      left.push([p[0] - ty / tl * w, p[1] + tx / tl * w]); right.push([p[0] + ty / tl * w, p[1] - tx / tl * w]);
    });
    return left.concat(right.reverse());
  }

  // 各发型的形状（头半径单位）。cap：头顶那片从前额（角度 t0）绕到后脑（t1）
  const HAIR = {
    short: { cap: [-0.45, -PI - 0.75] },
    long: { cap: [-0.5, -PI - 0.1], len: 3.6 },
    ponytail: { cap: [-0.5, -PI - 0.15], tails: [[-0.95, -0.55, -1, 0.15, 2.7]] },
    twintails: { cap: [-0.5, -PI - 0.15], tails: [[-0.7, -0.8, -1, -0.25, 2.3], [0.5, -0.9, 1, -0.35, 2.3]] },
    bun: { cap: [-0.5, -PI - 0.15], bun: [-0.25, -1.25, 0.68] }
  };

  // 过肩长发那一片：外沿从后脑、内沿从后颈往下垂，末梢收在一起
  function longMass(F, L, env) {
    // 起头方向大半是重力（世界朝下），小半跟头往后散开：鞠躬时从头顶垂下来，站着时在背后微微张开
    const back = F.dir(-0.6, 1), d0 = [back[0] * 0.3, back[1] * 0.3 + 0.7], dl = Math.hypot(...d0);
    // 低头越多，外沿的发根越往头顶挪（鞠躬时头顶朝前，长发从那里垂下来盖住脸）
    const t = -PI - 0.1 + Math.max(0, F.a) * 1.3;
    const out = strand(F.at(Math.cos(t) * 1.13, Math.sin(t) * 1.13), [d0[0] / dl, d0[1] / dl], L, env);
    const inn = strand(F.at(-0.25, 0.85), [0, 1], L * 0.9, env, 8, 0.3, -L * 0.22);   // 内沿贴地高一点，躺下时头发还有厚度
    const tip = out[out.length - 1], tip2 = inn[inn.length - 1];
    return [...out, [(tip[0] + tip2[0]) / 2, (tip[1] + tip2[1]) / 2 + 2], ...inn.reverse()];
  }

  function shadowHair(k, pt, sk, r, hair, env) {
    const F = headFrame(sk, r), h = HAIR[hair];
    const cap = F.arc(h.cap[0], h.cap[1], 1.16);
    if (hair === 'short') {
      // 齐耳短发：后脑往下包到耳根，发梢微微翘出
      k.rc.polygon([...cap, F.at(-0.95, 0.75), F.at(-0.2, 0.35), F.at(0.35, -0.2)], pt.skin());
      return;
    }
    if (hair === 'long') { k.rc.polygon([...cap, ...longMass(F, r * h.len, env), F.at(0.2, -0.2)], pt.skin()); return; }
    k.rc.polygon([...cap, F.at(-0.4, 0.4), F.at(0.3, -0.1)], pt.skin());
    for (const [x, y, dx, dy, len] of h.tails || []) {
      k.rc.polygon(ribbon(tail(F, x, y, dx, dy, r * len, env), r * 0.32, r * 0.1), pt.skin());
      k.rc.circle(...F.at(x, y), r * 0.7, pt.skin());                  // 扎头发的那一团
    }
    if (h.bun) k.rc.circle(...F.at(h.bun[0], h.bun[1]), r * h.bun[2] * 2, pt.skin());
  }

  // 火柴人：头后面的长发、辫子先画（被白脸盖住根部），头顶那片和发髻后画
  function stickHairBack(k, pt, sk, r, hair, env) {
    const F = headFrame(sk, r), h = HAIR[hair];
    if (hair === 'long') k.rc.polygon([...F.arc(-1.2, -PI - 0.1, 1.08, 6), ...longMass(F, r * 3.3, env)], pt.dark());
  }
  function stickHairFront(k, pt, sk, r, hair, env) {
    const F = headFrame(sk, r), h = HAIR[hair];
    // 辫子画在脸后面会被白脸挡住（鞠躬时整根看不见），所以画在头上面
    for (const [x, y, dx, dy, len] of h.tails || []) k.rc.polygon(ribbon(tail(F, x, y, dx, dy, r * len * 0.8, env), r * 0.2, r * 0.05), pt.dark());
    const t0 = Math.max(h.cap[0], -0.8) - 0.3, t1 = hair === 'short' ? -PI - 0.5 : h.cap[1] - 0.2;
    // 头顶一片：外圈贴着头，内圈往里收，像一顶发帽
    k.rc.polygon([...F.arc(t0, t1, 1.08), ...F.arc(t1, t0, 0.72)], pt.dark());
    for (const [x, y] of (h.tails || []).map(t => [t[0], t[1]])) k.rc.circle(...F.at(x * 1.05, y * 1.05), r * 0.38, pt.ink());
    if (h.bun) k.rc.circle(...F.at(h.bun[0], h.bun[1] * 0.98), r * h.bun[2] * 1.5, pt.dark());
  }

  // ---------- 动物（侧面，朝右） ----------
  function legsOf(k, pt, list, w) { for (const [x0, y0, x1, y1] of list) k.rc.line(x0, y0, x1, y1, pt.line(w)); }
  const leg = (x, top, ang, len) => [x, top, x + len * Math.sin(ang), top + len * Math.cos(ang)];

  function ears(k, pt, hx, hy, r, list) {
    for (const [a, b, c] of list) k.rc.polygon([[hx + a[0] * r, hy + a[1] * r], [hx + b[0] * r, hy + b[1] * r], [hx + c[0] * r, hy + c[1] * r]], pt.skin());
  }

  function eye(k, pt, x, y, d = 5) { if (pt.face) k.rc.circle(x, y, d, pt.ink()); }

  function cat(k, pt, opts) {
    const s = Math.sin((opts.phase || 0) * 2 * PI), pose = opts.pose;
    if (pose === 'sit') {
      k.rc.curve([[-26, -6], [-48, -4], [-54, -18], [-46, -30]], pt.line(6));
      k.rc.ellipse(-6, -22, 50, 42, pt.skin());
      k.rc.ellipse(10, -42, 30, 50, pt.skin());
      legsOf(k, pt, [[8, -24, 8, 0], [17, -24, 18, 0]], 4);
      catHead(k, pt, 14, -74);
      return;
    }
    const run = pose === 'run';
    const e = (s + 1) / 2;
    const bodyY = run ? -32 - 6 * e : -36, bodyW = run ? 86 : 72, bodyH = run ? 28 : 32, top = bodyY + 8;
    const len = -top;
    let far, near;
    if (run) {
      const b = -(0.15 + 0.8 * e), f = 0.15 + 0.8 * e;
      far = [leg(-24, top, b + 0.2, len), leg(28, top, f - 0.2, len)];
      near = [leg(-30, top, b, len), leg(22, top, f, len)];
    } else {
      const a = pose === 'walk' ? 0.38 * s : 0.04;
      far = [leg(-20, top, -a, len), leg(28, top, a, len)];
      near = [leg(-28, top, a, len), leg(20, top, -a, len)];
    }
    legsOf(k, pt, far, 4);
    if (run) k.rc.curve([[-38, bodyY - 2], [-60, bodyY - 12], [-82, bodyY - 8]], pt.line(6));
    else k.rc.curve([[-34, bodyY - 4], [-54, bodyY - 16], [-52, bodyY - 40], [-42, bodyY - 48]], pt.line(6));
    k.rc.ellipse(0, bodyY, bodyW, bodyH, pt.skin());
    legsOf(k, pt, near, 4);
    catHead(k, pt, bodyW / 2 + 2, bodyY - 18);
  }
  function catHead(k, pt, hx, hy) {
    ears(k, pt, hx, hy, 16, [[[-0.85, -0.45], [-0.65, -1.55], [-0.05, -0.85]], [[0.15, -0.9], [0.8, -1.55], [0.95, -0.35]]]);
    k.rc.circle(hx, hy, 34, pt.skin());
    eye(k, pt, hx + 8, hy - 3);
    if (pt.face) k.rc.circle(hx + 15, hy + 4, 4, pt.ink());
    for (const dy of [-1, 4]) k.rc.line(hx + 12, hy + 5, hx + 30, hy + 2 + dy * 1.6, pt.line(1.2));
  }

  // 狗和狼共用一副身子：狗是细尾巴＋耷拉耳，狼是蓬松大尾巴＋竖耳长嘴
  function canine(k, pt, opts, wolf) {
    const s = Math.sin((opts.phase || 0) * 2 * PI), pose = opts.pose;
    const head = wolf ? wolfHead : dogHead;
    if (pose === 'sit') {
      if (wolf) wolfTail(k, pt, -30, -8, 0, true);
      else k.rc.curve([[-30, -6], [-54, -6], [-62, -16]], pt.line(7));
      k.rc.ellipse(-10, -28, 62, 56, pt.skin());
      k.rc.ellipse(12, -56, 40, 68, pt.skin());
      legsOf(k, pt, [[10, -30, 10, 0], [22, -30, 23, 0]], 6);
      head(k, pt, 24, -100, s);
      return;
    }
    const run = pose === 'run';
    const e = (s + 1) / 2;
    const bodyY = run ? -46 - 6 * e : -54, bodyW = run ? 112 : 100, bodyH = run ? 36 : 40, top = bodyY + 12;
    const len = -top;
    let far, near;
    if (run) {
      const b = -(0.15 + 0.75 * e), f = 0.15 + 0.75 * e;
      far = [leg(-34, top, b + 0.2, len), leg(40, top, f - 0.2, len)];
      near = [leg(-42, top, b, len), leg(32, top, f, len)];
    } else {
      const a = pose === 'walk' ? 0.36 * s : 0.03;
      far = [leg(-30, top, -a, len), leg(40, top, a, len)];
      near = [leg(-40, top, a, len), leg(30, top, -a, len)];
    }
    legsOf(k, pt, far, 6);
    const wag = pose === 'stand' ? 0 : 6 * s;
    if (wolf) wolfTail(k, pt, -bodyW / 2 + 6, bodyY - 4, wag, false, run);
    else k.rc.curve([[-bodyW / 2 + 4, bodyY - 6], [-bodyW / 2 - 12, bodyY - 22], [-bodyW / 2 - 8 + wag, bodyY - 40]], pt.line(7));
    k.rc.ellipse(0, bodyY, bodyW, bodyH, pt.skin());
    legsOf(k, pt, near, 6);
    head(k, pt, bodyW / 2 + 6, bodyY - 26, s);
  }
  function dog(k, pt, opts) { canine(k, pt, opts, false); }
  function wolf(k, pt, opts) { canine(k, pt, opts, true); }

  function dogHead(k, pt, hx, hy) {
    k.rc.circle(hx, hy, 40, pt.skin());
    k.rc.ellipse(hx + 22, hy + 7, 32, 20, pt.skin());
    if (pt.face) k.rc.circle(hx + 37, hy + 2, 8, pt.ink());
    eye(k, pt, hx + 8, hy - 6);
    // 耷拉的大耳朵：从头顶往后甩出去再垂下来，耳朵尖露在头的轮廓外，剪影里也看得见（垂太低会和身子连成一片）
    k.rc.polygon([[hx - 4, hy - 20], [hx + 6, hy - 16], [hx - 8, hy - 2], [hx - 24, hy + 6], [hx - 36, hy + 2], [hx - 32, hy - 10], [hx - 18, hy - 20]], pt.dark());
  }
  // 狼头：竖起来的尖耳朵＋又长又窄的嘴筒，剪影里也认得出
  function wolfHead(k, pt, hx, hy) {
    k.rc.polygon([[hx - 14, hy - 12], [hx - 6, hy - 40], [hx + 4, hy - 16]], pt.skin());
    k.rc.circle(hx, hy, 36, pt.skin());
    k.rc.polygon([[hx + 10, hy - 8], [hx + 44, hy + 2], [hx + 44, hy + 12], [hx + 8, hy + 14]], pt.skin());
    if (pt.face) {
      k.rc.circle(hx + 44, hy + 6, 8, pt.ink());
      eye(k, pt, hx + 6, hy - 4);
    } else k.rc.circle(hx + 44, hy + 6, 9, pt.skin());
  }
  // 狼尾：又大又蓬，往后下方垂、尾尖微翘；跑起来往后平飘
  function wolfTail(k, pt, x, y, wag, sitting, run) {
    const pts = sitting
      ? [[x, y - 6], [x - 34, y - 2], [x - 58, y - 6], [x - 66, y - 16], [x - 50, y - 22], [x - 20, y - 18]]
      : run
        ? [[x, y - 10], [x - 30, y - 18], [x - 62, y - 18 + wag], [x - 74, y - 10 + wag], [x - 52, y - 2], [x - 18, y + 2]]
        : [[x, y - 10], [x - 22, y], [x - 34, y + 22 + wag], [x - 26, y + 40 + wag], [x - 14, y + 28], [x + 2, y + 6]];
    k.rc.polygon(pts, pt.skin());
  }

  function rabbit(k, pt, opts) {
    const ph = opts.phase || 0, hop = opts.pose === 'walk';
    const lift = hop ? 20 * Math.max(0, Math.sin(ph * 2 * PI)) : 0;
    const stretch = hop ? lift / 20 : 0;
    k.g.save(); k.g.translate(0, -lift);
    k.rc.ellipse(-12 - 6 * stretch, -4 + 2 * stretch, 32, 9, pt.skin());           // 大后脚
    k.rc.ellipse(-4, -24, 52, 42, pt.skin());
    k.rc.circle(-30, -30, 15, pt.light());                                           // 小圆尾巴
    k.rc.line(14, -14, 18 + 6 * stretch, 0, pt.line(4));                             // 前爪
    k.rc.ellipse(14, -84, 11, 42, pt.skin());                                        // 远侧耳朵
    k.rc.ellipse(25, -82, 11, 40, pt.skin());
    k.rc.circle(20, -50, 30, pt.skin());
    eye(k, pt, 27, -53, 5);
    if (pt.face) k.rc.circle(34, -46, 4, pt.ink());
    k.g.restore();
  }

  function bird(k, pt, opts) {
    const ph = opts.phase || 0, s = Math.sin(ph * 2 * PI), c = Math.cos(ph * 2 * PI);
    const fly = opts.pose === 'fly';
    const lift = opts.pose === 'walk' ? 6 * Math.abs(s) : 0;
    k.g.save(); k.g.translate(0, -lift);
    if (!fly) legsOf(k, pt, [[-3, -10, -5, 0], [4, -10, 5, 0]], 2);
    const by = fly ? -26 : -20;
    if (fly) k.rc.polygon([[-6, by - 4], [8, by - 4], [-10 + 6 * c, by - 6 - 34 * s]], pt.skin());
    k.rc.polygon([[-14, by - 2], [-34, by - 10], [-32, by + 6]], pt.skin());       // 尾巴
    k.rc.ellipse(0, by, 38, 24, pt.skin());
    k.rc.polygon([[22, by - 14], [36, by - 10], [22, by - 6]], pt.dark());          // 尖嘴
    k.rc.circle(15, by - 12, 20, pt.skin());
    eye(k, pt, 18, by - 14, 4);
    if (fly) k.rc.polygon([[-4, by - 2], [10, by - 2], [-4 + 6 * c, by - 4 - 38 * s]], pt.skin());
    else k.rc.curve([[-12, by - 2], [-2, by + 6], [10, by - 2]], pt.line(2));        // 收着的翅膀
    k.g.restore();
  }

  // ---------- 道具（底部中点为原点） ----------
  // 礼帽：高帽身＋帽带＋宽帽檐
  function hat(k, pt) {
    k.rc.polygon([[-20, -6], [20, -6], [17, -44], [-17, -44]], pt.dark());
    k.rc.ellipse(0, -44, 34, 8, pt.dark());
    k.rc.line(-20, -14, 20, -14, pt.shine());
    k.rc.ellipse(0, -5, 64, 12, pt.dark());
  }

  function umbrella(k, pt, opts) {
    const rim = -182, top = -232, sway = (opts.held ? 0 : 0);
    k.rc.line(0, top, 0, -10, pt.line(3.5));
    k.rc.arc(-8, -10, 16, 18, 0, PI, false, pt.line(3.5));                          // J 形把手
    k.rc.arc(sway, rim, 150, 100, PI, PI * 2, true, pt.dark());
    for (let i = 0; i < 4; i++) {                                                   // 伞沿的波浪
      const x0 = -75 + i * 37.5;
      k.rc.arc(x0 + 18.75, rim, 37.5, 16, 0, PI, false, pt.line(2.5));
    }
    k.rc.line(0, top - 2, 0, top - 12, pt.line(3));
  }

  function flower(k, pt) {
    k.rc.curve([[0, 0], [-5, -30], [0, -58]], pt.line(3));
    k.rc.ellipse(-10, -26, 16, 8, pt.dark());
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2 - PI / 2;
      k.rc.circle(Math.cos(a) * 10, -68 + Math.sin(a) * 10, 15, pt.light());
    }
    k.rc.circle(0, -68, 10, pt.dark());
  }

  function bag(k, pt) {
    k.rc.arc(0, -36, 28, 30, PI, PI * 2, false, pt.line(3));
    k.rc.polygon([[-24, 0], [24, 0], [20, -36], [-20, -36]], pt.mid());
  }

  function heartShape(cx, cy, w) {
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * PI * 2;
      const x = 16 * Math.pow(Math.sin(a), 3);
      const y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
      pts.push([cx + x * w / 32, cy + y * w / 32]);
    }
    return pts;
  }
  function heart(k, pt, opts) {
    const beat = 1 + 0.06 * Math.sin((opts.phase || 0) * 2 * PI);
    k.rc.polygon(heartShape(0, -22 * beat, 46 * beat), pt.warm());
  }

  function balloon(k, pt, opts) {
    const sw = 5 * Math.sin((opts.phase || 0) * 2 * PI);
    // 线长 150：拿在手里时气球在头顶上方
    k.rc.curve([[0, 0], [8, -50], [-6 + sw * 0.4, -100], [sw, -150]], pt.line(1.6));
    k.rc.polygon([[sw - 5, -148], [sw + 5, -148], [sw, -156]], pt.warm());
    k.rc.ellipse(sw, -184, 54, 64, pt.warm());
    k.rc.arc(sw - 10, -194, 22, 30, PI * 1.05, PI * 1.45, false, pt.shine());
  }

  function starPts(cx, cy, R, r) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = -PI / 2 + (i * PI) / 5, rr = i % 2 ? r : R;
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    return pts;
  }
  function star(k, pt, opts) {
    const tw = 1 + 0.08 * Math.sin((opts.phase || 0) * 2 * PI);
    k.rc.polygon(starPts(0, -24, 24 * tw, 10 * tw), pt.warm());
  }

  function lanternLine(k, pt, opts) {
    const lit = opts.pose !== 'dim';
    k.rc.polygon([[-15, -54], [15, -54], [20, 0], [-20, 0]], pt.light());
    k.rc.line(-6, -54, -8, 0, pt.line(1.5));
    k.rc.line(6, -54, 8, 0, pt.line(1.5));
    if (lit) {
      k.rc.ellipse(0, -12, 12, 16, pt.dark());
      for (const [a, b] of [[-1, -1], [1, -1], [0, -1.3], [-1.3, 0], [1.3, 0]]) {
        k.rc.line(a * 28, -28 + b * 28, a * 38, -28 + b * 38, pt.line(2));
      }
    }
  }

  // ---------- 场景件 ----------
  function house(k, pt, opts) {
    const lit = opts.pose !== 'dark';
    k.rc.rectangle(36, -196, 20, 48, pt.mid());                                     // 烟囱
    k.rc.rectangle(-80, -124, 160, 124, pt.skin());
    k.rc.polygon([[-98, -122], [0, -204], [98, -122]], pt.dark());
    k.rc.rectangle(-52, -64, 36, 64, pt.mid());                                     // 门
    k.rc.rectangle(14, -98, 44, 36, lit ? pt.window() : pt.dark());
    k.rc.line(36, -98, 36, -62, pt.line(2.5));
    k.rc.line(14, -80, 58, -80, pt.line(2.5));
  }

  function tree(k, pt, opts) {
    const sw = 3 * Math.sin((opts.phase || 0) * 2 * PI);
    k.rc.polygon([[-12, 0], [12, 0], [8, -110], [-8, -110]], pt.mid());
    k.rc.line(0, -96, -30, -128, pt.line(5));
    k.rc.line(2, -104, 30, -136, pt.line(5));
    for (const [x, y, d] of [[-46, -146, 82], [44, -150, 86], [0, -186, 98], [-18, -128, 70], [22, -130, 70]]) {
      k.rc.circle(x + sw, y, d, pt.leaf());
    }
  }

  function bench(k, pt) {
    legsOf(k, pt, [[-60, -44, -64, 0], [60, -44, 64, 0], [-56, -44, -50, 0], [56, -44, 50, 0]], 4);
    legsOf(k, pt, [[-58, -90, -58, -44], [58, -90, 58, -44]], 4);
    k.rc.rectangle(-72, -94, 144, 10, pt.mid());
    k.rc.rectangle(-72, -76, 144, 10, pt.mid());
    k.rc.rectangle(-76, -50, 152, 9, pt.mid());
  }

  function lampPost(k, pt, opts) {
    const lit = opts.pose !== 'off';
    k.rc.rectangle(-10, -10, 20, 10, pt.mid());
    k.rc.line(0, -10, 0, -228, pt.line(5));
    k.rc.curve([[0, -224], [18, -248], [40, -236]], pt.line(4));
    k.rc.polygon([[28, -236], [52, -236], [48, -212], [32, -212]], lit ? pt.window() : pt.dark());
    if (lit) {
      for (const [a, b] of [[-1, 0.6], [1, 0.6], [0, 1], [-0.8, 1], [0.8, 1]]) {
        k.rc.line(40 + a * 20, -206 + b * 6, 40 + a * 36, -206 + b * 26, pt.line(2));
      }
    }
  }

  function moon(k, pt, opts) {
    const R = 50;
    if (opts.pose === 'crescent') {
      const pts = [];
      for (let i = 0; i <= 16; i++) { const a = -PI / 2 + (i / 16) * PI; pts.push([Math.cos(a) * R, -R + Math.sin(a) * R]); }
      for (let i = 16; i >= 0; i--) { const a = -PI / 2 + (i / 16) * PI; pts.push([Math.cos(a) * R * 0.35, -R + Math.sin(a) * R]); }
      k.rc.polygon(pts, pt.glowFill());
    } else {
      k.rc.circle(0, -R, R * 2, pt.glowFill());
      for (const [x, y, d] of [[-16, -64, 18], [14, -36, 12], [18, -70, 9]]) k.rc.circle(x, y, d, pt.crater());
    }
  }

  function sun(k, pt, opts) {
    const rot = (opts.phase || 0) * PI / 6;
    for (let i = 0; i < 12; i++) {
      const a = rot + (i / 12) * PI * 2;
      k.rc.line(Math.cos(a) * 46, -60 + Math.sin(a) * 46, Math.cos(a) * 62, -60 + Math.sin(a) * 62, pt.line(3));
    }
    k.rc.circle(0, -60, 72, pt.glowFill());
  }

  function cloudPts() {
    const bumps = [[-38, -16, 26], [2, -30, 34], [40, -16, 24]];
    const pts = [[-64, 0]];
    for (let x = -64; x <= 64; x += 6) {
      let y = -2;
      for (const [cx, cy, r] of bumps) { const d = r * r - (x - cx) * (x - cx); if (d > 0) y = Math.min(y, cy - Math.sqrt(d)); }
      pts.push([x, y]);
    }
    pts.push([64, 0]);
    return pts;
  }
  function cloud(k, pt, opts) {
    k.g.save(); k.g.translate(6 * Math.sin((opts.phase || 0) * 2 * PI), 0);
    k.rc.polygon(cloudPts(), pt.cloud());
    k.g.restore();
  }

  // 下雨：满屏斜线，按时间往下落；位置固定种子
  function rain(k, pt, opts) {
    const r = fixed(17), t = opts.t || 0, n = opts.amount || 70;
    for (let i = 0; i < n; i++) {
      const x0 = r() * (k.W + 100), y0 = r() * k.H, v = 520 + r() * 160;
      const y = (y0 + t * v) % (k.H + 40) - 20;
      const x = ((x0 - t * v * 0.25) % (k.W + 100) + k.W + 100) % (k.W + 100) - 50;
      k.rc.line(x, y, x - 5, y + 20, pt.rain());
    }
  }

  window.SilentFilm.parts = {
    place, fixed, skeleton, PERSON_POSES, LOOK, checkLook: Object.assign(checkLook, { desc: "{ hair, outfit, hat }，见 SKILL.md" }),
    person, cat, dog, wolf, rabbit, bird,
    hat, umbrella, flower, bag, heart, balloon, star, lanternLine,
    house, tree, bench, lampPost, moon, sun, cloud, rain
  };
})();
