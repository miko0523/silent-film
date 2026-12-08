// 《公园里的气球》· 示范片：全片只写数据场景，不写一行画图代码（元件见 gallery.html）
(function () {
  const G = 455;   // 地面线
  const HER = { hair: 'long', outfit: 'skirt' };   // 拿气球的女生；撑伞来的男生不写 look（原样）
  const park = [
    { el: 'sun', at: [660, 190], scale: 0.9 },
    { el: 'tree', at: [120, G], scale: 1.1 }
  ];

  SilentFilm.registerFilm({
    key: 'demo-park',
    name: '《公园里的气球》',
    credit: '示范剧本',
    style: 'stickman',
    defaultTone: 'sepia',
    mood: 'comedy',
    slides: [
      { type: 'title', title: '公 园 里 的 气 球', subtitle: 'A DATA-DRIVEN SILENT SHORT · 1926', credit: '元件库示范片', duration: 3.0, label: '片头' },
      { type: 'intertitle', lines: ['晴天，公园里。'], duration: 2.0, label: '字幕卡', mood: 'warm' },
      {
        type: 'scene', duration: 4.0, key: 0.6, label: '她拿着气球散步，小猫在长椅上打盹', mood: 'warm',
        scene: {
          background: 'paper', ground: G,
          items: [
            ...park,
            { el: 'cloud', from: [240, 150], to: [300, 150] },
            { el: 'bench', at: [600, G] },
            { el: 'cat', pose: 'sit', at: [620, 405], facing: -1 },
            { el: 'person', look: HER, pose: [{ until: 0.55, pose: 'walk' }, { pose: 'stand' }], from: [150, G], to: [420, G], between: [0, 0.55], hold: 'balloon' }
          ]
        }
      },
      {
        type: 'scene', duration: 4.0, key: 0.75, label: '一阵风，气球飞走了', mood: 'comedy',
        cues: [{ at: 0.3, sfx: 'rise' }, { at: 0.45, sfx: 'surprise' }],
        scene: {
          background: 'paper', ground: G,
          items: [
            ...park,
            { el: 'cloud', from: [300, 150], to: [420, 150], ease: 'out' },
            { el: 'bench', at: [600, G] },
            { el: 'cat', pose: [{ until: 0.45, pose: 'sit' }, { pose: 'stand' }], at: [620, 405], facing: -1 },
            { el: 'person', look: HER, pose: [{ until: 0.4, pose: 'stand' }, { pose: 'point' }], at: [420, G] },
            { el: 'balloon', from: [444, 375], to: [720, 230], between: [0.28, 1], ease: 'in' },
            { say: '呼——', at: [230, 230], from: 0.2, until: 0.6 },
            { say: '啊！', at: [470, 200], from: 0.45, until: 0.9 }
          ]
        }
      },
      { type: 'intertitle', lines: ['快追！'], duration: 2.0, label: '字幕卡', mood: 'chase' },
      {
        type: 'scene', duration: 4.5, key: 0.75, label: '小猫追气球，人跟着跑，一跤滑倒', mood: 'chase',
        cues: [{ at: 0.55, sfx: 'slip' }, { at: 0.62, sfx: 'thud' }],
        scene: {
          background: 'paper', ground: G,
          items: [
            { el: 'tree', at: [680, G] },
            { el: 'bird', pose: 'fly', from: [840, 150], to: [-60, 110] },
            { el: 'balloon', from: [260, 300], to: [900, 220] },
            { el: 'cat', pose: 'run', from: [80, G], to: [880, G] },
            { el: 'person', look: HER, pose: [{ until: 0.55, pose: 'run' }, { pose: 'fall' }], from: [-120, G], to: [400, G], between: [0.15, 0.55], facing: 1 },
            { say: '哎哟！', at: [330, 340], from: 0.64, until: 1 }
          ]
        }
      },
      { type: 'intertitle', lines: ['下雨了……'], duration: 2.0, label: '字幕卡', mood: 'wistful' },
      {
        type: 'scene', duration: 4.5, key: 0.85, label: '坐在长椅上淋雨，有人撑伞走过来', mood: 'wistful',
        cues: [{ at: 0.65, sfx: 'twinkle' }],
        scene: {
          background: 'paper', ground: G,
          items: [
            { el: 'cloud', at: [260, 150], scale: 1.4 },
            { el: 'cloud', at: [560, 130], scale: 1.2 },
            { el: 'tree', at: [110, G] },
            { el: 'bench', at: [380, G] },
            { el: 'person', look: HER, pose: 'sit', at: [370, G] },
            { el: 'person', pose: [{ until: 0.6, pose: 'walk' }, { pose: 'stand' }], from: [860, G], to: [470, G], between: [0, 0.6], facing: -1, hold: 'umbrella' },
            { el: 'rain' }
          ]
        }
      },
      {
        type: 'scene', duration: 4.5, key: 0.85, label: '雨停了，小猫叼回了气球', mood: 'warm',
        cues: [{ at: 0.7, sfx: 'twinkle' }],
        scene: {
          background: 'paper', ground: G,
          items: [
            ...park,
            { el: 'person', look: HER, pose: [{ until: 0.6, pose: 'stand' }, { pose: 'wave' }], at: [260, G] },
            { el: 'person', pose: 'stand', at: [360, G], facing: -1, hold: 'flower' },
            { el: 'balloon', from: [764, 400], to: [474, 400], between: [0, 0.6] },
            { el: 'cat', pose: [{ until: 0.6, pose: 'walk' }, { pose: 'sit' }], from: [800, G], to: [510, G], between: [0, 0.6], facing: -1 },
            { el: 'heart', at: [310, 180], scale: 1.4, show: [0.7, 1] },
            { say: '喵～', at: [560, 330], from: 0.62, until: 1 }
          ]
        }
      },
      { type: 'end', title: '剧 终', subtitle: 'THE END', duration: 2.6, label: '剧终' }
    ]
  });
})();
