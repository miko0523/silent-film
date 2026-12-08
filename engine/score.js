// 默片工作室 · 总谱
// 把一部片排成一张按片内秒数的音符表：放映（实时）、跳转、导出（离线）都读这一张，所以永远对得上。
// 剧本里怎么写：
//   film.mood = 'comedy'                         整部片的默认情绪
//   slide.mood = 'chase'                         这一格换情绪（换的那一格从曲子开头起拍）
//   slide.cues = [{ at: 0.4, sfx: 'slip' }]      这一格 40% 处来一个动作音效
//   字幕卡那几秒音乐自动收小一半
// 没写任何 mood 的老剧本照旧用 film.music，整部片连着弹。
(function (root) {
  'use strict';
  const SF = root.SilentFilm;

  // ---------- 情绪曲库：默片钢琴，每首 32 拍循环 ----------
  // mel/bas 是 MIDI 音高，0 = 休止；stepMs 一拍多长；soft = 软音（两个正弦）还是硬音（三角＋正弦）
  const MOODS = {
    // 轻快拉格泰姆（原《蚝喜欢泥》）
    comedy: {
      label: '喜剧', stepMs: 195, soft: false, melDur: 0.22, basDur: 0.24, melVol: 0.085, basVol: 0.07,
      mel: [72, 76, 79, 81, 79, 76, 72, 74, 76, 79, 76, 72, 74, 0, 71, 74, 77, 81, 79, 77, 76, 72, 74, 76, 79, 76, 74, 71, 72, 0, 72, 0],
      bas: [48, 60, 55, 60, 48, 60, 55, 60, 53, 65, 48, 60, 55, 62, 55, 59, 53, 65, 55, 67, 48, 60, 57, 64, 50, 62, 55, 59, 48, 55, 48, 0]
    },
    // 月光小夜曲（原《灯还亮着》）
    romance: {
      label: '抒情', stepMs: 340, soft: true, melDur: 0.65, basDur: 0.55, melVol: 0.065, basVol: 0.045,
      mel: [64, 0, 67, 0, 71, 0, 72, 0, 71, 0, 67, 0, 64, 0, 0, 0, 62, 0, 65, 0, 69, 0, 71, 0, 69, 0, 67, 0, 64, 0, 0, 0],
      bas: [48, 55, 60, 55, 48, 55, 60, 55, 45, 52, 57, 52, 45, 52, 57, 52, 41, 48, 53, 48, 43, 50, 55, 50, 48, 55, 60, 55, 48, 55, 60, 0]
    },
    // 温馨：G 大调，慢摇
    warm: {
      label: '温馨', stepMs: 300, soft: true, melDur: 0.55, basDur: 0.5, melVol: 0.068, basVol: 0.045,
      mel: [67, 0, 71, 74, 72, 0, 71, 69, 67, 0, 64, 67, 69, 0, 0, 0, 66, 0, 69, 72, 71, 0, 69, 67, 66, 0, 62, 66, 67, 0, 0, 0],
      bas: [43, 50, 55, 50, 43, 50, 55, 50, 40, 47, 52, 47, 38, 45, 50, 45, 38, 45, 50, 45, 43, 50, 55, 50, 38, 45, 50, 45, 43, 50, 55, 0]
    },
    // 紧张：A 小调，低音颤动，旋律半音蹭
    tense: {
      label: '紧张', stepMs: 230, soft: false, melDur: 0.16, basDur: 0.11, melVol: 0.075, basVol: 0.06,
      mel: [69, 0, 0, 70, 69, 0, 0, 0, 69, 0, 0, 70, 72, 0, 71, 0, 64, 0, 0, 65, 64, 0, 0, 0, 64, 0, 65, 66, 67, 0, 68, 0],
      bas: [45, 45, 45, 45, 45, 45, 45, 45, 46, 46, 46, 46, 46, 46, 46, 46, 40, 40, 40, 40, 40, 40, 40, 40, 41, 41, 41, 41, 44, 44, 44, 44]
    },
    // 追逐：D 小调，快跑音阶
    chase: {
      label: '追逐', stepMs: 140, soft: false, melDur: 0.13, basDur: 0.14, melVol: 0.07, basVol: 0.065,
      mel: [74, 72, 70, 69, 70, 69, 67, 65, 67, 65, 64, 62, 64, 65, 67, 69, 70, 72, 74, 76, 77, 76, 74, 72, 74, 72, 70, 69, 70, 69, 67, 69],
      bas: [38, 50, 45, 50, 38, 50, 45, 50, 34, 46, 41, 46, 33, 45, 40, 45, 38, 50, 45, 50, 36, 48, 43, 48, 34, 46, 41, 46, 33, 45, 40, 45]
    },
    // 惆怅：E 小调，慢，留很多空
    wistful: {
      label: '惆怅', stepMs: 380, soft: true, melDur: 0.8, basDur: 0.6, melVol: 0.065, basVol: 0.042,
      mel: [71, 0, 0, 69, 67, 0, 66, 0, 64, 0, 0, 0, 0, 0, 0, 0, 67, 0, 0, 66, 64, 0, 62, 0, 64, 0, 0, 0, 0, 0, 0, 0],
      bas: [40, 47, 52, 47, 40, 47, 52, 47, 36, 43, 48, 43, 36, 43, 48, 43, 33, 40, 45, 40, 33, 40, 45, 40, 35, 42, 47, 42, 35, 42, 47, 0]
    }
  };

  // ---------- 动作音效：钢琴替角色说话 ----------
  // 每个音效是一串事件，at 是相对音效起点的秒数。glide = 一个音从 f0 滑到 f1；note = 一个钢琴音。
  const SFX = {
    slip:    { label: '滑倒的下滑音', events: [{ at: 0, kind: 'glide', f0: 1000, f1: 220, dur: 0.38, vol: 0.09, wave: 'triangle' }] },
    pop:     { label: '噗的一声', events: [{ at: 0, kind: 'glide', f0: 620, f1: 300, dur: 0.09, vol: 0.09, wave: 'sine' }] },
    thud:    { label: '咚地落地', events: [{ at: 0, kind: 'glide', f0: 130, f1: 50, dur: 0.2, vol: 0.2, wave: 'sine' }] },
    rise:    { label: '旋律往上飘', events: [67, 71, 74, 79, 83, 86].map((m, i) => ({ at: i * 0.16, kind: 'note', midi: m, dur: 0.7, vol: 0.06, soft: true })) },
    twinkle: { label: '亮晶晶', events: [84, 88, 91, 96].map((m, i) => ({ at: i * 0.08, kind: 'note', midi: m, dur: 0.35, vol: 0.045, soft: true })) },
    surprise:{ label: '一愣', events: [{ at: 0, kind: 'note', midi: 61, dur: 0.5, vol: 0.08, soft: false }, { at: 0, kind: 'note', midi: 67, dur: 0.5, vol: 0.08, soft: false }, { at: 0, kind: 'note', midi: 70, dur: 0.5, vol: 0.08, soft: false }] }
  };

  const DUCK = 0.5;       // 字幕卡时音乐收到一半
  const EPS = 1e-6;

  function hasMoods(film) { return !!film.mood || film.slides.some(s => s && s.mood); }

  function patternNotes(out, music, t0, t1, scale) {
    const stepS = music.stepMs / 1000;
    for (let k = 0; t0 + (k + 1) * stepS < t1 - EPS; k++) {
      const when = t0 + (k + 1) * stepS;
      const m = music.mel[k % music.mel.length], b = music.bas[k % music.bas.length];
      if (m) out.push({ t: when, kind: 'note', midi: m, dur: music.melDur, vol: music.melVol * scale(when), soft: music.soft });
      if (b) out.push({ t: when, kind: 'note', midi: b, dur: music.basDur, vol: music.basVol * scale(when), soft: music.soft });
    }
  }

  // 返回按 t 排好的事件表：{ t, kind: 'note'|'glide', ... }
  function buildScore(film) {
    const events = [];
    const total = SF.totalDuration(film);
    const isCardAt = t => { const s = SF.slideAt(film, t).slide; return s.type === 'intertitle'; };
    const scale = t => (isCardAt(t) ? DUCK : 1);
    if (!hasMoods(film)) {
      if (film.music) patternNotes(events, film.music, 0, total, scale);
    } else {
      // 按情绪分段：相邻同情绪的格连成一段，段内曲子连着弹，换情绪从头起拍
      let segStart = 0, segMood = null;
      film.slides.forEach((s, i) => {
        const mood = s.mood || film.mood || segMood;
        const start = SF.slideStart(film, i);
        if (mood !== segMood) {
          if (segMood && MOODS[segMood]) patternNotes(events, MOODS[segMood], segStart, start, scale);
          segStart = start; segMood = mood;
        }
      });
      if (segMood && MOODS[segMood]) patternNotes(events, MOODS[segMood], segStart, total, scale);
    }
    film.slides.forEach((s, i) => {
      (s.cues || []).forEach(c => {
        const t0 = SF.slideStart(film, i) + c.at * s.duration;
        SFX[c.sfx].events.forEach(e => events.push(Object.assign({}, e, { t: t0 + e.at })));
      });
    });
    events.forEach(e => { delete e.at; });
    return events.filter(e => e.t < total).sort((a, b) => a.t - b.t || (a.midi || a.f0) - (b.midi || b.f0));
  }

  // 剧本校验的补充：mood、cues 写对没有（core.js 的 validateFilm 会调它）
  function validateScore(film) {
    const errs = [];
    const m0 = film.music;
    if (m0 !== undefined) {
      const arr = a => Array.isArray(a) && a.length > 0 && a.every(x => typeof x === 'number' && x >= 0);
      if (!m0 || typeof m0 !== 'object') errs.push('music 要是对象');
      else {
        if (!(typeof m0.stepMs === 'number' && m0.stepMs >= 30)) errs.push('music.stepMs 要是不小于 30 的毫秒数');
        if (!arr(m0.mel) || !arr(m0.bas)) errs.push('music.mel / music.bas 要是非空的音高数组');
        ['melDur', 'basDur', 'melVol', 'basVol'].forEach(k => { if (!(typeof m0[k] === 'number' && m0[k] > 0)) errs.push(`music.${k} 要是正数`); });
      }
    }
    const moodOk = m => m === undefined || Object.prototype.hasOwnProperty.call(MOODS, m);
    if (!moodOk(film.mood)) errs.push(`mood ${film.mood} 不在曲库里（有：${Object.keys(MOODS).join(' / ')}）`);
    (film.slides || []).forEach((s, i) => {
      if (!s || typeof s !== 'object') return;
      if (!moodOk(s.mood)) errs.push(`第 ${i + 1} 格：mood ${s.mood} 不在曲库里`);
      if (s.cues !== undefined) {
        if (!Array.isArray(s.cues)) { errs.push(`第 ${i + 1} 格：cues 要是数组`); return; }
        s.cues.forEach(c => {
          if (!c || !Object.prototype.hasOwnProperty.call(SFX, c.sfx)) errs.push(`第 ${i + 1} 格：音效 ${c && c.sfx} 不存在（有：${Object.keys(SFX).join(' / ')}）`);
          else if (!(typeof c.at === 'number' && c.at >= 0 && c.at <= 1)) errs.push(`第 ${i + 1} 格：音效的 at 要在 0~1 之间`);
        });
      }
    });
    return errs;
  }

  Object.assign(SF, { MOODS, SFX, buildScore, validateScore });
})(window);
