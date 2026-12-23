# True Web Clone

**把一个网页变成可以继续改的本地原型。** 保留原件，试几套文案和视觉方案，再看菜单、轮播或曲目列表还能不能用。

[看 32 秒演示](https://skynotsilent.github.io/true-web-clone/#film) · [下载 Skill](https://skynotsilent.github.io/true-web-clone/download/true-web-clone.zip) · [体验示例网页](https://skynotsilent.github.io/true-web-clone/demo/) · [English](README.md)

[![True Web Clone 唱片页改版演示](docs/media/poster.jpg)](https://skynotsilent.github.io/true-web-clone/#film)

这是一个开源的 Codex Skill，也可以直接在命令行使用。它用 Playwright 记录页面实际加载的 HTML、CSS、脚本、字体和媒体，在本地回放桌面和移动端操作。遇到新网址时，按页面中发现的资源和控件工作。安装包里没有针对获奖网站的专用脚本。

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

开启新会话，复制这段需求即可试用。

> 用 $true-web-clone 把 https://skynotsilent.github.io/true-web-clone/demo/ 复刻到本地，保留原件。再做一个新版本，专辑名改成 Day Break，艺人改成 Sora Lane，封套换成红色，背景换成黄色。请在桌面和手机视口分别打开两版曲目列表，给我对比图和可复用的修改文件。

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

打开终端输出的地址，点击 **Explore tracks**。按 Ctrl+C 停止服务。再次运行时请换一个新的输出目录。

| 原版 Night Shift | 改版 Day Break |
| --- | --- |
| ![蓝色封套](docs/media/before.jpg) | ![红色封套](docs/media/after.jpg) |

## 换成自己的网页

从仓库根目录运行，将 `URL` 替换为有权复刻的页面。每次使用新目录，或去掉 `--out` 由工具分配。

```sh
SKILL=skills/true-web-clone
URL=https://skynotsilent.github.io/true-web-clone/demo/
node "$SKILL/scripts/clone.mjs" "$URL" --out outputs/original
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

## 使用 Skill 有什么差别

两组使用相同模型、任务和浏览器工具，分别从空白会话开始。表中统计差异像素占比不超过 2% 的画面对数，pixelmatch 灵敏度为 0.1。

| 测试 | 不用 Skill | 使用 Skill | 观察 |
| --- | ---: | ---: | --- |
| GPT‑6，三个真实网站和一次改版 | 11/17 | 13/17 | 差距来自 Glide 手机端的两帧。两组都未完整还原 Inkfish 视频。 |
| GPT‑5.6，合成工作坊页面及其改版 | 8/8 | 8/8 | 两组均能断开源站后加载日程。Skill 组可以直接改 JSON 生成第三版。 |

每组只跑一次，多张截图来自同一页面。GPT‑6 测试早于编辑器上线，GPT‑5.6 使用本次安装包。这些数字不能推算任意网站的成功率。[查看方法和逐帧数据](examples/agent-trial/) · [Awwwards 案例](examples/awwwards/) · [15 个早期网址的失败与复测](examples/generalization/)

## 使用边界

`PASS` 仅表示抽样检查通过。`REVIEW` 表示有差异或资源缺失。`BLOCKED` 表示验证没有完成。退出码分别为 0、2、1。自动采集针对单个页面，私有接口、受限视频、异步动画和 WebGL 都可能造成缺口。工具无法还原后端或完整工程源码。

请只使用有授权的页面，避免登录、表单和交易。页面脚本会运行，建议用隔离浏览器预览。第三方素材、采集记录和网络日志请留在本地。[MIT 许可证](LICENSE) 适用于本项目。
