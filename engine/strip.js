// 默片工作室 · 长胶卷
// 每一幕取一张代表帧（slide.key 指定时刻，不画转场黑），竖着拼成带齿孔、幕号、说明的胶卷长图。
// 太长的图在聊天里会被压缩，所以按 perPage 格切成几页，每页一张 PNG。
(function () {
  'use strict';
  const SF = SilentFilm;

  const PAGE_W = 900, SIDE = 70, FRAME_W = PAGE_W - SIDE * 2, FRAME_H = FRAME_W * 3 / 4;
  const CAP_H = 66, GAP = 22, HEAD_H = 120, FOOT_H = 70;
  const BASE = '#15120f', HOLE = 'rgba(226,214,190,0.88)', AMBER = '#d8b36a', CREAM = '#efe6d4';

  function sprockets(g, h, offset) {
    const holeW = 30, holeH = 20, pitch = 44;
    for (let y = 14 - (offset % pitch); y < h; y += pitch) {
      for (const x of [(SIDE - holeW) / 2, PAGE_W - SIDE + (SIDE - holeW) / 2]) {
        g.fillStyle = HOLE;
        g.beginPath();
        if (g.roundRect) g.roundRect(x, y, holeW, holeH, 4); else g.rect(x, y, holeW, holeH);
        g.fill();
      }
    }
  }

  function edgeText(g, h, film, startNo) {
    g.save();
    g.fillStyle = 'rgba(216,179,106,0.55)';
    g.font = '11px Georgia, serif';
    g.translate(PAGE_W - 8, 0); g.rotate(Math.PI / 2);
    for (let y = 60, n = startNo; y < h - 40; y += 260, n++) g.fillText(`${SF.studio.edgeMark} · 1926 · ${film.key.toUpperCase()} ▸ ${String(n).padStart(2, '0')}`, y, 0);
    g.restore();
  }

  // 片头卡、剧终卡不进胶卷（页头页尾已经写了片名）；字幕卡裁成扁条，不配说明。
  const CARD_H = FRAME_W * 3 / 8;
  function cellHeight(slide) { return slide.type === 'intertitle' ? CARD_H + GAP : FRAME_H + CAP_H + GAP; }

  // 返回 [dataURL, ...]，每页一张
  function makeStrip(film, opts = {}) {
    const tone = opts.tone || film.defaultTone;
    const perPage = opts.perPage || 5;
    const shot = document.createElement('canvas');
    const r = SF.createRenderer(shot);
    const cells = [];
    film.slides.forEach((s, i) => { if (s.type === 'scene' || s.type === 'intertitle') cells.push(i); });
    // 字幕卡和紧跟的那一幕是一组，不拆到两页
    const units = [];
    cells.forEach(i => {
      const prev = units[units.length - 1];
      if (prev && film.slides[prev[prev.length - 1]].type === 'intertitle') prev.push(i);
      else units.push([i]);
    });
    // 页数按 perPage 算，再大致平均分，免得最后一页只剩孤零零一格
    const nPages = Math.ceil(cells.length / perPage), target = cells.length / nPages;
    const groups = [];
    let cur = [];
    units.forEach(u => {
      if (cur.length && cur.length + u.length > target + 0.5 && groups.length < nPages - 1) { groups.push(cur); cur = []; }
      cur = cur.concat(u);
    });
    if (cur.length) groups.push(cur);
    const pages = [];
    let sceneNo = 0;
    for (let gi = 0; gi < groups.length; gi++) {
      const idxs = groups[gi], c0 = cells.indexOf(idxs[0]);
      const first = gi === 0, last = gi === groups.length - 1;
      const h = (first ? HEAD_H : GAP) + idxs.reduce((a, i) => a + cellHeight(film.slides[i]), 0) + (last ? FOOT_H : 0);
      const page = document.createElement('canvas');
      page.width = PAGE_W; page.height = Math.round(h);
      const g = page.getContext('2d');
      g.fillStyle = BASE; g.fillRect(0, 0, PAGE_W, h);
      sprockets(g, h, c0 * 37);
      edgeText(g, h, film, c0 + 1);

      let y = first ? HEAD_H : GAP;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      if (first) {
        g.fillStyle = AMBER; g.font = `600 38px ${SF.FONT_SERIF}`;
        g.fillText(film.name, PAGE_W / 2, 52);
        g.fillStyle = 'rgba(239,230,212,0.7)'; g.font = `17px ${SF.FONT_SERIF}`;
        const director = film.director || SF.studio.director;
        g.fillText([`编剧 ${film.credit}`, director && `导演 ${director}`, SF.studio.name].filter(Boolean).join(' · '), PAGE_W / 2, 92);
      }
      for (const i of idxs) {
        const slide = film.slides[i];
        r.renderAt(film, SF.keyTime(film, i), { tone, fade: false });
        if (slide.type === 'intertitle') {
          const srcH = SF.H * 3 / 8;
          g.drawImage(shot, 0, (SF.H - srcH) / 2, SF.W, srcH, SIDE, y, FRAME_W, CARD_H);
          g.strokeStyle = 'rgba(0,0,0,0.9)'; g.lineWidth = 3; g.strokeRect(SIDE, y, FRAME_W, CARD_H);
          y += CARD_H + GAP;
          continue;
        }
        sceneNo += 1;
        g.drawImage(shot, SIDE, y, FRAME_W, FRAME_H);
        g.strokeStyle = 'rgba(0,0,0,0.9)'; g.lineWidth = 3; g.strokeRect(SIDE, y, FRAME_W, FRAME_H);
        const cy = y + FRAME_H + CAP_H / 2;
        g.textAlign = 'left';
        g.fillStyle = AMBER; g.font = '600 22px Georgia, serif';
        g.fillText(String(sceneNo).padStart(2, '0'), SIDE + 4, cy);
        g.fillStyle = CREAM; g.font = `22px ${SF.FONT_SERIF}`;
        g.fillText(slide.label, SIDE + 50, cy);
        g.textAlign = 'center';
        y += FRAME_H + CAP_H + GAP;
      }
      if (last) {
        g.fillStyle = 'rgba(239,230,212,0.45)'; g.font = `15px ${SF.FONT_SERIF}`;
        g.fillText('— 剧 终 —', PAGE_W / 2, h - FOOT_H / 2);
      }
      pages.push(page.toDataURL('image/png'));
    }
    return pages;
  }

  SF.makeStrip = makeStrip;
})();
