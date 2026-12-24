# True Web Clone

**给 Codex 一个网址，得到能在本地点开的网页。再说一句想怎么改，保留原件，换个版本继续试。**

[看 30 秒中文演示](https://skynotsilent.github.io/true-web-clone/?lang=zh#film) · [在线试改](https://skynotsilent.github.io/true-web-clone/play/#vinyl) · [下载 Skill](https://skynotsilent.github.io/true-web-clone/download/true-web-clone.zip) · [交互实测](https://skynotsilent.github.io/true-web-clone/trials.html) · [English](README.md)

<a href="https://skynotsilent.github.io/true-web-clone/?lang=zh#film">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/media/preview-zh.webp">
    <img src="docs/media/poster-zh.jpg" width="960" alt="给出网址，把 Night Shift 改成 Day Break，点新按钮验证唱片动效">
  </picture>
</a>

True Web Clone 是开源的 **Codex Skill** 和 **Node.js 命令行工具**。它用 Playwright 保存网页实际加载的 HTML、样式、脚本与资源，在桌面和模拟触屏里重复同一组操作。新网站的操作步骤来自实际页面。安装包不含案例站点的专用脚本。

## 两种用法

| 起点 | 告诉 Agent 什么 | 亲手验证 |
| --- | --- | --- |
| 已有网址 | 保留原件，再把唱片店换成新专辑、新配色和新按钮。 | [打开曲目，切换版本，再收起唱片](https://skynotsilent.github.io/true-web-clone/play/#vinyl) |
| 只有想法 | 去 Awwwards 找交互参考，从零做一个原创灯具展厅。 | [切到夜晚、开灯、拖动灯罩，再重置](https://skynotsilent.github.io/true-web-clone/orbit/?lang=zh) |

**真实获奖站实测**　[Anime.js](https://www.awwwards.com/sites/anime-js) 的本地副本改成了虚构的「上海动效节」。点「看工作坊」时，引擎仍然拆开，下一屏出现「拆解动画引擎」。原站、副本、改版在电脑和模拟触屏上共跑完 12 次往返。原件仍有两项动画差异待复核。第三方录屏留在本地，公开影片用自有网站展示同一流程。

[复制 Anime.js 实测用的两条指令](https://skynotsilent.github.io/true-web-clone/?lang=zh#award) · [查看实测范围与限制](examples/workflows/#an-awwwards-example)

## 改完再试一次

打开任一案例，改标题或颜色。操作过程中切换 **Original** 和 **Edited**，可以在同一个状态下看前后差别。[在线演示](https://skynotsilent.github.io/true-web-clone/play/)直接在浏览器内预览四个内置示例。下载 `edits.json` 后，可[把同一份改动应用到本地副本](examples/playground/)。

| 动手试 | 试着改 | 改完怎么验 |
| --- | --- | --- |
| [3D 雕塑](https://skynotsilent.github.io/true-web-clone/play/#alloy) | 金属配色和标题 | 拖动旋转，切换造型，再切回来。 |
| [粒子文字](https://skynotsilent.github.io/true-web-clone/play/#pulse) | 字母和颜色 | 长按、拖动、松开，再从圆点切换到线条。 |
| [照片轮播](https://skynotsilent.github.io/true-web-clone/play/#trail) | 换一张本地封面图 | 滑到雪景再回来。导出时把封面和 JSON 放在同一目录。 |
| [唱片商店](https://skynotsilent.github.io/true-web-clone/play/#vinyl) | 专辑名和封套 | 打开曲目，再收回唱片。 |

**[在 Studio 里点选元素](https://skynotsilent.github.io/true-web-clone/demo/?studio=1)**。选中 **Night Shift**，换个专辑名。点 **Preview page**，打开 **Tracklist** 看唱片滑出，再收回去。点 **Export edits** 下载改动文件。[原始示例](https://skynotsilent.github.io/true-web-clone/demo/)始终保留。

## 适合什么场景

- 设计师想换首屏标题、配色或图片，在真实布局里看效果。
- 产品经理想对比两个活动方案，保留可以点击的演示。
- 开发者迁移旧站时，想找出缺失的字体、懒加载内容和失效的交互。

## 安装并试用

准备 Node.js 20+ 和 npm。[下载 ZIP](docs/download/true-web-clone.zip)，将其中的 `true-web-clone` 文件夹放入 [Codex 技能目录](https://learn.chatgpt.com/docs/build-skills)，例如 `~/.agents/skills/`。进入解压后的 `true-web-clone` 目录执行以下两行，安装依赖和 Chromium。

```sh
npm ci
npm run browser
```

**有网址时，先发第一条。**

```text
$true-web-clone https://skynotsilent.github.io/true-web-clone/demo/
把这个页面复刻到本地。保留原件，断网后在桌面和触屏分别展开、收起曲目，给我看唱片滑出和收回的过程。
```

**接着在同一会话里改版。**

```text
另做一版 Sora Lane 的 Day Break，红色封套配黄色背景，按钮改成 Explore tracks，保留唱片动效，再试一次打开和收起，保存 edits.json。
```

[复制适合自己网址的提示词](https://skynotsilent.github.io/true-web-clone/#start) · [查看可重用的修改文件](examples/field-notes/edits.json)

**没有网址时，从这条开始。**

```text
$true-web-clone 去 Awwwards 找适合灯具展厅的交互灵感，从零做一个原创 ORBIT 网站。能拖动旋转灯具、切换白天和夜晚、点亮台灯，光斑随角度移动。在电脑和手机上试一遍，告诉我参考了哪些设计。
```

编程 Agent 根据参考写新页面，Skill 指导它记录来源、保留可编辑代码、检查交互和另做改版。[展厅源码](docs/orbit/) · [操作步骤](docs/orbit/journey.json) · [参考资料和复验命令](examples/workflows/#start-from-a-brief)

## 本地跑通原创案例

从仓库根目录运行。依赖安装好后，示例使用自带页面，不需要模型或 API 密钥。源站会在改版前关闭。

```sh
git clone https://github.com/SkyNotSilent/true-web-clone.git
cd true-web-clone
npm ci --prefix skills/true-web-clone
npm run browser --prefix skills/true-web-clone
node examples/field-notes/run.mjs outputs/sideform
node outputs/sideform/variant/serve.mjs
```

打开终端输出的地址，点击 **Explore tracks**。按 Ctrl+C 停止服务。打开 `outputs/sideform/variant/experience.html`，或[在线拖动时间轴](https://skynotsilent.github.io/true-web-clone/replay.html)，对照改版前后的动画。再次运行时请换一个新的输出目录。

| 原版 Night Shift | 改版 Day Break |
| --- | --- |
| ![蓝色封套](docs/media/before.jpg) | ![红色封套](docs/media/after.jpg) |

## 换成自己的网页

从仓库根目录运行，将 `URL` 替换为有权复刻的页面。每次使用新目录，或去掉 `--out` 由工具分配。

```sh
SKILL=skills/true-web-clone
URL=https://skynotsilent.github.io/true-web-clone/demo/
node "$SKILL/scripts/clone.mjs" "$URL" --experience --out outputs/original
node "$SKILL/scripts/edit.mjs" --studio outputs/original
```

1. 在 `comparison.html` 查看参考图、本地回放和像素差异。`BRIEF.json` 会区分已尝试的操作和没点过的控件。目标控件若未覆盖，可按[采集指南](skills/true-web-clone/references/runner.md)补采。
2. 打开编辑器地址，点选标题或按钮，修改文字、颜色或字号。点击 **Export edits**，把下载的 `edits.json` 放到仓库根目录。按 Ctrl+C 关闭编辑器。
3. 运行下方命令生成独立版本。想继续改时，调整 JSON，换一个输出目录。还可以[换图、设定字体或替换整套配色](skills/true-web-clone/references/editing.md)。

```sh
node "$SKILL/scripts/edit.mjs" outputs/original edits.json --out outputs/variant
node outputs/variant/serve.mjs
```

请通过 `serve.mjs` 预览，修改会在浏览器中应用。`EDIT-REPORT.json` 记录初始修改和交互复测结果，仍要检查折行、可读性与交互后的内容。

逐词入场的标题可以[保留动画分层，只在指定主题改色](skills/true-web-clone/references/editing.md#change-an-animated-title-in-one-theme)。例如两种模式都换文案，暗色模式用品牌金，浅色模式沿用原来的字色。

**自己上手试一遍。** 已安装 Chrome 时，下面的命令会打开独立窗口，只允许页面向本地预览服务发送 GET 请求。试试录制时没点过的按钮，关窗后查看 HTTP 错误、被拦截的请求和脚本异常计数。把路径换成 `outputs/original` 可以对照原件。

```sh
node "$SKILL/scripts/play.mjs" outputs/variant --browser chrome
node "$SKILL/scripts/play.mjs" outputs/variant --browser chrome --touch
```

## 到底复刻了多少

把结论限定到**实测的屏幕和操作路径**。先在原站走一遍，再在禁止外网请求的复刻件和改版上重做。

| 要确认的问题 | 如何核对 |
| --- | --- |
| 静态布局是否还原 | 在 `comparison.html` 看两种宽度的图片、字体、像素差异和缺失资源。 |
| 操作是否生效 | 正反滚动、拖拽或滑动，在 `experience.html` 看输入、中间帧、目标内容和返回状态。背景动画可能掩盖控件失效。 |
| 视频和画廊是否真的工作 | 看画面里的内容和视频播放时间。空白的三维网格同样可能响应拖拽。 |
| 动画能否停下来 | 在同一块区域分别检查播放、暂停和恢复。长按时看中间状态，松开后再检查是否恢复。 |
| 改版后是否仍然可用 | 核对实际字色、旁边没要求改的内容、面板展开和关闭。保留原版的检查结论。 |

已知具体任务时，先运行 `node "$SKILL/scripts/clone.mjs" "$URL" --inspect --out outputs/scout`，根据 `TARGETS.json` 补全 `outputs/scout/plan.json` 的操作，再将计划交给采集命令并指定新目录。[操作计划指南](skills/true-web-clone/references/runner.md)涵盖开场采样、位移方向、触摸手势和多视频播放检查。WebGPU 或特定编码可在已安装 Chrome 时加入 `--browser chrome`。

同样的屏幕宽度，1×、2× 和 3× 设备可能请求不同图片。遇到高分屏漏图，在[采集计划](skills/true-web-clone/references/runner.md#check-responsive-images-on-a-phone)中加上 `"extraMobileDpr":[2,3]`，重新采集，再用 `--touch --dpr 2` 复验原件和改版。

## 使用 Skill 有什么差别

[十个 Awwwards 获奖网站的 GPT‑5.6 sol 实测](examples/motion-trial/README.zh-CN.md)覆盖 WebGPU 画廊、多视频面板、轮换标题、沉浸式展览、虚拟滚动、长按文字漩涡、双转盘、生成艺术、3D 章节跳转和带实时钟面的滑动作品集。使用与不使用 Skill 的 Agent 都从干净上下文开始。我们先在 Chrome 里操作原站，再阻断副本外网请求，对复刻件和改版件重做相同动作。

**[关掉面板，等两秒会怎样？](https://skynotsilent.github.io/true-web-clone/trials.html)** 在 Baseline Studio 的细化复测里，两组都播出了三支视频。无 Skill 改版短暂返回首页后出现错误，使用组继续播放。随后按正常速度重测三轮，都出现了这个差别。两次控制动画时钟的录制都没捕捉到错误。[逐站结果和数据](examples/motion-trial/README.zh-CN.md)分开记录了原对照和工程复验。

**[暂停时点击，画布还会有反应吗？](https://skynotsilent.github.io/true-web-clone/trials.html#pulse)** booleanSequence 的两版都能激起涟漪。切换符号以后，无 Skill 版连同整个蓝白主题一起改了色。使用组只把指定的说明改黄。我们又用第二份 JSON 单独调整说明区的底色，解决白底黄字偏淡的问题。

[动手改出第三版](https://skynotsilent.github.io/true-web-clone/trials.html#handoff)。修改唱片页的艺人名，比较两种底色，下载 JSON。用它生成新版后，工具还会在关闭曲目面板时再次检查署名。

**还有什么会失败？** Griflan Labs 细化复测中，无 Skill 的改版在滚动后丢了作品。使用组保留了曲面画廊，拖拽时测到 11 路播放中的视频纹理，仍有文件缺失。Fine Acts 的两版都能连转两次转盘，只有无 Skill 组改对了轮换词。运行 `python3 examples/motion-trial/compare.py griflan drag --delivery both` 即可[查看逐步数据](examples/motion-trial/method.md)。

### 早期截图测试

两组使用相同模型、任务和浏览器工具，分别从空白会话开始。表中统计差异像素占比不超过 2% 的画面对数，pixelmatch 灵敏度为 0.1。

| 测试 | 不用 Skill | 使用 Skill | 观察 |
| --- | ---: | ---: | --- |
| GPT‑6，三个真实网站和一次改版 | 11/17 | 13/17 | 差距来自 Glide 手机端的两帧。两组都未完整还原 Inkfish 视频。 |
| GPT‑5.6，合成工作坊页面及其改版 | 8/8 | 8/8 | 两组均能断开源站后加载日程。Skill 组可以直接改 JSON 生成第三版。 |

每组只跑一次，多张截图来自同一页面。GPT‑6 测试早于编辑器上线，GPT‑5.6 使用当时的安装包。这些数字不能推算任意网站的成功率。[查看方法和逐帧数据](examples/agent-trial/) · [Awwwards 案例](examples/awwwards/) · [15 个早期网址的失败与复测](examples/generalization/)

## 使用边界

`PASS` 仅表示抽样检查通过。`REVIEW` 表示有差异或资源缺失。`BLOCKED` 表示验证没有完成。退出码分别为 0、2、1。自动采集针对单个页面，私有接口、受限视频、异步动画和 WebGL 都可能造成缺口。工具无法还原后端或完整工程源码。

请只使用有授权的页面，避免登录、表单和交易。页面脚本会运行，建议用隔离浏览器预览。第三方素材、采集记录和网络日志请留在本地。[MIT 许可证](LICENSE) 适用于本项目。
