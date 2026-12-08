"""出长胶卷：无头浏览器打开 render.html，把一部片子拼成几张竖长 PNG。

用法：
    python tools/filmstrip.py oyster [--tone silver] [--per-page 4] [--out out/]
    python tools/filmstrip.py path/to/my-film.js      # 没登记进 render.html 的新剧本，直接给文件
输出：out/<film>-strip-1.png, -2.png ...（每张适合直接发聊天）
依赖：playwright。先用 playwright 自带的 chromium；本机没装就退到系统 Chrome（mac 上一般都有）。
不联网，只读本仓库文件。
"""

import argparse
import base64
import pathlib
import re
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent


# 渲染只读本地文件，用不着网：剧本是 JS、在浏览器里真跑，所以把浏览器的网整个掐掉——
# 所有请求走一个不存在的代理（连本机回环也不例外），域名一律解析失败，WebRTC 不许绕开代理。
OFFLINE_ARGS = [
    "--proxy-server=http://127.0.0.1:9",
    "--proxy-bypass-list=<-loopback>",
    "--host-resolver-rules=MAP * ~NOTFOUND",
    "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
]


def launch(p):
    """先用 playwright 自带 chromium，没装就用系统 Chrome。两种都断网启动。"""
    try:
        return p.chromium.launch(args=OFFLINE_ARGS)
    except Exception as first:  # noqa: BLE001
        try:
            return p.chromium.launch(channel="chrome", args=OFFLINE_ARGS)
        except Exception:  # noqa: BLE001
            raise first from None


def load_film(page, film: str) -> str:
    """film 是已登记的片名，或者一个 .js 剧本文件路径（临时加载进页面）。返回片名 key。

    剧本写错时 registerFilm 会抛错，这里把错误原样带出来（带格号，一次列全）。
    """
    if not film.endswith(".js"):
        known = page.evaluate("Object.keys(SilentFilm.films)")
        if film not in known:
            raise SystemExit(f"没有这部片：{film}（现有：{', '.join(known)}）")
        return film
    path = pathlib.Path(film).resolve()
    if not path.is_file():
        raise SystemExit(f"找不到剧本文件：{path}")
    # 记下这个文件注册了哪几部（同名片已经登记在 html 里时也算，文件里的版本覆盖它）
    page.evaluate("""() => { window.__loaded = []; const reg = SilentFilm.registerFilm;
      SilentFilm.registerFilm = f => { reg(f); window.__loaded.push(f.key); }; }""")
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_script_tag(content=path.read_text(encoding="utf-8"))
    page.wait_for_timeout(50)
    if errors:
        raise SystemExit("剧本有问题：\n" + "\n".join(errors))
    loaded = page.evaluate("window.__loaded")
    if len(loaded) != 1:
        raise SystemExit(f"剧本文件里要正好注册一部片（registerFilm），现在是 {len(loaded)} 部")
    # 片名会拼进输出文件名：页面里的脚本能改 __loaded，这里在 Python 侧再按引擎的规则卡一次，防路径穿越
    if not isinstance(loaded[0], str) or not re.fullmatch(r"[a-z][a-z0-9_-]*", loaded[0]):
        raise SystemExit("片名不合规：要小写英文开头，只含小写字母、数字、- 和 _")
    return loaded[0]


def make_strip(film: str, tone: str | None, per_page: int, out: pathlib.Path, check_only: bool = False) -> list[pathlib.Path]:
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = launch(p)
        page = browser.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto((ROOT / "render.html").as_uri())
        page.wait_for_function("window.__ready === true", timeout=15000)
        if errors:
            raise RuntimeError("页面报错：" + "; ".join(errors))
        film = load_film(page, film)
        for w in page.evaluate("([k]) => SilentFilm.paceWarnings(SilentFilm.films[k])", [film]):
            print("提醒：" + w, file=sys.stderr)
        if check_only:
            secs = page.evaluate("([k]) => SilentFilm.totalDuration(SilentFilm.films[k])", [film])
            print(f"剧本没问题：{film}，{secs:.1f} 秒（只校验，没出图）")
            browser.close()
            return []
        urls = page.evaluate(
            "([k, tone, per]) => SilentFilm.makeStrip(SilentFilm.films[k], {tone, perPage: per})",
            [film, tone, per_page],
        )
        browser.close()
    paths = []
    for i, url in enumerate(urls, 1):
        path = out / f"{film}-strip-{i}.png"
        path.write_bytes(base64.b64decode(url.split(",", 1)[1]))
        paths.append(path)
    return paths


def main() -> int:
    ap = argparse.ArgumentParser(description="把一部默片拼成长胶卷 PNG")
    ap.add_argument("film")
    ap.add_argument("--tone", choices=["silver", "sepia", "night"])
    ap.add_argument("--per-page", type=int, default=5)
    ap.add_argument("--check", action="store_true", help="只校验剧本、打印速度提醒，不出图")
    ap.add_argument("--out", type=pathlib.Path, default=ROOT / "out")
    args = ap.parse_args()
    for path in make_strip(args.film, args.tone, args.per_page, args.out, check_only=args.check):
        print(path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
