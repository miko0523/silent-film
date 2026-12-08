"""元件库和数据场景的回归测试：每个元件每个姿势都能画、画两次一样；数据场景校验；示范片能放、能出长胶卷。

跑法：python -m pytest -q tests
"""

import pathlib

import pytest
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
STYLES = ["stickman", "silhouette"]
MIN_ELEMENTS = {
    "person", "cat", "dog", "rabbit", "bird",
    "hat", "umbrella", "flower", "bag", "heart", "balloon", "lantern", "star",
    "house", "tree", "bench", "lamp", "moon", "sun", "cloud",
}
PERSON_POSES = {"stand", "walk", "run", "wave", "fall", "bow", "sit", "point"}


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
        assert not errors, errors
        yield pg
        browser.close()


def test_minimum_element_list(page):
    lib = page.evaluate(
        "() => Object.fromEntries(Object.entries(SilentFilm.elements).map(([s, l]) =>"
        " [s, Object.fromEntries(Object.entries(l).map(([n, e]) => [n, e.meta.poses]))]))"
    )
    for style in STYLES:
        assert MIN_ELEMENTS <= set(lib[style]), (style, MIN_ELEMENTS - set(lib[style]))
        assert PERSON_POSES <= set(lib[style]["person"])
        for animal in ("cat", "dog", "rabbit", "bird"):
            assert {"stand", "walk"} <= set(lib[style][animal]), (style, animal)
    assert PERSON_POSES <= set(lib["silhouette"]["child"])
    assert "paper" in lib["stickman"]
    assert {"moonSky", "nightSky", "dusk"} <= set(lib["silhouette"])


@pytest.mark.parametrize("style", STYLES)
def test_every_element_and_pose_draws_the_same_twice(page, style):
    """每个元件每个姿势：不报错、不碰 Math.random、真画出了东西、同一时刻画两次一样。"""
    r = page.evaluate(
        """(style) => { const SF = SilentFilm, lib = SF.elements[style], out = { bad: [], blank: [], diff: [], n: 0 };
          const c = document.createElement('canvas'), r = SF.createRenderer(c);
          const shot = f => { r.renderAt(f, 0.8, { fade: false, fx: false }); return c.toDataURL(); };
          const rnd = Math.random; Math.random = () => { throw new Error('用了 Math.random'); };
          try {
            for (const [name, e] of Object.entries(lib)) for (const pose of e.meta.poses) {
              out.n++;
              try {
                const f = SF.previewFilm(style, name, pose);
                const errs = SF.validateFilm(f); if (errs.length) { out.bad.push(`${name}/${pose}: ${errs}`); continue; }
                const a = shot(f); shot(SF.previewFilm(style, name, pose, { phase: 0.7 })); const b = shot(f);
                if (a !== b) out.diff.push(`${name}/${pose}`);
                if (e.meta.kind !== 'background') {
                  const empty = Object.assign({}, f, { slides: [Object.assign({}, f.slides[0], {
                    scene: Object.assign({}, f.slides[0].scene, { items: [] }) })] });
                  if (shot(empty) === a) out.blank.push(`${name}/${pose}`);
                }
              } catch (err) { out.bad.push(`${name}/${pose}: ${err.message}`); }
            }
          } finally { Math.random = rnd; }
          return out; }""",
        style,
    )
    assert r["n"] >= 30
    assert r["bad"] == []
    assert r["blank"] == []
    assert r["diff"] == []


def test_held_props_draw(page):
    bad = page.evaluate(
        """() => { const SF = SilentFilm, out = [], c = document.createElement('canvas'), r = SF.createRenderer(c);
          for (const style of ['stickman', 'silhouette']) for (const prop of ['umbrella', 'balloon', 'bag', 'hat', 'flower']) {
            const f = SF.previewFilm(style, 'person', 'walk', { hold: prop });
            const errs = SF.validateFilm(f); if (errs.length) { out.push(errs.join()); continue; }
            r.renderAt(f, 0.5, { fx: false }); const a = c.toDataURL();
            r.renderAt(SF.previewFilm(style, 'person', 'walk'), 0.5, { fx: false });
            if (a === c.toDataURL()) out.push(`${style}/${prop} 没画出来`);
          } return out; }"""
    )
    assert bad == []


def shot_errors(page, items, extra=""):
    return page.evaluate(
        f"""(items) => {{ const f = {{ key: 'shot-test', name: 't', style: 'stickman', slides: [
              {{ type: 'title', title: 't', duration: 1 }},
              {{ type: 'scene', duration: 2, label: 'x', scene: {{ background: 'paper', items }} }}] }};
          {extra}; return SilentFilm.validateFilm(f); }}""",
        items,
    )


