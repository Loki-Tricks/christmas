<div align="center">
  <h1>NOËL · Christmas Cinema</h1>
  <p><strong>一部纯代码实时渲染的 16:9 黑金祖母绿圣诞电影短片</strong></p>
  <p>Four Scenes · 36 Seconds · Pure Three.js / GLSL & Procedural Web Audio Score</p>
  <p>
    <a href="https://loki-tricks.github.io/christmas/">在线观影（GitHub Pages）</a> ·
    <a href="#四幕分镜">四幕分镜</a> ·
    <a href="#本地运行">本地运行</a> ·
    <a href="#快捷键">快捷键</a>
  </p>
</div>

---

## 亮点

- **零外部素材 · 纯代码电影短片**：无贴图、无 3D 模型文件、无音频文件——全片 36 秒画面、星云、云海、骨骼麋鹿、圣诞树、垂柳烟花与原声配乐均由 TypeScript + Three.js + 自定义 GLSL 着色器与 Web Audio API 实时生成。
- **黑曜石黑金 + 深祖母绿高定美学**：搭配 35mm 电影胶片调色后期（暗角、微色散、有机颗粒）、选择性香槟金辉光与 16:9 宽银幕上下黑边。
- **四套独立运镜 + 光学溶解转场**：每幕拥有独立的向心 Catmull-Rom 3D 样条相机轨道与液压斯坦尼康阻尼，无顿挫、无展台感。
- **纯代码交响八音盒配乐**：内置 2.7 秒立体声音乐厅卷积混响（`ConvolverNode`）、双失谐暖弦乐合奏、钢片琴/竖琴琶音、驯鹿铃铛微鸣与远景烟花闷响。
- **一键导出高清成片**：内置 60fps 音画同步 Canvas 录制器，播完自动下载 16:9 视频文件。

## 四幕分镜

| 场景 | 时间 | 画面内容 |
| --- | --- | --- |
| **场景一 · 星海之诞** | `00:00 – 00:07.5` | 深空 FBM 体积星云、4 芒星钻星座与片头字幕，伯利恒彗星划破星云俯冲而下 |
| **场景二 · 极光云海驰骋** | `00:07.5 – 00:13.0` | 四层视差 FBM 翻涌云海与实时金色云顶反光，3 匹骨骼奔腾粒子麋鹿拉动雕花雪橇高空疾驰 |
| **场景三 · 冰晶圣域生长** | `00:13.0 – 00:21.0` | 黑曜石冰湖冲击波、双熔金螺旋自下而上生长 3.6 万颗粒子松树，顶端金丝钻芒五角星璀璨点亮 |
| **场景四 · 圣夜礼赞终章** | `00:21.0 – 00:36.0` | 巨型奔跑麋鹿绕树螺旋盘旋、7 组升空重力垂柳大烟花、银金弯月与 16:9 黄金三分海报定格 |

## 本地运行

```bash
npm install
npm run dev
```

打开浏览器访问 `http://127.0.0.1:5173/`，点击画面即可开启同步电影配乐。

构建静态产物：

```bash
npm run build
```

## 快捷键

- `Space`：播放 / 暂停
- `R`：从头重播
- `M`：开启 / 关闭配乐
- `1` / `2` / `3` / `4`：直达场景一至场景四

## 目录结构

```text
.
├── index.html                   # 16:9 宽银幕播片器与极简自动隐藏播控栏
├── src/
│   ├── main.ts                  # 播控栏交互、快捷键与进度条联动
│   ├── style.css                # 极简黑金 Liquid Glass 播控条样式
│   ├── film.ts                  # 36 秒四场景主引擎、样条运镜、35mm 后期调色与主圣诞树
│   ├── scenes.ts                # 场景一深空体积星云 & 场景二四层体积云海
│   ├── reindeer.ts              # 3 匹骨骼奔跑粒子麋鹿队、雕花雪橇与星尘尾迹
│   ├── elements.ts              # 弯月、3D 雪晶、羽化流光带、星芒流萤、镂空礼盒与垂柳烟花
│   ├── score.ts                 # 36 秒纯代码 Web Audio 音乐厅混响原声配乐
│   └── recorder.ts              # 60fps 音画同步高清视频导出
└── .github/workflows/deploy.yml # GitHub Pages 自动构建与部署工作流
```

<div align="center">
  <sub>Made with ✨ by <a href="https://github.com/Loki-Tricks">Loki-Tricks</a></sub>
</div>
