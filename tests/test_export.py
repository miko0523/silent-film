"""导出回归测试：离线配乐（时长、逐样本一致）、导出的 mp4（编码、时长、尺寸）、视频帧和 renderAt 直出一致。

跑法：python -m pytest -q tests
导出一部片约 40 秒；产物写在 out/.test/（out/ 已被 gitignore）。
"""

import base64
import io
import json
import os
import pathlib
import shutil
import subprocess
import sys

import pytest
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import export_video  # noqa: E402
from filmstrip import launch  # noqa: E402

HAVE = [k for k in ("oyster", "lamp", "lantern", "demo-park") if (ROOT / "films" / f"{k}.js").exists()]
FILM = HAVE[0]   # 家用版是 oyster，公开包是 demo-park
FPS = 16
# 视频帧和 renderAt 直出帧的平均像素差上限（RGB 三通道 0~255 的平均绝对差）。
# 怎么定的：oyster 导出后抽 7 个时刻实测（crf 18、yuv420p），同一帧差 0.01~1.14；
# 差 4 秒的帧差 6~194。取 3.0：约是实测最大编码损失的 2.6 倍，留出色度抽样和不同机器 x264 的余量，
# 又远低于换了画面的差。相邻帧（只差雪花、划痕）有时也低于 3，所以另外要求「同帧差 < 下一帧差」来卡对齐。
MAX_MEAN_DIFF = 3.0
PROBE_FRAMES = [192, 320, 480]  # 帧号：第 12、20、30 秒，分别落在三幕里


@pytest.fixture(scope="module")
def page():
    with sync_playwright() as p:
        browser = launch(p)
        pg = browser.new_page()
        errors: list[str] = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto((ROOT / "render.html").as_uri())
        pg.wait_for_function("window.__ready === true", timeout=15000)
        assert not errors, errors
        yield pg
        browser.close()


def render_pcm(page, key):
    """离线渲染一部片的配乐，返回 (Float32 原始字节, 采样率, 片长)。"""
    return page.evaluate(
        """async ([k]) => { const f = SilentFilm.films[k], buf = await SilentFilm.renderMusic(f);
          const b = new Uint8Array(buf.getChannelData(0).buffer); let s = '';
          for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
          return [btoa(s), buf.sampleRate, SilentFilm.totalDuration(f)]; }""",
        [key],
    )


@pytest.mark.parametrize("key", HAVE)
def test_offline_music_length_and_determinism(page, key):
    a, rate, total = render_pcm(page, key)
    b, _, _ = render_pcm(page, key)
    pcm = base64.b64decode(a)
    seconds = len(pcm) / 4 / rate
    assert abs(seconds - total) <= 1 / FPS, (seconds, total)
    assert a == b, "两次离线渲染不是逐样本一致"
    assert any(pcm), "配乐全是 0"


def test_missing_ffmpeg_says_so(monkeypatch):
    monkeypatch.setattr(shutil, "which", lambda _name: None)
    monkeypatch.setattr(export_video, "FALLBACK_FFMPEG", (str(ROOT / "no-such-ffmpeg"),))
    with pytest.raises(SystemExit, match="找不到 ffmpeg"):
        export_video.find_ffmpeg()


@pytest.fixture(scope="module")
def exported():
    # 走命令行（同一进程里 page 夹具已经占着 sync_playwright，不能再开一个）
    out = ROOT / "out" / ".test"
    res = subprocess.run(
        [sys.executable, str(ROOT / "tools" / "export_video.py"), FILM, "--out", str(out)],
        capture_output=True, text=True, timeout=300,
    )
    assert res.returncode == 0, res.stderr
    return pathlib.Path(res.stdout.strip().splitlines()[-1])


def ffprobe(path):
    res = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries",
         "stream=codec_type,codec_name,width,height,pix_fmt:format=duration", "-of", "json", str(path)],
        capture_output=True, text=True, check=True,
    )
    return json.loads(res.stdout)


def test_exported_mp4_streams(page, exported):
    info = ffprobe(exported)
    v = [s for s in info["streams"] if s["codec_type"] == "video"]
    a = [s for s in info["streams"] if s["codec_type"] == "audio"]
    assert len(v) == 1 and len(a) == 1, info
    assert v[0]["codec_name"] == "h264" and v[0]["pix_fmt"] == "yuv420p"
    assert (v[0]["width"], v[0]["height"]) == (800, 600)
    assert a[0]["codec_name"] == "aac"
    total = page.evaluate("([k]) => SilentFilm.totalDuration(SilentFilm.films[k])", [FILM])
    assert abs(float(info["format"]["duration"]) - total) <= 0.2


def video_frame(path, i):
    """第 i 个 16fps 画面：32fps 输出里是第 2i、2i+1 帧，取第一帧。"""
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-vf", f"select=eq(n\\,{2 * i})",
         "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        capture_output=True, check=True,
    ).stdout
    return Image.frombytes("RGB", (800, 600), raw)


def direct_frame(page, i):
    url = page.evaluate(
        """([k, i]) => { const c = document.createElement('canvas'), r = SilentFilm.createRenderer(c);
          r.renderAt(SilentFilm.films[k], i / SilentFilm.FPS); return c.toDataURL('image/png'); }""",
        [FILM, i],
    )
    return Image.open(io.BytesIO(base64.b64decode(url.split(",", 1)[1]))).convert("RGB")


def mean_diff(a, b):
    return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3


@pytest.mark.parametrize("i", PROBE_FRAMES)
def test_video_frames_match_render_at(page, exported, i):
    got = video_frame(exported, i)
    same, nxt = mean_diff(got, direct_frame(page, i)), mean_diff(got, direct_frame(page, i + 1))
    assert same < MAX_MEAN_DIFF, (i, same)
    assert same < nxt, f"帧号 {i} 和下一帧更像，导出的帧没对齐（{same:.2f} vs {nxt:.2f}）"


def test_failed_export_keeps_old_file(tmp_path):
    """ffmpeg 中途失败时旧成品不被覆盖，临时文件也清掉。

    另起进程跑（同一进程里已有别的测试开着 playwright，同步接口不能嵌套），PATH 最前面放一个必失败的假 ffmpeg。
    """
    old = tmp_path / f"{FILM}.mp4"
    old.write_bytes(b"old-film")
    fakebin = tmp_path / "bin"
    fakebin.mkdir()
    fake = fakebin / "ffmpeg"
    fake.write_text("#!/bin/sh\ncat > /dev/null\nexit 3\n")
    fake.chmod(0o755)
    env = dict(os.environ, PATH=f"{fakebin}:{os.environ.get('PATH', '')}")
    proc = subprocess.run(
        [sys.executable, str(ROOT / "tools" / "export_video.py"), FILM, "--no-music", "--out", str(tmp_path)],
        env=env, capture_output=True, text=True, timeout=300,
    )
    assert proc.returncode != 0
    assert "旧片没动" in proc.stderr
    assert old.read_bytes() == b"old-film"
    assert not list(tmp_path.glob(".*.part.mp4"))
