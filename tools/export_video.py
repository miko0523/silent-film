"""导出 mp4：无头浏览器逐帧渲染＋离线配乐，ffmpeg 合成 H.264 / AAC，iPhone 能直接放。

用法：
    python tools/export_video.py oyster [--tone silver] [--out out/] [--no-music]
    python tools/export_video.py path/to/my-film.js   # 没登记进 render.html 的新剧本，直接给文件
输出：out/<film>.mp4（800×600，32fps，每个 16fps 画面重复 2 次；H.264 yuv420p ＋ AAC，faststart）
帧号 i 对应 t = i / 10，带转场黑和老胶片滤镜，和放映厅看到的一样。
依赖：playwright（浏览器启动同 filmstrip.py）＋系统 ffmpeg。不联网，只读本仓库文件。
"""

from __future__ import annotations

import argparse
import base64
import pathlib
import shutil
import subprocess
import sys
import wave

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from filmstrip import launch, load_film  # noqa: E402

SAMPLE_RATE = 44100
OUT_FPS = 32   # 16 帧画面每帧正好出两次，不抖
# PATH 里没有时按顺序再看这几处（mac 用 Homebrew 装的在 /opt/homebrew 或 /usr/local，后台进程的 PATH 常常不带它们）
FALLBACK_FFMPEG = ("/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/usr/bin/ffmpeg")
BATCH = 20  # 每次 evaluate 取多少帧（太多一次传的 base64 太大）

# 页面里：开一个渲染器，按帧号出 PNG；配乐出 16 位 PCM 的 base64
JS_SETUP = """([k]) => {
  const f = SilentFilm.films[k];
  window.__exp = { film: f, canvas: document.createElement('canvas') };
  window.__exp.r = SilentFilm.createRenderer(window.__exp.canvas);
  return [Math.round(SilentFilm.totalDuration(f) * SilentFilm.FPS), SilentFilm.FPS];
}"""
JS_FRAMES = """([start, end, tone]) => {
  const e = window.__exp, out = [];
  for (let i = start; i < end; i++) {
    e.r.renderAt(e.film, i / SilentFilm.FPS, { tone: tone || undefined });
    out.push(e.canvas.toDataURL('image/png').split(',', 2)[1]);
  }
  return out;
}"""
JS_AUDIO = """async ([duration, sampleRate]) => {
  const buf = await SilentFilm.renderMusic(window.__exp.film, { duration, sampleRate });
  const x = buf.getChannelData(0), pcm = new Int16Array(x.length);
  for (let i = 0; i < x.length; i++) pcm[i] = Math.round(Math.max(-1, Math.min(1, x[i])) * 32767);
  const bytes = new Uint8Array(pcm.buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}"""


def find_ffmpeg() -> str:
    path = shutil.which("ffmpeg") or next((f for f in FALLBACK_FFMPEG if pathlib.Path(f).exists()), None)
    if not path:
        hint = "mac 上装：brew install ffmpeg" if sys.platform == "darwin" else "装一下：sudo apt install ffmpeg"
        raise SystemExit(f"找不到 ffmpeg，导不了视频。{hint}")
    return path


def write_wav(path: pathlib.Path, pcm: bytes) -> None:
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(pcm)


def export(film: str, tone: str | None, out: pathlib.Path, music: bool = True) -> pathlib.Path:
    ffmpeg = find_ffmpeg()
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
        film = load_film(page, film)   # 片名，或者没登记的 .js 剧本文件
        mp4 = out / f"{film}.mp4"
        tmp = out / f".{film}.part.mp4"  # 先写临时文件，成功才替换成品，中途失败不坏旧片
        wav = out / f".{film}.wav"
        n_frames, fps = page.evaluate(JS_SETUP, [film])
        duration = n_frames / fps
        if music:
            write_wav(wav, base64.b64decode(page.evaluate(JS_AUDIO, [duration, SAMPLE_RATE])))

        cmd = [ffmpeg, "-y", "-hide_banner", "-loglevel", "error",
               "-f", "image2pipe", "-framerate", str(fps), "-c:v", "png", "-i", "-"]
        if music:
            cmd += ["-i", str(wav), "-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", "160k"]
        cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
                "-r", str(OUT_FPS), "-movflags", "+faststart", str(tmp)]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        try:
            for start in range(0, n_frames, BATCH):
                for b64 in page.evaluate(JS_FRAMES, [start, min(n_frames, start + BATCH), tone]):
                    proc.stdin.write(base64.b64decode(b64))
            proc.stdin.close()
            code = proc.wait()
        except BaseException:
            proc.kill()
            proc.wait()
            tmp.unlink(missing_ok=True)
            raise
        finally:
            browser.close()
            wav.unlink(missing_ok=True)
        if errors:
            tmp.unlink(missing_ok=True)
            raise RuntimeError("页面报错，旧片没动：" + "; ".join(errors))
    if code != 0:
        tmp.unlink(missing_ok=True)
        raise RuntimeError(f"ffmpeg 失败（退出码 {code}），旧片没动")
    tmp.replace(mp4)
    return mp4


def main() -> int:
    ap = argparse.ArgumentParser(description="把一部默片导出成 mp4（画面＋配乐）")
    ap.add_argument("film")
    ap.add_argument("--tone", choices=["silver", "sepia", "night"])
    ap.add_argument("--out", type=pathlib.Path, default=ROOT / "out")
    ap.add_argument("--no-music", action="store_true", help="不要配乐（只出画面，没有音轨）")
    args = ap.parse_args()
    print(export(args.film, args.tone, args.out, music=not args.no_music))
    return 0


if __name__ == "__main__":
    sys.exit(main())
