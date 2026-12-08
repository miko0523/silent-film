---
name: silent-film
description: 默片工作室——把一个故事拍成 30 秒左右的老电影默片（手绘线条、黑白胶片、字幕卡、默片钢琴），交付手机能看的长胶卷图和 mp4。触发：拍个默片、做个小电影、把这个故事拍出来、老电影、默片、silent film。纯代码，不用生图模型，不联网。
---

# 默片工作室

你要做的事：听一个故事 → 写一份剧本文件 → 出长胶卷自己看一遍 → 改到看得懂 → 导出视频 → 发给对方。
**对方只需要讲故事，不需要学任何格式。** 下面的格式是写给你的。

## 运行前提（先确认，缺了就照「没有命令行时」那段降级）

- **你要能在本机执行命令**（跑 python 脚本）。出长胶卷、导视频、查元件目录都靠它。
- 一个装了 `requirements.txt` 的 Python：`pip install -r requirements.txt`。建议单独建个虚拟环境，之后所有命令都用**这同一个** python 跑（下文写的 `python` 指的就是它，比如 `.venv/bin/python tools/filmstrip.py …`）。
- 一个浏览器内核：`python -m playwright install chromium`；本机装了 Chrome 也行，工具会自动退到它。
- 导视频要 `ffmpeg`（mac：`brew install ffmpeg`；Debian/Ubuntu：`sudo apt install ffmpeg`）。找不到时工具会直接说。
- 所有命令在本仓库根目录跑。

**没有命令行时**（只能读写文件、不能执行）：照第一～四步写好剧本文件，第三步的元件清单看包里的 `元件目录.md`（就是 catalog.py 的输出）。把剧本交给能执行命令的人，请对方照第五、六步出长胶卷和视频，**把长胶卷要回来自己看一遍**，有问题你改剧本、对方重跑。不要把没看过的成品当交付。

---

## 第一步：把故事拆成 4～6 幕

不要先问一堆问题。故事里缺的你自己补，补的东西在交付时说一句。只有一种情况先问：故事里有对方自己或家人，而你不知道他们长什么样（发型、衣服）。问一次，问完就做。

拆幕的规矩（这几条比画得好看更重要）：
- **一幕只做一件事**，一眼看得出谁在干什么。两件事就拆成两幕。
- **整部片 25～40 秒**：每幕 3.5～5 秒，字幕卡 2～3 秒，片头 3 秒，剧终 2.5 秒。
- **画面讲不清的，才用字幕卡补一句**，放在那一幕前面。字幕卡一行不超过 10 个字，最多两行。
- **最后一幕要有一个落点**：一个动作、一个表情、一个物件（爱心、灯、拥抱），观众看完知道故事结束在哪。
- 每幕写一句 `label`（长胶卷里的说明），用大白话写这一幕发生了什么。

## 第二步：选画风和情绪

- 画风二选一：`stickman`（火柴人，纸面白底，适合搞笑、动作多的故事）、`silhouette`（剪影，月夜逆光，适合温柔、浪漫、安静的故事）。
- 情绪曲（整部片 `mood`，某一幕换情绪就在那一幕写 `mood`）：comedy 喜剧、romance 抒情、warm 温馨、tense 紧张、chase 追逐、wistful 惆怅。
- 动作音效（某一幕的 `cues`，`at` 是这一幕的 0～1 时刻）：slip 滑倒、pop 噗、thud 落地、rise 往上飘、twinkle 亮晶晶、surprise 一愣。只给关键动作配，一幕最多两三个。

## 第三步：查有哪些元件

```
python tools/catalog.py --style stickman      # 或 silhouette
```
它列出这个画风所有能用的东西：背景、角色（person，剪影还有 child）、动物、道具（角色能拿在手里）、场景件、满屏效果（下雨），每个能摆的姿势，还有情绪曲和音效的名字。**只用列表里有的名字和姿势。** 想看长什么样：浏览器开 `gallery.html`，或 `python tools/gallery.py` 出总览图。

故事里的东西库里没有时，按顺序选：
1. 换一个意思接近的（猫→兔、礼物→提包、星空→ nightSky 背景）。
2. 用字幕卡把它说出来，画面上不画。
3. 真的绕不开才自己画一个新元件（见文末「自己加元件」），**画完单独出一张图看认不认得出，认不出就退回 1 或 2。**

## 第四步：写剧本文件

在 `films/` 下新建一个文件（文件名就用片子的英文短名，比如 `films/rainy-day.js`），照这个样子写，**不写任何画图代码**：

```js
(function () {
  const G = 455;   // 地面线（纸面和剪影背景都是 455）
  SilentFilm.registerFilm({
    key: 'rainy-day',                 // 小写英文开头，和文件名一样
    name: '《雨天》',
    credit: '编剧的名字',
    style: 'stickman',
    defaultTone: 'sepia',             // silver 黑白 / sepia 泛黄 / night 靛蓝
    mood: 'warm',
    slides: [
      { type: 'title', title: '雨 天', subtitle: 'A SILENT SHORT · 1926', credit: '编剧 & 主演：某某', duration: 3, label: '片头' },
      { type: 'intertitle', lines: ['她忘了带伞。'], duration: 2.2, label: '字幕卡' },
      { type: 'scene', duration: 4.5, key: 0.6, label: '她在雨里跑，头上顶着包',
        mood: 'chase', cues: [{ at: 0.7, sfx: 'slip' }],
        scene: { background: 'paper', ground: G, items: [
          { el: 'tree', at: [680, G] },
          { el: 'person', look: { hair: 'long', outfit: 'skirt' }, pose: 'run', from: [80, G], to: [520, G], hold: 'bag' },
          { el: 'rain' }
        ] } },
      // ……更多幕
      { type: 'end', title: '剧 终', subtitle: 'THE END', duration: 2.5, label: '剧终' }
    ]
  });
})();
```

