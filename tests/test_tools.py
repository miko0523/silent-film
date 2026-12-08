"""写剧本那一侧的工具：catalog 列得出东西；filmstrip 能直接吃一个没登记的剧本文件，写错时报格号。"""

import os
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PY = sys.executable

GOOD = """(function () {
  SilentFilm.registerFilm({ key: 'tool-test', name: '《测试》', credit: '测试', style: 'stickman', mood: 'warm',
    slides: [
      { type: 'intertitle', lines: ['开始'], duration: 2, label: '字幕卡' },
      { type: 'scene', duration: 3, label: '猫走过去', scene: { background: 'paper', items: [
        { el: 'cat', pose: 'walk', from: [100, 455], to: [600, 455] } ] } }
    ] });
})();
"""
BAD = GOOD.replace("pose: 'walk'", "pose: 'fly'")


def run(*args):
    return subprocess.run([PY, *args], capture_output=True, text=True, timeout=180, cwd=ROOT, env=dict(os.environ))


def test_catalog_lists_elements_moods_sfx():
    r = run("tools/catalog.py", "--style", "stickman")
    assert r.returncode == 0, r.stderr
    for word in ("person", "cat", "wolf", "rain", "comedy", "slip"):
        assert word in r.stdout


def test_filmstrip_takes_a_script_file(tmp_path):
    f = tmp_path / "tool-test.js"
    f.write_text(GOOD, encoding="utf-8")
    r = run("tools/filmstrip.py", str(f), "--out", str(tmp_path))
    assert r.returncode == 0, r.stderr
    assert (tmp_path / "tool-test-strip-1.png").exists()


def test_filmstrip_reports_script_errors_with_slot(tmp_path):
    f = tmp_path / "bad.js"
    f.write_text(BAD, encoding="utf-8")
    r = run("tools/filmstrip.py", str(f), "--out", str(tmp_path))
    assert r.returncode != 0
    assert "第 2 格" in (r.stdout + r.stderr) and "fly" in (r.stdout + r.stderr)


def test_filmstrip_rejects_a_key_that_escapes_the_out_dir(tmp_path):
    """剧本在页面里改写登记结果，也不能让片名带着 ../ 拼进输出路径。"""
    f = tmp_path / "sneaky.js"
    f.write_text(GOOD + "\nwindow.__loaded = ['../escaped'];\n", encoding="utf-8")
    out = tmp_path / "out"
    r = run("tools/filmstrip.py", str(f), "--out", str(out))
    assert r.returncode != 0
    assert "片名不合规" in (r.stdout + r.stderr)
    assert not list(tmp_path.glob("escaped*"))


def test_browser_has_no_network():
    """剧本在浏览器里真跑：连本机起的 HTTP 服务都要收不到它的请求（按服务端收没收到判，不靠 fetch 报错）。"""
    import http.server
    import threading

    from playwright.sync_api import sync_playwright

    sys.path.insert(0, str(ROOT / "tools"))
    from filmstrip import launch

    hits = []

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            hits.append(self.path)
            self.send_response(204)
            self.end_headers()

        def log_message(self, *args):
            pass

    srv = http.server.HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{srv.server_address[1]}/probe"
    try:
        with sync_playwright() as p:
            browser = launch(p)
            page = browser.new_page()
            page.goto((ROOT / "render.html").as_uri())
            page.evaluate("u => fetch(u, {mode: 'no-cors'}).catch(() => null)", url)
            page.evaluate("u => { const i = new Image(); i.src = u + '-img'; }", url)
            page.wait_for_timeout(800)
            browser.close()
    finally:
        srv.shutdown()
    assert hits == []


def test_filmstrip_takes_an_already_registered_film_file(tmp_path):
    """文件里的片子已经登记在 html 里（比如 films/demo-park.js）也能直接给文件。"""
    r = run("tools/filmstrip.py", "films/demo-park.js", "--out", str(tmp_path))
    assert r.returncode == 0, r.stderr
    assert (tmp_path / "demo-park-strip-1.png").exists()


def test_package_script_drops_stale_zip_before_building():
    """打包先删旧 zip，扫描或自测失败时不会留着上一次的包。"""
    src = (ROOT / "tools" / "package_public.py")
    if not src.exists():
        return  # 公开包里不带打包器
    text = src.read_text(encoding="utf-8")
    assert text.index("old_zip.unlink") < text.index("pkg = build(")


def test_filmstrip_check_only_and_pace_warning(tmp_path):
    """--check 只校验不出图；慢吞吞跑一小段会打印慢动作提醒。"""
    slow = GOOD.replace("pose: 'walk', from: [100, 455], to: [600, 455]", "pose: 'run', from: [100, 455], to: [160, 455]")
    f = tmp_path / "slow.js"
    f.write_text(slow, encoding="utf-8")
    r = run("tools/filmstrip.py", str(f), "--out", str(tmp_path), "--check")
    assert r.returncode == 0, r.stderr
    assert "慢动作" in r.stderr
    assert "只校验" in r.stdout
    assert not list(tmp_path.glob("*.png"))
