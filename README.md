# Skena · 自由画布

在 VS Code、ChatGPT 和 Cindy 中打开同一份本地 `.canvas`。用卡片整理想法，拉一条线连接相关内容，再把需要补充的地方留给 AI。

[下载观星示例](https://github.com/kitsunetohu/skena/blob/codex/obsidian-canvas/tests/fixtures/obsidian-canvas/05-stargazing.canvas) · [安装桌面插件](https://github.com/kitsunetohu/skena/blob/codex/obsidian-canvas/desktop/README.md) · [从源码构建](#从源码构建)

![深色画布。周末观星计划分为选址、装备和拍摄三条路线，每一条都连接具体任务。](docs/pics/stargazing.png)

> 自由画布的源码和安装脚本在 [codex/obsidian-canvas 分支](https://github.com/kitsunetohu/skena/tree/codex/obsidian-canvas)。本页展示该分支的功能，主分支保留上游代码。

## 第一次打开

| 使用环境 | 打开方式 |
| --- | --- |
| VS Code | 在扩展面板选择「从 VSIX 安装」，安装后用 VS Code 打开示例。若之前指定过文本编辑器，右键标签选择「重新打开编辑器方式」→ Skena Canvas。 |
| ChatGPT 桌面端 | 将安装包解压到固定目录，运行 `node install.mjs`。在本地对话里说「用 Skena 在右侧浏览器打开观星画布」，并给出文件路径。 |
| Cindy | 在支持 v3 插件、Node 进程和 MCP Apps 的客户端导入 `.cindy` 包，调用 `open_canvas`。当前通过了模拟宿主测试，实际兼容性取决于客户端版本。 |

**让各端指向同一个本地文件。** 上传到对话的副本不会跟着原件更新。桌面端支持不超过 512 KiB 的标准画布。直接点击文件链接能否显示画布取决于宿主是否支持文件面板，看到 JSON 时可用右侧浏览器打开。

在 VS Code 受限模式下，可以直接编辑标准画布，无需信任文件夹。此时只操作当前文档，文件和媒体只显示引用路径，不启动代码执行、AI、MCP 或索引。按 Ctrl+S 保存，也可使用 VS Code 的自动保存。

## 把问题留在卡片旁边

右键「选择地点」，点「批注」，输入「如果云层太厚，有哪些室内备选活动？」并按 Ctrl+Enter。浅黄色的批注会通过连线指向相关内容。

![浅色画布。右键选中的卡片，菜单第二项是批注。](docs/pics/stargazing-menu.png)

保存后告诉 Agent「查看这张画布的待处理批注，回复第一个问题」。它可以沿连线找到原卡片。批注使用普通文本标记 `## 💬 @agent [ ]`，完成后变为 `[x]`，也可以重新打开。创建批注不会自动唤醒 Agent。

## 多个窗口一起编辑

你在调整「准备装备」，另一个窗口在修改「制作星空相册」。两边提交后，编辑器会对照打开时的版本，按卡片和连线 ID 合并改动。

| 角落提示 | 含义和操作 |
| --- | --- |
| 已保存 | 本次写入已完成，可以切换窗口。受限模式下若显示「待保存」，请按 Ctrl+S。 |
| 其他应用已更新 | 编辑器已收到新版画布。桌面端空闲时每隔几秒检查一次。 |
| 存在冲突 | 两边改了同一张卡片或同一条线，且结果不同。暂停写入并保留屏幕上的草稿。先复制要保留的改动，再点「重新加载」并确认，最后补回草稿。 |

双方改成相同内容会直接接受。删除与修改碰撞、新连线失去端点、画布扩展数据不兼容时也会暂停。合并以已提交的版本为准。VS Code 受限模式由文档系统处理磁盘冲突，未保存的文档不会同步给其他应用。直接调用工具提交过期版本时，需先重新读取文件。第三方编辑器不一定遵守同一把文件锁。

## 常用操作

| 目标 | 操作 |
| --- | --- |
| 新建和编辑 | 双击空白处新建，双击卡片编辑。Ctrl+Enter 提交，Esc 取消。 |
| 连线 | 选中卡片后拖动边缘圆点，双击连线编辑文字。 |
| 多选和打组 | 在空白处框选，Shift 点击增减选区。Ctrl+G 打组，Ctrl+Shift+G 解组。移动组框会带走完全包含的卡片。 |
| 排列 | 多选后使用「对齐」和「排列」，可统一宽高、等距分布或排成网格。 |
| 移动与复制 | Alt 拖动或 Ctrl+D 复制，Shift 拖动锁轴，方向键微调。 |
| 浏览 | 空格拖动平移，Ctrl 加滚轮缩放。点左下角适配全图，右侧齿轮可开启小地图和网格吸附。 |
| 查找 | Ctrl+F 搜索文字、链接、路径和组名，回车跳转。 |

## 从源码构建

推荐 Node.js 24、npm 和 Windows x64。首次安装依赖后，每次发布只需运行 `npm run release`。界面测试默认使用 Edge，也可以通过 `BROWSER_CHANNEL` 指定已安装的兼容浏览器。

```sh
git switch codex/obsidian-canvas
npm ci
npm --prefix desktop ci
npm run release
```

版本取自根目录 `package.json`。发布命令运行类型检查、画布测试、受限模式测试和桌面交互测试，再核对三个包内的版本号。产物放在 `dist/release/<版本号>/`，不会自动上传或安装。

| 安装包 | 用途 |
| --- | --- |
| `skena-<版本号>-<平台>.vsix` | VS Code，包含构建平台的原生依赖 |
| `skena-chatgpt-<版本号>.zip` | ChatGPT 本地插件和浏览器入口 |
| `skena-canvas-<版本号>.cindy` | Cindy 插件 |

三端共用 [画布组件](https://github.com/kitsunetohu/skena/blob/codex/obsidian-canvas/src/webview/canvas/FreeCanvas.tsx) 和 [合并规则](https://github.com/kitsunetohu/skena/blob/codex/obsidian-canvas/src/shared/freeMerge.ts)。[桌面适配说明](https://github.com/kitsunetohu/skena/blob/codex/obsidian-canvas/desktop/README.md) 包含本地服务的权限、安装和卸载步骤。

## 兼容性与来源

本分支基于 [Skena 0.17.128](https://github.com/dmarienko/skena/tree/2c0e455908415ba57f8e2e8dfa210d310573cd16)，采用 [MIT 许可](LICENSE)。沿用上游扩展 ID，安装此分支会替换同一配置中的商店版。

自由画布支持 [JSON Canvas](https://jsoncanvas.org/spec/1.0/) 的文本、文件、链接、分组和连线，保留原坐标及扩展字段。可信工作区可预览本地笔记和图片，包含上游专用节点或分区的画布可使用原有高级视图。完整模式可能在工作区部署 MCP 脚本及配置。桌面端和受限模式不执行 Obsidian 社区插件。