@pytest.mark.parametrize(
    ("items", "needle"),
    [
        ([{"el": "unicorn", "at": [100, 455]}], "没有元件 unicorn"),
        ([{"el": "cat", "pose": "fly", "at": [100, 455]}], "姿势 fly 不支持"),
        ([{"el": "cat", "pose": [{"until": 0.5, "pose": "walk"}, {"pose": "dance"}], "at": [1, 2]}], "姿势 dance 不支持"),
        ([{"el": "cat", "at": [100, "455"]}], "at 要是 [x, y] 两个数字"),
        ([{"el": "cat", "from": [0, 455], "to": [600]}], "to 要是 [x, y] 两个数字"),
        ([{"say": "", "at": [300, 250]}], "say 缺字"),
        ([{"say": "喵", "at": [300, 250], "from": 0.8, "until": 0.4}], "from 要小于 until"),
        ([{"el": "cat", "at": [1, 2], "hold": "umbrella"}], "只有角色能 hold"),
        ([{"el": "person", "at": [1, 2], "hold": "tree"}], "不是道具"),
        ([{"el": "cat", "at": [1, 2], "pos": "walk"}], "不认识 pos"),
        ([{"el": "cat", "from": [0, 455], "to": [9, 455], "ease": "bounce"}], "ease 只能是"),
        ([{"el": "cat", "pose": [], "at": [1, 2]}], "pose 要是字符串"),
        ([{"el": "person", "at": [1, 2], "look": {"hairs": "long"}}], "look 不认识 hairs"),
        ([{"el": "person", "at": [1, 2], "look": {"hair": "afro"}}], "look.hair 不支持"),
        ([{"el": "person", "at": [1, 2], "look": {"outfit": "kimono"}}], "look.outfit 不支持"),
        ([{"el": "person", "at": [1, 2], "look": {"hat": "yes"}}], "look.hat 只能是"),
        ([{"el": "cat", "at": [1, 2], "look": {"hair": "long"}}], "不认识 look"),
    ],
)
def test_shot_validation_catches(page, items, needle):
    errs = shot_errors(page, items)
    assert any(needle in e and e.startswith("第 2 格") for e in errs), errs


LOOK_CHARACTERS = [("stickman", "person"), ("silhouette", "person"), ("silhouette", "child")]


@pytest.mark.parametrize(("style", "name"), LOOK_CHARACTERS)
def test_every_look_and_pose_draws_the_same_twice(page, style, name):
    """每种 hair × outfit 在每个姿势下：能过校验、不碰 Math.random、画两次一样；不是默认外貌的要真和原样不同。"""
    r = page.evaluate(
        """([style, name]) => { const SF = SilentFilm, L = SF.parts.LOOK, out = { bad: [], diff: [], same: [], n: 0 };
          const c = document.createElement('canvas'), r = SF.createRenderer(c);
          const shot = f => { r.renderAt(f, 0.8, { fade: false, fx: false }); return c.toDataURL(); };
          const rnd = Math.random; Math.random = () => { throw new Error('用了 Math.random'); };
          try {
            for (const pose of SF.elements[style][name].meta.poses) {
              const plain = shot(SF.previewFilm(style, name, pose));
              for (const hair of L.hair) for (const outfit of L.outfit) {
                const tag = `${pose}/${hair}+${outfit}`; out.n++;
                try {
                  const f = SF.previewFilm(style, name, pose, { look: { hair, outfit } });
                  const errs = SF.validateFilm(f); if (errs.length) { out.bad.push(`${tag}: ${errs}`); continue; }
                  const a = shot(f); shot(SF.previewFilm(style, name, 'run', { look: { hair, outfit }, phase: 0.7 })); const b = shot(f);
                  if (a !== b) out.diff.push(tag);
                  if ((hair !== 'none' || outfit !== 'plain') && a === plain) out.same.push(tag);
                } catch (err) { out.bad.push(`${tag}: ${err.message}`); }
              }
            }
          } finally { Math.random = rnd; }
          return out; }""",
        [style, name],
    )
    assert r["n"] == 8 * 6 * 4
    assert r["bad"] == []
    assert r["diff"] == []
    assert r["same"] == []


