// 默片工作室 · 默片钢琴（Web Audio 合成，零音频文件）
// 弹什么由 engine/score.js 的 buildScore(film) 排好（按片内秒数的音符表），这里只管按表弹。
// 两种弹法读同一张表：createPianist() 实时弹（放映厅，跟着播放头走，跳转就从新位置接着弹）；
// renderMusic() 离线弹整部片（导出视频）。所以放映、跳转、导出永远对得上。
(function (root) {
  'use strict';

  const midiToFreq = m => 440 * Math.pow(2, (m - 69) / 12);
  const NOISE_LEVEL = 0.14;      // 放映时底噪音量
  const NOISE_SEED = 0x5eed1926; // 底噪固定种子：同一部片每次导出的音频逐样本一致
  const LOOKAHEAD = 0.25;        // 实时弹：提前排多少秒的音
  const TICK_MS = 50;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 一个事件要几个振荡器（离线分母线用）
  function voices(ev) { return ev.kind === 'glide' ? 1 : 2; }
  function evEnd(ev) { return ev.t + ev.dur + 0.04; }

  // 弹一个事件。outs[i] 是第 i 个振荡器接到哪（实时全接 destination；离线各接各的母线）
  function playEvent(ac, outs, ev, when) {
    if (ev.kind === 'glide') {
      const osc = ac.createOscillator(), gn = ac.createGain();
      osc.type = ev.wave || 'sine';
      osc.frequency.setValueAtTime(ev.f0, when);
      osc.frequency.exponentialRampToValueAtTime(ev.f1, when + ev.dur);
      gn.gain.setValueAtTime(0.0001, when);
      gn.gain.exponentialRampToValueAtTime(ev.vol, when + 0.01);
      gn.gain.exponentialRampToValueAtTime(0.0001, when + ev.dur);
      osc.connect(gn); gn.connect(outs[0]);
      osc.start(when); osc.stop(when + ev.dur + 0.04);
      return;
    }
    (ev.soft ? [-1.5, 1.5] : [-4, 4]).forEach((detune, i) => {
      const osc = ac.createOscillator(), gn = ac.createGain();
      osc.type = ev.soft ? 'sine' : (i === 0 ? 'triangle' : 'sine');
      osc.frequency.setValueAtTime(midiToFreq(ev.midi), when);
      osc.detune.setValueAtTime(detune, when);
      gn.gain.setValueAtTime(0.0001, when);
      gn.gain.exponentialRampToValueAtTime(ev.vol * (i === 0 ? 0.65 : 0.35), when + (ev.soft ? 0.03 : 0.012));
      gn.gain.exponentialRampToValueAtTime(0.0001, when + ev.dur);
      osc.connect(gn); gn.connect(outs[i]);
      osc.start(when); osc.stop(when + ev.dur + 0.04);
    });
  }

  // 放映机底噪：2 秒白噪＋偶尔爆豆，循环，过带通。返回音量节点（初始 0）。
  function makeNoise(ac, out) {
    const rand = mulberry32(NOISE_SEED);
    const sz = ac.sampleRate * 2, nb = ac.createBuffer(1, sz, ac.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < sz; i++) d[i] = (rand() * 2 - 1) * 0.035 + (rand() < 0.0015 ? (rand() * 2 - 1) * 0.4 : 0);
    const src = ac.createBufferSource(); src.buffer = nb; src.loop = true;
    const flt = ac.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 1400; flt.Q.value = 0.8;
    const gain = ac.createGain(); gain.gain.value = 0;
    src.connect(flt); flt.connect(gain); gain.connect(out); src.start(0);
    return gain;
  }

  // ---------- 实时：跟着播放头弹 ----------
  function createPianist() {
    let ac = null, noiseGain = null, score = [], timer = null;
    let playing = false, anchorAc = 0, anchorT = 0, cursor = 0, soundOn = true, scheduled = 0;
    const live = new Set();

    function filmTime() { return anchorT + (ac.currentTime - anchorAc); }
    function silenceLive() { live.forEach(n => n.disconnect()); live.clear(); }
    function seekCursor(t) { cursor = 0; while (cursor < score.length && score[cursor].t < t) cursor++; }

    function tick() {
      if (!playing || !soundOn) return;
      const until = filmTime() + LOOKAHEAD;
      while (cursor < score.length && score[cursor].t < until) {
        const ev = score[cursor++];
        scheduled++;
        const when = anchorAc + (ev.t - anchorT);
        if (when < ac.currentTime - 0.02) continue;   // 已经错过的不补
        const tap = ac.createGain(); tap.connect(ac.destination);
        playEvent(ac, [tap, tap], ev, Math.max(when, ac.currentTime));
        live.add(tap);
        const stopAt = evEnd(ev) - ev.t;
        setTimeout(() => { tap.disconnect(); live.delete(tap); }, (stopAt + 0.2) * 1000);
      }
    }

    function ensure() {
      if (!ac) ac = new (root.AudioContext || root.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      if (!noiseGain) noiseGain = makeNoise(ac, ac.destination);
      if (!timer) timer = setInterval(tick, TICK_MS);
    }

    return {
      setFilm(film) { score = root.SilentFilm.buildScore(film); if (ac) silenceLive(); cursor = 0; },
      // 从片内 t 秒开始弹
      play(t) {
        ensure();
        anchorAc = ac.currentTime; anchorT = t; seekCursor(t); playing = true;
        noiseGain.gain.value = soundOn ? NOISE_LEVEL : 0;
        tick();   // 立刻排一次：正好从某个音效的时刻开始时，不等 50ms 那一拍才排，免得漏掉
      },
      // 播放中跳转：掐掉正在响的，从新位置接着弹
      seek(t) {
        if (!ac) return;
        silenceLive(); anchorAc = ac.currentTime; anchorT = t; seekCursor(t);
        tick();
      },
      // 播放时钟：放映厅的画面也按它走，画面和声音用同一个钟，卡顿也不错位。
      // 音频没在跑（被浏览器挡了自动播放等）时返回 null，放映厅退回自己按帧累加。
      stats() { return { scheduled, cursor }; },   // 测试用：排了多少个音
      clock() { return ac && playing && ac.state === 'running' ? filmTime() : null; },
      pause() { playing = false; if (ac) { silenceLive(); if (noiseGain) noiseGain.gain.value = 0; } },
      setSound(on) {
        soundOn = on;
        if (!ac) return;
        if (!on) silenceLive();
        if (noiseGain) noiseGain.gain.value = on && playing ? NOISE_LEVEL : 0;
        if (on && playing) seekCursor(filmTime());
      }
    };
  }

  // ---------- 离线：整部片 ----------
  // 把一组节点两两并成一棵树接到 dest，每个汇合点最多两路输入。
  // 原因（实测，Chromium）：几十个振荡器直接接 destination 时，两次离线渲染在浮点最后一位上不一致，
  // 推测是汇合点相加顺序不固定。两路相加 a+b == b+a 是精确的，所以每条母线同一时刻只让一个振荡器发声，
  // 母线再两两并树；测试守着「两次渲染逐样本一致」。
  function mixTree(ac, nodes, dest) {
    let level = nodes;
    while (level.length > 2) {
      const next = [];
      for (let i = 0; i < level.length; i += 2) {
        if (i + 1 >= level.length) { next.push(level[i]); continue; }
        const g = ac.createGain();
        level[i].connect(g); level[i + 1].connect(g);
        next.push(g);
      }
      level = next;
    }
    level.forEach(n => n.connect(dest));
  }

  // 返回 Promise<AudioBuffer>（单声道），长度 = 片长（opts.duration 可覆盖）
  function renderMusic(film, opts = {}) {
    const SF = root.SilentFilm;
    const sampleRate = opts.sampleRate || 44100;
    const duration = opts.duration || SF.totalDuration(film);
    const ac = new (root.OfflineAudioContext || root.webkitOfflineAudioContext)(1, Math.round(duration * sampleRate), sampleRate);
    const score = SF.buildScore(film).filter(e => e.t < duration);
    // 母线分配：按时间顺序，每个振荡器拿一条此刻空着的母线（固定规则，结果可复现）
    const busyUntil = [], plan = [];
    for (const ev of score) {
      const outs = [];
      for (let v = 0; v < voices(ev); v++) {
        let b = busyUntil.findIndex((u, i) => u <= ev.t && !outs.includes(i));
        if (b < 0) { b = busyUntil.length; busyUntil.push(0); }
        busyUntil[b] = evEnd(ev); outs.push(b);
      }
      plan.push([ev, outs]);
    }
    const buses = busyUntil.map(() => ac.createGain());
    const noiseBus = ac.createGain();
    makeNoise(ac, noiseBus).gain.value = NOISE_LEVEL;
    mixTree(ac, [noiseBus].concat(buses), ac.destination);
    for (const [ev, outs] of plan) playEvent(ac, outs.map(i => buses[i]), ev, ev.t);
    return ac.startRendering();
  }

  root.SilentFilm.createPianist = createPianist;
  root.SilentFilm.renderMusic = renderMusic;
})(window);
