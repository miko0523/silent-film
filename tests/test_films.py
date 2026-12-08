"""放映机回归测试：剧本校验、代表帧不越界、同一时刻渲染一致、长胶卷能出、引擎里没写死人家名字。

跑法：python -m pytest -q tests
"""

import pathlib
import re

import pytest
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
# 只在家用版跑（依赖《蚝喜欢泥》具体哪一格换情绪、几个音效）；公开包里没有这部片就跳过
FAMILY = pytest.mark.skipif(not (ROOT / "films" / "oyster.js").exists(), reason="公开包没有家用片")


@pytest.fixture(scope="module")
def page():
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch()
        except Exception:  # noqa: BLE001
            browser = p.chromium.launch(channel="chrome")
        pg = browser.new_page()
        errors: list[str] = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto((ROOT / "render.html").as_uri())
        pg.wait_for_function("window.__ready === true", timeout=15000)
        # 测试用的底片：家用版有《蚝喜欢泥》就用它，公开包只有示范片就用示范片
        pg.evaluate("window.BASE = SilentFilm.films.oyster || SilentFilm.films['demo-park']")
        assert not errors, errors
        yield pg
        browser.close()


def test_all_films_registered(page):
    """films/ 下每个剧本文件都在出片台登记了。"""
    keys = set(page.evaluate("Object.keys(SilentFilm.films)"))
    on_disk = {f.stem for f in (ROOT / "films").glob("*.js")}
    assert on_disk and on_disk <= keys, on_disk - keys


@pytest.mark.parametrize(
    ("patch", "needle"),
    [
        ("f.slides = []", "slides"),
        ("f.key = 'Bad Key'", "key"),
        ("f.slides[0].key = 1.5", "key 要在 0~1"),
        ("f.slides[0].duration = 0", "duration"),
        ("f.slides.push({type: 'scene', scene: 'nope', duration: 2, label: 'x'})", "找不到场景 nope"),
        ("f.slides.push({type: 'intertitle', duration: 2})", "lines"),
        ("f.slides.push({type: 'wobble', duration: 2})", "type"),
        ("f.slides.push(null)", "要是一个对象"),
        ("f.slides[0].duration = 0.02", "最短一帧"),
    ],
)
def test_validation_catches_bad_scripts(page, patch, needle):
    errs = page.evaluate(
        f"""() => {{ const o = BASE;
          const f = Object.assign({{}}, o, {{ slides: o.slides.map(s => Object.assign({{}}, s)) }});
          {patch}; return SilentFilm.validateFilm(f); }}"""
    )
    assert any(needle in e for e in errs), errs


def test_good_scripts_pass_validation(page):
    errs = page.evaluate("Object.values(SilentFilm.films).map(f => SilentFilm.validateFilm(f))")
    assert all(not e for e in errs), errs


def test_key_time_stays_inside_its_slide(page):
    bad = page.evaluate(
        """() => { const out = [];
          for (const f of Object.values(SilentFilm.films)) {
            const g = Object.assign({}, f, { slides: f.slides.map(s => Object.assign({}, s, { key: 1 })) });
            g.slides.forEach((s, i) => { if (SilentFilm.slideAt(g, SilentFilm.keyTime(g, i)).index !== i) out.push(f.key + ':' + i); });
          } return out; }"""
    )
    assert bad == []


def test_same_moment_renders_identically(page):
    diff = page.evaluate(
        """() => { const c = document.createElement('canvas'), r = SilentFilm.createRenderer(c), out = [];
          for (const f of Object.values(SilentFilm.films)) f.slides.forEach((s, i) => {
            const t = SilentFilm.keyTime(f, i); r.renderAt(f, t); const a = c.toDataURL();
            r.renderAt(f, 0.37); r.renderAt(f, t); if (a !== c.toDataURL()) out.push(f.key + ':' + i);
          }); return out; }"""
    )
    assert diff == []


def test_filmstrip_pages_are_stable(page):
    counts = page.evaluate(
        """() => Object.values(SilentFilm.films).map(f => {
          const a = SilentFilm.makeStrip(f), b = SilentFilm.makeStrip(f);
          return [f.key, a.length, a.every((u, i) => u === b[i])]; })"""
    )
    for key, n, same in counts:
        assert n >= 1, key
        assert same, key


# 自家人的名字放在私有主题里（themes/<你家>/private_names.txt，一行一个，不随公开包走）；没有就跳过
PRIVATE_NAMES = sorted((ROOT / "themes").glob("*/private_names.txt"))


