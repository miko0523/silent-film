"""元件总览图：每种画风的所有元件、每个姿势各画一格，拼成一张 PNG。

用法：
    python tools/gallery.py [--style stickman] [--out out/]
输出：out/gallery-stickman.png、out/gallery-silhouette.png（每格下面写「元件名 · 姿势」），
      out/gallery-looks-stickman.png、out/gallery-looks-silhouette.png（人的发型 × 衣服，几种组合配动作）
不联网，只读本仓库文件。
"""

import argparse
import base64
import pathlib
import sys

from filmstrip import launch
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
STYLES = ["stickman", "silhouette"]


def make_gallery(styles: list[str], out: pathlib.Path) -> list[pathlib.Path]:
    out.mkdir(parents=True, exist_ok=True)
    paths = []
    with sync_playwright() as p:
        browser = launch(p)
        page = browser.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto((ROOT / "gallery.html").as_uri())
        page.wait_for_function("window.__ready === true", timeout=30000)
        if errors:
            raise RuntimeError("页面报错：" + "; ".join(errors))
        for style in styles:
            for fn, prefix in (("makeGallery", "gallery"), ("makeLookGallery", "gallery-looks")):
                url = page.evaluate(f"(s) => window.{fn}(s)", style)
                path = out / f"{prefix}-{style}.png"
                path.write_bytes(base64.b64decode(url.split(",", 1)[1]))
                paths.append(path)
        browser.close()
    return paths


def main() -> int:
    ap = argparse.ArgumentParser(description="出元件总览 PNG")
    ap.add_argument("--style", choices=STYLES, help="只出一种画风（默认两种都出）")
    ap.add_argument("--out", type=pathlib.Path, default=ROOT / "out")
    args = ap.parse_args()
    for path in make_gallery([args.style] if args.style else STYLES, args.out):
        print(path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
