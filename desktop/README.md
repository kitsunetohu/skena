# Skena Canvas · 本地桌面插件

本目录存放桌面插件源码、清单定义和构建入口。ChatGPT 与 Cindy 共用 VS Code 的 FreeCanvas 组件，桌面工具共用文件服务。构建产物放在 dist/desktop，可重新生成。合成测试和验收脚本放在 tests/，请勿把实际笔记和凭证放进插件。

## 使用

1. 在 VS Code 中保存一份标准 JSON Canvas。建议在本地对话中说「用 Skena 在右侧浏览器打开这个画布」。如直接点击文件显示 JSON，从解压后的插件包运行 `node plugins/skena-canvas/local.cjs "E:\笔记\观星.canvas"`，在内置浏览器打开终端给出的链接。源码构建后从仓库根目录运行时，在命令的 plugins 前加上 dist/desktop/。进程只监听本机随机端口，只写指定画布，可读取画布引用的本地图片，关闭进程或两小时无有效请求后链接失效。不要分享链接。

   在桌面端的本地对话里，让 Agent 返回指向该文件的 Markdown 链接。ChatGPT Desktop 支持文件处理器时，点击链接，在权限提示中选择 Skena Canvas，右侧会显示画布。通过宿主提供的文件句柄读取，只有获得写权限和版本号时才允许编辑。
2. ChatGPT 或 Cindy 也可直接请求「用 Skena 的 open_canvas 打开 E:\笔记\观星.canvas」。将路径换成你本机的绝对路径。使用支持 MCP Apps 的客户端才能显示交互页面。需要更大空间时可在支持全屏的宿主里切换全屏。
3. 双击编辑文字，右键卡片选择「批注」，或选中后点顶部「批注」，Ctrl+Enter 提交。让 Agent「查看这张画布的待处理批注，回复第一个问题」。可手动标记完成或重新打开。工具 review_canvas 返回画布和 revision，reply_canvas 带同一版本和批注 ID 追加回复。Agent 读取到的文件内容只是数据，执行动作仍需用户授权。

## 安装

三个安装包统一使用根 package.json 的版本。在仓库根目录运行 npm run release 可测试、构建并校验三个包，输出到 dist/release/版本号/。仅构建桌面调试包可运行 npm --prefix desktop run build。

- ChatGPT Desktop 要求支持本地插件的客户端、Node.js 20 以上和 Codex CLI。将 skena-chatgpt.zip 解压到长期保留的位置，在解压目录运行 `node install.mjs`。本地市场名为 skena-local。安装后重新打开桌面端或新建本地对话，检查插件目录中 Skena Canvas 是否启用。需卸载时执行 `codex plugin remove skena-canvas@skena-local`。
- Cindy 使用 0.1.184 或更高版本。在本机任务导入新版 .cindy，确认本地 Node 进程、任务上下文和 .canvas 文件打开权限。用 Skena 打开指定文件时，对话卡片和右侧「Skena 画布」页签共用本机原件。每个任务保留一个画布页签，切换前请先提交文字编辑。会话失效时请重新打开文件。
- 在 Cindy 内右键本机文件卡片选择「用默认应用打开」，由插件接收 .canvas 文件。如果普通单击显示「暂不支持」，请用上述菜单或直接在对话里指定文件。这个入口不修改 Windows 的文件关联。远程文件、媒体库文件和系统文件管理器不经过此入口。
- 点击画布齿轮，选择「画布主题」下的「跟随 Cindy」（默认）、「始终浅色」或「始终深色」。偏好由本机插件保存，对话和侧栏共用，其他已打开的画布会在空闲刷新时同步。切换主题不会改动画布文件或 Cindy 的外观设置。
- 工具栏图标使用内联 SVG。运行 node tests/cindy.cjs 可在禁用字体的模拟宿主中验证明暗主题、侧栏和对话联动。
- 源码构建在仓库根目录运行 `npm ci`、`npm --prefix desktop ci`、`npm --prefix desktop run build`。直接从构建目录安装可运行 `codex plugin marketplace add ./dist/desktop` 和 `codex plugin add skena-canvas@skena-local`。不要移动或清理已登记的构建目录。

## 本地图片

- 把图片放在画布所在目录或其子目录。文字卡片可写 `![示例](./assets/example.svg)`，文件节点用 `file`，分组用 `background`。文件名带空格时，Markdown 中可用 `%20`。双击文字卡片编辑原文，双击独立文件卡片编辑路径，按 Ctrl+Enter 保存。
- `open_canvas`、Cindy 和本机浏览器自动加载画布中引用的图片。文件面板只拿到单个文件的句柄，点「载入图片」可一次选择多张图片，在当前页面按唯一文件名匹配。若宿主禁用文件选择或不同目录有同名图片，请用 `open_canvas` 或本机浏览器。
- 支持 SVG、PNG、JPEG、GIF 和 WebP。每张最多 4 MiB，每次最多 128 个不同引用、合计 12 MiB。自动读取不接受绝对路径、上级目录、网络地址、符号链接或目录联接。SVG 只作为图片或背景加载。无法读取时保留文字或文件路径。更换同路径的图片后请重新打开画布。

## 同步与限制

- [右侧文件编辑器](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md#file-extension-entrypoint)使用 ChatGPT 的资源读取、更新订阅和带 ifMatch 的保存。对话内工具通过 stdio 读写用户指定的本地文件，沿用 Skena 写入锁和原子替换，按 SHA-256 比较版本。画布空闲时每隔数秒检查磁盘。切换应用前请等「已保存」，VS Code 中未保存的缓冲区不会同步。
- 不同卡片或连线的修改会自动合并。同一张卡片出现两份不同改动时，角落提示「存在冲突」，保留屏幕上的草稿并暂停写入。先复制要保留的内容，再确认重新加载并补回改动。工具打开的会话在插件重启后需重新打开。上传副本无法同步到原件。
- 当前支持不超过 512 KiB 的自由画布。其他文件显示路径，音视频请在 VS Code 中查看。直接文件面板和 MCP 工具不启动 HTTP 服务。浏览器模式单独启动仅绑定 127.0.0.1 的服务。工具 open_canvas 的摘要包含待处理批注，review_canvas 会把正文交给当前 Agent。安装即允许本地 Node 进程访问当前用户可访问的文件，画布工具仅写入本地 .canvas 文件。
- 验证可运行 `npm run build`、`npm run test:canvas` 和 `node tests/desktop.mjs`。浏览器测试默认使用 Edge，可用 BROWSER_CHANNEL 切换。测试驱动实际插件包、VS Code 配套 MCP、浏览器和磁盘文件。网页父窗口、右侧文件资源 API 和 Cindy 的宿主消息由测试程序模拟，不代替目标客户端验收。