@pytest.mark.parametrize(("style", "name"), LOOK_CHARACTERS)
def test_default_look_is_the_old_picture(page, style, name):
    """look 不写、写空对象、写全默认值，画出来一模一样；hat 只在剪影大人上默认戴。"""
    r = page.evaluate(
        """([style, name]) => { const SF = SilentFilm, c = document.createElement('canvas'), r = SF.createRenderer(c), out = [];
          const shot = (pose, look) => { r.renderAt(SF.previewFilm(style, name, pose, { look }), 0.8, { fade: false, fx: false }); return c.toDataURL(); };
          const hatDefault = style === 'silhouette' && name === 'person';
          for (const pose of SF.parts.PERSON_POSES) {
            const old = shot(pose);
            if (shot(pose, {}) !== old) out.push(`${pose}: look {}`);
            if (shot(pose, { hair: 'none', outfit: 'plain' }) !== old) out.push(`${pose}: 全默认`);
            if (shot(pose, { hat: hatDefault }) !== old) out.push(`${pose}: hat 默认值`);
            if (shot(pose, { hat: !hatDefault }) === old) out.push(`${pose}: hat 反过来没变`);
          } return out; }""",
        [style, name],
    )
    assert r == []


def test_shot_validation_lists_everything_at_once(page):
    errs = shot_errors(
        page,
        [{"el": "unicorn", "at": [1, 2]}, {"el": "cat", "pose": "fly", "at": [1, 2]}, {"say": "", "at": [1, 2]}],
        "f.slides[1].scene.background = 'ocean'",
    )
    joined = "\n".join(errs)
    for needle in ("没有背景 ocean", "第 1 件（unicorn）", "第 2 件（cat）：姿势 fly", "第 3 件（拟声字）：say 缺字"):
        assert needle in joined, errs


def test_registering_bad_element_throws(page):
    msg = page.evaluate(
        """() => { try { SilentFilm.registerElement('stickman', 'Bad Name', 1, { kind: 'monster' }); return ''; }
          catch (e) { return e.message; } }"""
    )
    assert "注册不了" in msg and "meta.kind" in msg and "poses" in msg


def test_demo_film_is_all_data_and_makes_a_strip(page):
    r = page.evaluate(
        """() => { const f = SilentFilm.films['demo-park'];
          const scenes = f.slides.filter(s => s.type === 'scene');
          const strip = SilentFilm.makeStrip(f), again = SilentFilm.makeStrip(f);
          return { errs: SilentFilm.validateFilm(f), allData: scenes.every(s => typeof s.scene === 'object'),
                   noCode: !f.scenes, dur: SilentFilm.totalDuration(f), pages: strip.length,
                   same: strip.every((u, i) => u === again[i]),
                   moods: f.slides.filter(s => s.mood).length, cues: f.slides.filter(s => s.cues).length }; }"""
    )
    assert r["errs"] == []
    assert r["allData"] and r["noCode"]
    assert 25 <= r["dur"] <= 40
    assert r["pages"] >= 1 and r["same"]
    assert r["moods"] >= 3 and r["cues"] >= 3


def test_background_and_item_params_are_typed(page):
    """参数写错类型（比如黄昏的太阳写成坐标数组）注册时就报，不拖到渲染。"""
    errs = page.evaluate(
        """() => { const mk = (bg, items) => ({ key: 'param-test', name: 't', credit: 't', style: 'silhouette',
            slides: [{ type: 'scene', duration: 2, label: 'x', scene: { background: bg, items } }] });
          return [
            SilentFilm.validateFilm(mk({ name: 'dusk', sun: [300, 200] }, [])),
            SilentFilm.validateFilm(mk({ name: 'nightSky', glow: 3 }, [])),
            SilentFilm.validateFilm(mk({ name: 'moonSky', moon: 560 }, [])),
            SilentFilm.validateFilm(mk('nightSky', [{ el: 'rain', amount: 'lots' }])),
            SilentFilm.validateFilm(mk({ name: 'dusk', sun: 300 }, [{ el: 'rain', amount: 80 }])) ]; }"""
    )
    assert any("sun" in e and "数字" in e for e in errs[0]), errs[0]
    assert any("glow" in e for e in errs[1]), errs[1]
    assert any("moon" in e and "[x, y]" in e for e in errs[2]), errs[2]
    assert any("amount" in e for e in errs[3]), errs[3]
    assert errs[4] == [], errs[4]


def test_every_param_must_have_a_check(page):
    msg = page.evaluate(
        """() => { try { SilentFilm.registerElement('stickman', 'kiteTest', () => {},
            { label: '风筝', kind: 'prop', poses: ['still'], height: 10, params: ['wind'] }); return ''; }
          catch (e) { return String(e); } }"""
    )
    assert "wind" in msg and "校验" in msg