摆位置的规矩：
- 画面 800×600，左上角是 (0, 0)。`at`／`from`／`to` 是元件**脚底中点**，站在地上的东西 y 写 455。
- 人 `scale: 1` 大约 220 高。主角放在 x 120～680 之间，别贴边；两个人之间至少留 120。
- `from`/`to` 是这一幕从哪走到哪；`between: [0.2, 0.8]` 只在这段时间里移动；`ease: 'out'` 停下来慢一点。
- 按时间换姿势：`pose: [{ until: 0.6, pose: 'run' }, { pose: 'fall' }]`。
- `facing: -1` 朝左（走路不写会跟着走的方向）。`hold: 'umbrella'` 拿东西，只能拿道具。
- `show: [0.7, 1]` 只在 70%～100% 出现（比如最后冒出来的爱心）。
- 拟声字：`{ say: '啊！', at: [x, y], from: 0.4, until: 0.8 }`，放在说话那个人头顶上方一点。
- items 按顺序画，后面的盖在前面的上面：**背景件先写，人后写，下雨最后写。**
- 人的外貌：`look: { hair, outfit, hat }`，hair 有 none / short / long / ponytail / twintails / bun，outfit 有 plain / pants / skirt / dress。故事里有女生就给她头发和衣服，别让所有人都长一个样。
- **速度要像真人**：走路每秒约 140 像素，跑步每秒约 500 像素（scale 1 时）。镜头里只想挪一小段，就用 `between: [0, 0.4]` 把移动压进前四成时间，之后换 `stand`；别让人花一整幕慢慢跑一小段，那是慢动作。出胶卷时工具会打印「提醒：…会像慢动作」，照着改。
- **剪影画风：高处的黑东西会先消失。** 人能被地平线那层光衬出来，伞、帽子、举高的手在头顶以上，落在全黑的天里就没了。下雨撑伞这类戏用 `dusk` 或 `moonSky`；要月亮就另放一个实心 `moon` 元件（`moonSky` 自带的月亮在亮天里只剩一圈细线）。
- `key`：长胶卷截这一幕的哪一刻（0～1）。选这一幕「最能讲清楚」的那一刻，通常是动作做完的时候，比如摔倒之后、爱心出现之后。

## 第五步：出长胶卷，自己看

```
python tools/filmstrip.py films/rainy-day.js
```
剧本写错了，这一步会直接报出来（第几格、第几件、错在哪），照着改；打印的「提醒」不算错，但多半是慢动作，也照着改。只想校验不出图：加 `--check`。没错就出 `out/rainy-day-strip-1.png`、`-2.png`。

**打开每一张图看，按这张表逐幕过**，有一条不过就改剧本再出：
- [ ] 不看说明文字，光看画面，能说出这一幕谁在干什么吗？
- [ ] 主角的脸和身子有没有被别的东西挡住（伞、气球、树、另一个人）？
- [ ] 有没有东西出了画面或贴着边被切掉？
- [ ] 截到的是对的那一刻吗？（摔倒那幕截到的是摔倒，不是还在跑）
- [ ] 字幕卡和后面那一幕说的是同一件事吗？
- [ ] 剪影画风：黑色的人和背景分得开吗？（天太黑就换 moonSky 或 dusk，或给 nightSky 调大 glow）

## 第六步：导出视频

```
python tools/export_video.py films/rainy-day.js
```
出 `out/rainy-day.mp4`（800×600，H.264＋AAC，手机能直接放，带配乐）。导出失败不会弄坏上一次导出的旧视频。

## 第七步：交付

发给对方：长胶卷图（一张一条消息，别拼成一张超长图，聊天软件会压缩到看不清）＋ mp4。你只能发文字的话，告诉对方文件在哪，请能发文件的人代发。
附一两句：画风和情绪选了什么；哪些是你自己补的；哪里你觉得还能更好。然后问对方想改哪里，**按对方说的改**（太暗、太抖、看不懂、谁不像谁），改完重出、重发。

想在电脑上边看边调：把剧本加进 `theater.html` 和 `render.html` 的 `<script>` 列表，浏览器打开 `theater.html`，地址后面加 `?film=rainy-day&t=8` 直接停在第 8 秒。

---

## 自己加元件（只在库里真没有时）

在剧本文件里、`registerFilm` 之前：
```js
SilentFilm.registerElement('stickman', 'kite', (k, x, y, opts) => {
  const { g, rc, o } = k;                 // 画线一律用 k.rc 和 k.o()；要随机用 k.rand()，不许 Math.random
  g.save(); g.translate(x, y); g.scale(opts.scale * opts.facing, opts.scale);
  rc.polygon([[0, -120], [30, -80], [0, -40], [-30, -80]], o({ fill: '#c9b89a', fillStyle: 'hachure' }));
  rc.line(0, -40, 0, 0, o({ strokeWidth: 2 }));
  g.restore();
}, { label: '风筝', kind: 'prop', poses: ['still'], height: 120, grip: 0 });
```
`(x, y)` 是底部中点。画完先单独看：写一部只有一幕、只放这个元件的小片子出长胶卷，认得出再用。

## 不要做的

- 不改 `engine/` 和 `styles/` 里的代码来迁就一部片。放映机改了，别的片子会跟着变。
- 不在一幕里塞三件事、五个人。
- 不用字幕卡把整个故事念出来——那就不是默片了。
- 不发没自己看过的长胶卷。
