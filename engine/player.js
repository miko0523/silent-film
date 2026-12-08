// 默片工作室 · 放映厅界面（播放、切片、色调、进度）
// 片子列表从 SilentFilm.films 自动生成；加一部新片只要多引一个 films/*.js。
// 地址参数：?film=oyster&t=12.5&tone=sepia 直接停在某一刻（截图、核对用）。
(function () {
  'use strict';
  const SF = SilentFilm;
  const $ = id => document.getElementById(id);
  const renderer = SF.createRenderer($('stage'));
  const pianist = SF.createPianist();
  const keys = Object.keys(SF.films);
  document.title = SF.studio.name;
  $('studioName').textContent = SF.studio.name;
  $('subtitle').textContent = [SF.studio.director && `导演：${SF.studio.director}`, '纯代码 Rough.js 默片剧场'].filter(Boolean).join(' · ');

  let film = SF.films[keys[0]];
  let tone = film.defaultTone;
  let t = 0, playing = false, soundOn = true, lastTs = 0, acc = 0;

  const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s) % 60).padStart(2, '0')}`;

  function draw() {
    const { slide } = renderer.renderAt(film, t, { tone });
    const tot = SF.totalDuration(film);
    $('progressFill').style.width = `${Math.min(100, (t / tot) * 100)}%`;
    $('timeNow').textContent = fmt(t);
    $('timeTotal').textContent = fmt(tot);
    $('sceneLabel').textContent = `${film.name} · ${slide.label}`;
  }

  function markTone() {
    document.querySelectorAll('#toneGroup button').forEach(b => b.classList.toggle('active', b.dataset.tone === tone));
  }

  function switchFilm(key) {
    film = SF.films[key];
    t = 0; tone = film.defaultTone;
    pianist.setFilm(film);
    if (playing) pianist.play(t);
    document.querySelectorAll('.film-tab').forEach(b => b.classList.toggle('active', b.dataset.film === key));
    markTone(); draw();
  }

  function setPlaying(v) {
    playing = v;
    $('btnPlay').textContent = playing ? '⏸ 暂停' : '▶ 放映';
    $('playOverlay').classList.toggle('hidden', playing);
    document.querySelectorAll('.sprockets').forEach(el => el.classList.toggle('rolling', playing));
    if (playing) pianist.play(t); else pianist.pause();
    draw();
  }

  function frame(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.1, (ts - lastTs) / 1000);
    lastTs = ts;
    if (playing) {
      const c = pianist.clock();
      t = c === null ? t + dt : c;   // 有音频钟就跟它走，画面和声音同一个钟
      if (t >= SF.totalDuration(film)) { t = 0; pianist.seek(0); }
      acc += dt;
      if (acc >= 1 / SF.FPS) { acc %= 1 / SF.FPS; draw(); }
    }
    requestAnimationFrame(frame);
  }

  // 片子标签
  const tabs = $('filmTabs');
  keys.forEach(key => {
    const f = SF.films[key];
    const b = document.createElement('button');
    b.className = 'film-tab'; b.dataset.film = key;
    b.textContent = `${f.style === 'silhouette' ? '🌙' : '🎩'} ${f.name} · ${f.credit}`;
    b.addEventListener('click', () => switchFilm(key));
    tabs.appendChild(b);
  });

  $('btnPlay').addEventListener('click', () => setPlaying(!playing));
  $('playOverlay').addEventListener('click', () => setPlaying(true));
  $('stage').addEventListener('click', () => setPlaying(!playing));
  function jump(delta) {
    const n = film.slides.length, { index } = SF.slideAt(film, t);
    t = SF.slideStart(film, (index + delta + n) % n); if (playing) pianist.seek(t); draw();
  }
  $('btnPrev').addEventListener('click', () => jump(-1));
  $('btnNext').addEventListener('click', () => jump(1));
  $('btnSound').addEventListener('click', () => {
    soundOn = !soundOn;
    $('btnSound').textContent = soundOn ? '🔊 配乐：开' : '🔇 配乐：关';
    $('btnSound').classList.toggle('active', soundOn);
    pianist.setSound(soundOn);
  });
  $('toneGroup').addEventListener('click', e => {
    const b = e.target.closest('button[data-tone]');
    if (!b) return;
    tone = b.dataset.tone; markTone(); draw();
  });
  $('progressBar').addEventListener('click', e => {
    const r = e.currentTarget.getBoundingClientRect();
    t = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * SF.totalDuration(film); if (playing) pianist.seek(t); draw();
  });

  const q = new URLSearchParams(location.search);
  switchFilm(SF.films[q.get('film')] ? q.get('film') : keys[0]);
  if (q.get('tone')) { tone = q.get('tone'); markTone(); }
  if (q.get('t')) { t = parseFloat(q.get('t')) || 0; $('playOverlay').classList.add('hidden'); }
  draw();
  requestAnimationFrame(frame);
})();
