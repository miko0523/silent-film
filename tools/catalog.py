"""列出能用的东西：两种画风的元件（名字、类别、姿势、参数）、情绪曲、动作音效。

写剧本前先跑一遍，只用这里列出来的名字。
用法：python tools/catalog.py [--style stickman|silhouette] [--json]
"""

import argparse
import json
import sys

from filmstrip import ROOT, launch
from playwright.sync_api import sync_playwright

JS = """() => {
  const SF = SilentFilm, out = { styles: {}, moods: {}, sfx: {} };
  for (const [style, lib] of Object.entries(SF.elements)) {
    out.styles[style] = Object.entries(lib).map(([name, e]) => ({
      name, label: e.meta.label, kind: e.meta.kind, poses: e.meta.poses,
      params: (e.meta.params || []).map(p => p + ((e.meta.checks || {})[p] && e.meta.checks[p].desc ? `（${e.meta.checks[p].desc}）` : '')), ground: e.meta.ground }));
  }
  for (const [k, m] of Object.entries(SF.MOODS)) out.moods[k] = m.label;
  for (const [k, s] of Object.entries(SF.SFX)) out.sfx[k] = s.label;
  return out;
}"""

KIND_ORDER = ["background", "character", "animal", "prop", "scenery", "effect"]
KIND_LABEL = {"background": "背景", "character": "角色", "animal": "动物", "prop": "道具（角色可以 hold）",
              "scenery": "场景件", "effect": "满屏效果（不写位置）"}


def main() -> int:
    ap = argparse.ArgumentParser(description="列出元件、情绪曲、音效")
    ap.add_argument("--style", choices=["stickman", "silhouette"])
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()
    with sync_playwright() as p:
        browser = launch(p)
        page = browser.new_page()
        page.goto((ROOT / "render.html").as_uri())
        page.wait_for_function("window.__ready === true", timeout=15000)
        cat = page.evaluate(JS)
        browser.close()
    if args.style:
        cat["styles"] = {args.style: cat["styles"][args.style]}
    if args.json:
        print(json.dumps(cat, ensure_ascii=False, indent=1))
        return 0
    for style, items in cat["styles"].items():
        print(f"## 画风 {style}")
        for kind in KIND_ORDER:
            rows = [e for e in items if e["kind"] == kind]
            if not rows:
                continue
            print(f"- {KIND_LABEL[kind]}")
            for e in rows:
                extra = f"；参数 {', '.join(e['params'])}" if e["params"] else ""
                ground = f"；地面线 {e['ground']}" if e.get("ground") else ""
                print(f"  - {e['name']}（{e['label']}）姿势：{' / '.join(e['poses'])}{extra}{ground}")
        print()
    print("## 情绪曲（film.mood / slide.mood）")
    print("  " + "、".join(f"{k} {v}" for k, v in cat["moods"].items()))
    print("## 动作音效（slide.cues 的 sfx）")
    print("  " + "、".join(f"{k} {v}" for k, v in cat["sfx"].items()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
