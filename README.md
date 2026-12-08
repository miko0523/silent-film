# 默片工作室 · Silent Film Studio

把一个故事拍成 30 秒左右的老电影默片：手绘抖动线条、黑白胶片颗粒和划痕、黑底字幕卡、默片钢琴配乐。
纯代码（Rough.js＋Canvas＋Web Audio），不用生图模型，不联网。交付手机能直接看的长胶卷图和 mp4。

给 AI 用：读 `SKILL.md`，照着做——听一个故事，写一份剧本文件，出长胶卷自己检查，导出视频。
给人用：浏览器打开 `theater.html` 看示范片《公园里的气球》；打开 `gallery.html` 看全部元件。

## 装

```
pip install -r requirements.txt
python -m playwright install chromium     # 本机有 Chrome 也行，会自动退到它
```
导视频还要系统 `ffmpeg`（mac：`brew install ffmpeg`；Debian/Ubuntu：`sudo apt install ffmpeg`）。

## 常用命令

```
python tools/catalog.py --style stickman          # 列出能用的元件、姿势、参数、情绪曲、音效
python tools/filmstrip.py films/demo-park.js      # 出长胶卷 → out/demo-park-strip-*.png
python tools/export_video.py films/demo-park.js   # 出视频 → out/demo-park.mp4
python tools/gallery.py                           # 元件总览图
python -m pytest -q tests                         # 回归测试
```

## 结构

- `engine/`：放映机。时间轴、字幕卡、老胶片滤镜、元件注册和数据场景、配乐总谱、默片钢琴、长胶卷。
- `styles/`：画风。火柴人（stickman）、剪影（silhouette），各带一整套元件：人（八个姿势，可选发型和衣服）、猫狗狼兔鸟、道具、场景件、背景、下雨。
- `films/`：剧本。每部片一个文件，全写数据，不写画图代码。示范见 `films/demo-park.js`。
- `tools/`：命令行工具。`vendor/rough.js` 是 Rough.js 4.6.6（MIT，许可见 `vendor/LICENSE-roughjs.txt`）。

## 自己家的署名和角色

片名框、胶片边上的小字、默认导演都在 `SilentFilm.configureStudio({ name, edgeMark, director })`。
建一个 `themes/<你家>/studio.js` 调它，再在 `theater.html`、`render.html` 里引入，就是你家的电影院。
想让自家角色出镜，按 `SKILL.md` 末尾「自己加元件」注册，放在你自己的 themes 目录里。

## 许可

MIT，见 `LICENSE`。内附的 Rough.js 是它自己的 MIT 许可，见 `vendor/LICENSE-roughjs.txt`。