@pytest.mark.skipif(not PRIVATE_NAMES, reason="没有私有名单")
def test_engine_has_no_household_names():
    """放映机和画风的代码里（注释也算）不许出现自家人的名字；这两层要原样发给别人家用。"""
    words = [w for f in PRIVATE_NAMES for w in f.read_text(encoding="utf-8").split() if w]
    pattern = re.compile("|".join(map(re.escape, words)))
    hits = []
    for folder in ("engine", "styles"):
        for f in (ROOT / folder).glob("*.js"):
            for n, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
                if pattern.search(line):
                    hits.append(f"{f.name}:{n}")
    assert hits == []


@FAMILY
def test_score_follows_moods_and_cues(page):
    r = page.evaluate(
        """() => { const f = BASE, sc = SilentFilm.buildScore(f);
          const chaseStart = SilentFilm.slideStart(f, 5);           // 「别跑！」那格起换追逐
          const firstAfter = sc.find(e => e.kind === 'note' && e.t > chaseStart);
          const glides = sc.filter(e => e.kind === 'glide').map(e => +e.t.toFixed(3));
          const sorted = sc.every((e, i) => i === 0 || sc[i - 1].t <= e.t);
          const cardStart = SilentFilm.slideStart(f, 1), cardEnd = SilentFilm.slideStart(f, 2);
          const inCard = sc.filter(e => e.kind === 'note' && e.t > cardStart && e.t < cardEnd);
          return { sorted, gap: firstAfter.t - chaseStart, step: SilentFilm.MOODS.chase.stepMs / 1000,
                   glides, ducked: inCard.every(e => e.vol < 0.06), total: SilentFilm.totalDuration(f),
                   last: sc[sc.length - 1].t }; }"""
    )
    assert r["sorted"]
    assert abs(r["gap"] - r["step"]) < 1e-6          # 换情绪从头起拍：第一拍落在一个 stepMs 之后
    assert len(r["glides"]) == 5                      # 三声噗＋滑倒＋落地
    assert r["ducked"]                                # 字幕卡里音量收小
    assert r["last"] < r["total"]


@pytest.mark.parametrize(
    ("patch", "needle"),
    [
        ("f.mood = 'disco'", "不在曲库里"),
        ("f.slides[2].cues = [{at: 0.5, sfx: 'boom'}]", "音效 boom 不存在"),
        ("f.slides[2].cues = [{at: 2, sfx: 'slip'}]", "at 要在 0~1"),
        ("f.slides[2].cues = 'slip'", "cues 要是数组"),
    ],
)
def test_validation_catches_bad_music(page, patch, needle):
    errs = page.evaluate(
        f"""() => {{ const o = BASE;
          const f = Object.assign({{}}, o, {{ slides: o.slides.map(s => Object.assign({{}}, s)) }});
          {patch}; return SilentFilm.validateFilm(f); }}"""
    )
    assert any(needle in e for e in errs), errs


def test_old_scripts_without_mood_still_play(page):
    """没写 mood 的老式剧本（film.music 一整首连着弹）照样能排出音。"""
    r = page.evaluate(
        """() => { const o = BASE;
          const f = Object.assign({}, o, { mood: undefined, music: Object.assign({}, SilentFilm.MOODS.comedy),
            slides: o.slides.map(s => Object.assign({}, s, { mood: undefined, cues: undefined })) });
          return [SilentFilm.validateFilm(f), SilentFilm.buildScore(f).length]; }"""
    )
    assert r[0] == [], r[0]
    assert r[1] > 50


def test_legacy_music_needs_positive_step(page):
    errs = page.evaluate(
        """() => { const o = BASE;
          const f = Object.assign({}, o, { mood: undefined, music: Object.assign({}, SilentFilm.MOODS.comedy),
            slides: o.slides.map(s => Object.assign({}, s, { mood: undefined, cues: undefined })) });
          f.music.stepMs = 0; return SilentFilm.validateFilm(f); }"""
    )
    assert any("stepMs" in e for e in errs), errs


@FAMILY
def test_start_exactly_on_a_cue_schedules_it_at_once(page):
    """从某个音效的准确时刻开播或跳转，不等下一次 50ms 调度就排上。"""
    r = page.evaluate(
        """() => { const f = BASE, sc = SilentFilm.buildScore(f);
          const slip = sc.find(e => e.kind === 'glide' && e.f0 === 1000);
          const pn = SilentFilm.createPianist(); pn.setFilm(f);
          pn.play(slip.t); const a = pn.stats().scheduled;
          pn.seek(slip.t); const b = pn.stats().scheduled - a;
          pn.pause(); return [a, b]; }"""
    )
    assert r[0] >= 1 and r[1] >= 1, r
