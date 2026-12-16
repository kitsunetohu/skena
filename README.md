# Skena · 自由画布

这个 Fork 基于 [Skena 0.17.128](https://github.com/dmarienko/skena/tree/2c0e455908415ba57f8e2e8dfa210d310573cd16)，增加了适合编辑 Obsidian `.canvas` 的自由画布视图。下方英文部分保留上游研究视图的说明。商店版不包含本分支改动。

![多选卡片后的对齐菜单](docs/pics/free-alignment.png)

[查看排列菜单](docs/pics/free-arrange.png) · [早期版本的 VS Code 全窗口示例](docs/pics/free-canvas.jpeg)

## 与 ChatGPT 桌面端和 Cindy 共用本地画布

安装[桌面插件](desktop/README.md)后，建议让 Agent「用 Skena 在右侧浏览器打开这个画布」。直接点击文件有时只展示 JSON。在 ChatGPT 本地对话中点击指向本机 `.canvas` 的文件链接，支持文件处理器的版本可以在右侧用 Skena Canvas 打开。也可在 ChatGPT 或 Cindy 对话中使用 `open_canvas` 并指定本地绝对路径。各端读写同一份磁盘文件，只有已保存的修改会同步。上传副本不会关联本地原件。

右键单张卡片或分组，选择「批注」，也可以单击选中后点顶部「批注」，输入内容后按 Ctrl+Enter。原卡片通过连线指向浅黄色批注，首行是可搜索的 `## 💬 @agent [ ]`。点「标记完成」会改为绿色的 `[x]`，可以重新打开。桌面工具和 Skena 的 `canvas_list` 会列出待处理项。其他 Agent 可直接搜索 Markdown 标记并按连线追溯原卡片。批注本身不会自动唤醒 Agent。

![桌面插件编辑器在浏览器测试中的批注示例](docs/pics/desktop-canvas.png)

## VS Code 受限模式

无需打开或信任文件夹。用 VS Code 打开标准 JSON Canvas 文件即可查看、编辑、连线、打组、搜索和批注。双击改文字后按 Ctrl+Enter 提交卡片，Ctrl+S 保存文件，也支持 VS Code 的自动保存。首次安装前已打开的文本标签可关闭后重开。若已手动指定其他默认编辑器，插件尊重原关联。

受限入口只编辑当前文档。图片和笔记只显示引用路径，网页只显示地址，不加载外部资源。卡片复制粘贴仅在当前画布内有效。不会启动 AI、MCP、代码执行、索引、导出和文件监听服务。包含 Skena 研究专用节点的文件需在可信环境打开。若之后授予信任，重新加载窗口可使用完整功能。

## 打开和编辑

1. 在 VS Code 打开包含 `.obsidian` 的笔记库根目录，再从资源管理器打开 `.canvas`。如果看到 JSON，选 **Reopen Editor With… → Skena Canvas**。也可以新建空白 `.canvas` 文件。
2. 双击空白处创建文本卡片。底部工具栏可点击或拖出文本、笔记、媒体、链接和分组。双击卡片编辑，点击外部或按 Ctrl+Enter 保存，Esc 取消。双击文件卡片打开原文件。
3. 拖动卡片调整位置，选中后拖动边框调整尺寸。拖动分组会带走完全包含在其中的卡片。单击选中卡片后，拖动边缘出现的圆点创建连线。未选中时圆点隐藏，拖线靠近目标时显示对应连接点，双击线条编辑标签。选中卡片或连线后可点顶部色环批量换色。点「…」可移除所选，选中卡片时还可创建副本或缩放至选区。
4. 受信任模式下修改自动写回原文件。Ctrl+Z 撤销，Ctrl+Shift+Z 重做。外部工具改写文件后，视图刷新并重置本地撤销历史。
5. AI 输入栏默认隐藏，点击右上角对话图标切换。设置 `"skena.ai.showChat": true` 并重新打开画布，可恢复默认显示。隐藏输入栏不会关闭上游 MCP 服务。

## 自由画布操作

| 目标 | 方法 |
| --- | --- |
| 多选 | 从空白处按住左键框住卡片，Shift 点击增减，Ctrl+A 全选，Esc 先收起菜单，再按一次清空选区 |
| 打组和解组 | 框选后按 Ctrl+G，或在顶部选区栏、右键菜单中创建分组。选中组后按 Ctrl+Shift+G 解组。双击标题后 Enter 改名 |
| 复制与移动 | Alt 拖动或 Ctrl+D 创建副本，Shift 拖动锁轴，方向键微调，Shift 加方向键移动 10 个单位。复制分组时复制内部连线 |
| 剪贴板 | Ctrl+C / X / V 在当前画布复制、剪切和粘贴选区。普通文本和网址也能粘贴，跨画布的结构化粘贴暂未支持 |
| 批量布局 | 多选后点「对齐」，按图示选择对齐边或中心线。点「排列」选择横排、竖排或网格。展开下方选项可统一宽高，三项以上还可等距分布 |
| 文件与媒体 | 在受信任的本地工作区选取文件，或拖入提供 file URI 的文件。文件卡片可更换来源，分组可设置图片背景、覆盖、保持比例或重复 |
| 连线 | 连接点拖到空白处创建相连文本，拖动端点改接。选中线后可改色、编辑或清除标签、切换单向/双向/无向/反向。Alt 加方向键沿线跳转 |
| 浏览 | 空格拖动或中键平移，Ctrl 加滚轮缩放。左下角适配全图，右侧齿轮菜单可缩放至选区、恢复 100%、切换小地图、网格吸附和只读浏览。Shift+1 / Shift+2 分别适配全图和选区，若被编辑器拦截可点按钮 |
| 查找 | Ctrl+F 查找卡片文字、文件路径、链接和组名。结果高亮命中片段，按 ↑ / ↓ 循环选择，回车或点击定位。右侧齿轮菜单中的「操作帮助」可查快捷键 |

这些操作参考 [Obsidian Canvas 帮助](https://obsidian.md/help/plugins/canvas)。打组快捷键为本分支约定。分组按空间包含关系确定，部分重叠的卡片不会跟随。解组保留子卡片及其连线，直接挂在组框上的线会随组框移除。只读浏览限制当前画布的手工编辑，外部程序仍可更新文件。

研究视图保留原先右侧的文本、代码、网址、文件搜索、外部知识库搜索和 HTML 白板。左侧 S1 等是研究分区，含折叠、重命名、内核运行和管理。它们与原生画布分组用途不同。

### 复现复杂画布测试

运行 `npm run test:canvas`，再将 [四份画布及同目录附件](tests/fixtures/obsidian-canvas/README.md) 一起复制到测试工作区。分别检查嵌套分组、笔记与 SVG、96 节点和 109 条线的全图，以及批注与回复。保存后按 ID 核对坐标和连线，原件留作基准。

## 兼容范围和改动

- 自由视图支持 [JSON Canvas](https://jsoncanvas.org/spec/1.0/) 的文本、文件、链接、分组、连线标签、箭头、六色预设和十六进制颜色。浅色和暗色主题均使用点阵背景、低饱和分组和细选框。编辑器保留原坐标和扩展字段，打开时不平移节点或自动添加分区。
- 文件引用优先查找工作区内最近的 Obsidian 库根，再按画布所在目录解析。支持 Markdown 和图片预览，其他类型可双击打开。链接显示网址。Markdown 的 `subpath` 支持常见 `#标题` 和 `#^块ID` 引用，无法定位时显示全文。不执行 Obsidian 社区插件。
- 带 Skena 专用节点的文件仍使用研究视图。仅含标准节点、已有 Skena 分区且没有原生分组的文件也保留研究视图。自由视图不使用研究视图的自动排版、节点编号和 Vim 操作。
- 沿用上游版本检查、外部修改合并和原子写入。启用扩展会在工作区部署 `.vscode/skena-mcp.js` 并配置 `.mcp.json`。通过 MCP 修改时，上游服务可能补充 `nodeLabel` 和 `keepRow`。建议先在副本上验证第三方扩展字段。
- Windows x64 包含对应的 Typst 原生依赖。修复了复制绝对路径时对 Notion 引用的类型判断，并为文件锁测试增加 Windows 路径检查。

## 从源码安装（Windows x64）

在本分支根目录使用 Node.js 24 和 npm。此包沿用上游扩展 ID，建议使用独立 VS Code 配置测试，避免替换已安装版本。

```powershell
npm ci
npm run typecheck
npm run test:canvas
npm run package -- --target win32-x64 --out skena-free-win32-x64.vsix
code --install-extension .\skena-free-win32-x64.vsix --force
```

---

## 上游研究视图说明

<p align="center">
  <img src="https://raw.githubusercontent.com/dmarienko/skena/main/icons/icon.png" width="128" alt="Skena" />
</p>

# Skena — Visual Research Canvas for VS Code

> A research canvas inside VS Code that puts documents, Jupyter code and an AI agent on one board. Notes, markdown files, notebooks and knowledge-base entries sit next to code cells that run on live Jupyter kernels, with their outputs and charts placed beside them. An AI companion sees the canvas and works on it with you: it reads nodes, adds notes and runs cells — no API key needed with Claude Code. Sections, columns and connections keep it laid out; vim keys move you around it. Works over Remote SSH.

---

## Screenshots

![Research canvas with notebook outputs and interconnected nodes](https://raw.githubusercontent.com/dmarienko/skena/main/docs/pics/screen1.png)

*A full research canvas — notebook charts, correlation matrices, backtest results, and code all on one spatial board.*

![Connected research artifacts](https://raw.githubusercontent.com/dmarienko/skena/main/docs/pics/screen2.png)

*Navigate your research by relationship, not by folder. Nodes auto-update when files change on disk.*

![Text node with findings connected to strategy entries](https://raw.githubusercontent.com/dmarienko/skena/main/docs/pics/screen3.png)

*Write notes alongside the artifacts they describe. Monaco editor with full vim bindings — `i`, `o`, `yy`, `dd`, `p` all work.*

![Charts and code connected in a graph](https://raw.githubusercontent.com/dmarienko/skena/main/docs/pics/screen4.png)

*Pin notebook cell outputs as standalone nodes. Drag, zoom, connect — then save and push to git.*

---

## Why Skena

Quantitative research (or any deep technical work) spreads over notes, notebooks, code, results, references and conversations with an AI. They usually live in separate tools, and the links between them live in your head. Skena keeps them on one canvas, in the editor where the code already is:

- **Documents** — markdown notes and files, notebooks, HTML reports, images and knowledge-base entries, rendered in place and refreshed when they change.
- **Code** — code cells that run on Jupyter kernels, section by section or with their upstream cells, with outputs (tables, plotly charts, progress bars) placed next to the cell that made them.
- **AI** — a companion that receives what you are looking at, works on the canvas through skena's MCP tools, and leaves its answers as notes connected to the node you were on.
- **Structure** — sections for stages of the work, columns that keep code and outputs in order, connections that hold related nodes on one row, portals and references between canvases.

It runs wherever VS Code runs, including over Remote SSH on headless servers, and stores everything in plain `.canvas` files that diff and version well.

---

## Features

### AI companion — chat that lives on your canvas
A chat console docked at the bottom of the canvas itself, not in a side panel. It sees what you see and acts on the canvas directly.

- **Canvas-aware context** — the companion receives the focused node's content, its 1-hop connections, and your current viewport: zoom level, on-screen node labels, and the verbatim text visible in the focused node. A code cell comes as its language and source, cut at the same lengths as other nodes: 3000 characters for the focused or an attached node, 600 for a connected one.
- **Acts on the canvas** — it can add notes, read and update nodes through Skena's bundled MCP tools. New notes land next to the node you're focused on.
- **Three providers** (`skena.ai.provider`):

| Provider | What it is | API key |
|---|---|---|
| `harness` | Drives your local [Claude Code](https://claude.com/claude-code) CLI | **None** — uses your existing `/login` |
| `anthropic` | Anthropic API directly | `skena.ai.apiKey` |
| `openai-compat` | Ollama, LM Studio, Groq, OpenAI, any OpenAI-format endpoint | endpoint-dependent |

- **Harness mode** is the flagship: one persistent Claude Code process per canvas, streaming responses, full agent tool use (file reads, shell, MCP), and session **resume** when you reopen a canvas. Permission mode, allowed tools, and reachable directories are all configurable.
- **Live tool feedback** — watch Claude Code work: tool calls (edits, shell, canvas ops) stream in as cards with running→done status, thinking blocks, and a live token/cost meter. The timeline is kept with the canvas's chat history.
- **Per-canvas model and effort** — with the `harness` provider, the picker at the right of the input bar sets the AI model (and the effort level) for *this* canvas; the choice is saved in the `.canvas` file (portable), overriding the global `skena.ai.model`. The other providers use `skena.ai.model`.
- **Input bar** — always on screen, even with the conversation folded. A Monaco editor with vim bindings that grows with each line up to 8 lines. `+` attaches the nodes you picked with `Space`, a file from the workspace, or (with `harness`) an image from the clipboard; attachments show as chips at the start of the input. While the agent works, the send button becomes **Stop**.
- **Conversation** — above the input bar, up to 60% of the view's height. Each turn starts with your prompt on one line, marked ▾ when open and ▸ when folded; click it to fold or open the turn. Under each answer: **copy** it, or **add it to the canvas** as a note connected to the focused node. New text scrolls the view only when you are already at the bottom, so you can read back while an answer streams.
- **Width** — drag either side edge; 900 px by default, saved per canvas.
- **History** — markdown + math (KaTeX + Typst) in answers; history and the console's width and fold state are kept per canvas in VS Code's workspace storage (not in the `.canvas` file); **Reset** (new session) and **Compact** (summarise to shrink the context) in the header.

| Key | Action |
|---|---|
| ``Alt+` `` | Fold / open the conversation (the input bar stays) |
| `Alt+I` | Toggle focus between chat input and canvas |
| `Ctrl+Enter` | Send |
| `Shift+H/J/K/L` | Scroll the conversation from vim normal mode in the input |

### Paste and drop anything
`Ctrl+V` on the canvas turns the clipboard into the right node: screenshots and notebook chart/table outputs become cell nodes, copied files become file nodes (a copied `.canvas` file becomes a portal; a pasted path *string* stays a file node), URLs become link nodes, a `path/to/x.canvas#N3` reference becomes a diamond that opens that canvas on node `N3` (`#S3` names section S3: the canvas opens with that section unfolded and its first node focused), text becomes a text node — all connected to the focused node with an edge. `yy` then `Ctrl+V` still duplicates canvas nodes.

Drag files from the VS Code Explorer onto the canvas; a `.canvas` file becomes a portal. Dropped files are placed as a paste is: with a node focused, in the column slot right of it (outside a section, the first free place right of it), one gap apart, each connected to the focused node; with nothing focused, at the drop point. Several files are added one at a time, as several pasted URLs are, so they stay together and the nodes already in that column move down under them. Each file is one undo step. A file node refreshes when its file changes on disk.

### Interactive plotly charts
Plotly figures render live in cell nodes — from notebook outputs (`go.Figure`), via the `Alt+P` pin, or by pasting `fig.to_json()` output onto the canvas. Pan, zoom, and hover work inside the node. (Jupyter `FigureWidget` outputs carry no offline figure data, so use `go.Figure` or paste the figure JSON.)

### Rich inline previews
- **Markdown** (`.md`) — rendered with frontmatter header bar, status badges, scrollable content.
  - **Math** — KaTeX (`$…$`, `$$…$$`) and **[Typst](https://typst.app)** (`%…%` inline, `%%…%%` block) compiled to SVG. `50%` and prose stay literal.
  - **Links** — clickable; file links open in VS Code, with line anchors: `[go](./m0.py#L42)` opens at line 42.
- **Jupyter Notebooks** (`.ipynb`) — code cells, markdown cells, chart outputs, base64 images
- **Python / YAML** — syntax-highlighted code preview via [Shiki](https://shiki.style/)
- **HTML** (`.html`) — rendered inside an isolated shadow root (its styles can't leak into the canvas)
- **Images** — scaled to fit the node

### Run code on a Jupyter kernel
Turn code nodes into a live notebook. Run **Skena: Add Kernel** to drop a kernel node (configure servers in `skena.jupyter.kernels` as `{name, hubUrl, token}`), connect a code node to it with an edge, and execute.

- **Where the servers come from** — the first non-empty list wins: `skena.jupyter.kernels` in `.vscode/settings.local.json` (the one nearest above the canvas, then the workspace folder's; VS Code does not read this file, so a token can stay out of `settings.json`), then `skena.jupyter.kernels` in VS Code's settings, then `JUPYTER_SERVER_URL` + `JUPYTER_API_TOKEN` from the environment as a server named `default`. With none found, the warning lists the places looked in.

- **Run** — `Shift+Enter`, `Ctrl+Enter`, `Alt+R`, or `Alt+J` inside the editor, or the ▶ button in the node header (disabled until the cell is connected to a kernel node or its section has a kernel bound). Running a cell first runs any unrun upstream cells it's wired to, in dependency order.
- **Live output** — stdout, `tqdm` progress bars, and a subset of `ipywidgets` stream into a connected output node as the cell runs.
- **Interrupt** — `Ctrl`/`Cmd+C` (with confirm), the ■ stop button, or right-click while a cell is running.
- **Restart / shutdown** from the kernel node — cell run-flags reset so they re-run cleanly against the fresh namespace.
- **Agent runs too** — an agent runs cells over MCP and you see the same live output. The AI companion (`harness`) hands its server list to the MCP server; any other agent that starts the server from the workspace `.mcp.json` finds the servers in the workspace settings or the environment (see **MCP server** below).
- **New code cell** — pick **Code node** in the `Ctrl+N` or `Alt+X` menu, or press `o` on a code cell for a new one under it in the same column.
- **Height follows the code** — a cell is 100 px tall for up to three lines and grows in 50 px steps as you type, up to 900 px; fewer lines shrink it again.
- **Preview looks like the editor** — out of edit mode the cell is drawn with the editor's own highlighter and colours, bracket pairs in matching colours, relative line numbers and indent guides, so entering and leaving edit mode does not move or recolour the text.

### Markdown theme
`skena.markdownTheme` themes rendered markdown in nodes **and** chat:
- `vscode` (default) — adapts to your active VS Code color theme.
- `factors` — a dark research-terminal theme: teal headings, grid-lined tables, bundled **IBM Plex** fonts, and syntax-colored code blocks. `skena.markdownMaxWidth` caps line length for a readable column.

### Vim spatial navigation
Navigate the canvas without touching the mouse:

| Key | Action |
|---|---|
| `h` / `j` / `k` / `l` | Move focus to the nearest node in that direction within the focused node's row (`h`/`l`) or column (`j`/`k`); when that row or column is empty, the next one over, if it lies within one grid step. `h`/`l` stay in the section |
| `g` | Label every connection of the focused node — in and out, all four borders — with preview cards; the labels stay until the next key or click |
| `g` then a label key | Focus and reveal the node at the other end of that connection. The first connection of a border is its own vim key (left `h`, top `k`, right `l`, bottom `j`); the rest take `1`–`9` then `a`–`z` minus `g h j k l`, walked left, top, right, bottom |
| `gg` / `G` | Focus the first / last node of the focused node's section (by y, then x) |
| `Shift+(` / `Shift+)` | Fold / unfold the current section (same action as the rail chevron). Folding the focused node's section moves the focus to the first node of the nearest open section below (else above; with none open, to the folded section's band); `` ` `` `` ` `` unfolds it again and goes back |
| `Ctrl+D` / `Ctrl+U` | Next section down / up, from the focused node's section (with nothing focused, the one at the view centre); no wrap. An open section focuses its first node (by y, then x), a folded one selects its band |
| On a selected band | `Ctrl+D` / `Ctrl+U` go on to the next section, `Enter` unfolds it and focuses its first node, `h` / `j` / `k` / `l` go to the nearest visible node that way, `Esc` drops it |
| `Enter` / `Ctrl+Enter` | Open focused file in editor (beside the canvas / in the canvas's own editor group); on a knowledge node, open its source in the server's web reader, as `↗` does |
| `Alt+X` then `h/j/k/l` | Add a node connected in that direction, picked from a menu: new text note, **code node**, URL, or a vault / workspace file. In a section the new node takes the column slot beside, below or above the anchor and that column packs. On a code cell `h` / `l` branch left / right: `l` goes into the nearest column to the right that already holds a code cell, on the cell's row (under the cell's own output when that column is the one its output sits in) |
| `Ctrl+Shift+H/J/K/L` or arrows | Add connected empty text node in direction and start editing it |
| `Space` | Pin node for group movement or edge connection |
| `Shift+H/J/K/L` | Move pinned nodes one grid step, and the view follows them — or scroll focused node's content if nothing is pinned |
| `c` | With exactly one pinned node: toggle an edge between it and the focused node (connect / disconnect) |
| `c c` | Copy a reference to the focused node (`path/to/x.canvas#E3`) — paste it on any canvas for a diamond that jumps there |
| `i` | Edit a text or code node; open a file, portal, link or reference node beside the canvas |
| `xx` | Delete the focused code cell's output |
| `Delete` | Delete the selected nodes and edges |
| Double-click an edge | Edit its label (an empty label removes it) |
| `Ctrl`/`Cmd`+click a file node | Open the file |
| `o` | New node below the focused one — on a code cell a new code cell in the same column, with the cells under it pushed down |
| `yy` / `dd` / `p` | Copy / delete / paste nodes (canvas clipboard) |
| `u` / `r` | Undo / redo (50-entry canvas history) |
| `Ctrl+E` / `Ctrl+Y` | Scroll focused node's content down / up by a quarter of its visible height; with nothing to scroll the key goes to VS Code |
| `w` / `W` | Widen / narrow focused node |
| `e` / `E` | Expand / shrink focused node height |
| `z` / `Z` | Zoom in / out |
| `Shift+Alt+H/J/K/L` | Pan the viewport (vim scroll semantics) |
| `Home` | Pan to the top-left of the canvas content (zoom unchanged) |
| `Shift+C` | Center viewport on focused node (zoom unchanged) |
| `Alt+Shift+C` | Center on focused node and zoom to readable scale |
| `m` `<key>` / `` ` `` `<key>` | Set / jump to mark (`Ctrl+M` opens the marks panel) |
| `` ` `` `` ` `` | Back to the previous node (press again to return) |
| `Ctrl+N` | Add a node from the menu: new text note, code node, URL, or fuzzy vault / workspace search |
| `/` | Search within canvas (labels, text, paths, URLs, tags — not code-cell source); `vault:<name>` limits it to that vault's files |
| `Ctrl+F` | Knowledge search (see below) |
| `Alt+P` | Pin hovered notebook cell output as a standalone node |
| `Ctrl+Shift+V` | Paste clipboard as a cell node |
| `Ctrl+V` | Paste clipboard as node — image/table → cell node, file → file node, URL → link node, text → text node; after `yy` pastes the copied nodes |
| ``Alt+` `` / `Alt+I` | AI chat: fold / open the conversation · focus toggle |

### Sections
Sections are horizontal lanes running down the canvas — a node belongs to the lane whose range holds its top edge. The **rail** is the vertical strip on the left: one segment per section, in that section's colour, carrying its label and title.

- **Segment controls** — the chevron folds / unfolds the section (folded members are hidden, not moved), ▶ runs its code cells in order, the dot binds a Jupyter kernel (hollow ring = none bound), ✕ deletes the section and its nodes after a confirm. Double-click the title to rename it.
- **Right-click a segment** for the full menu: **Fold** / **Unfold**, **Run section**, **Reflow section**, **Kernel…**, **Rename…**, **Copy reference**, **Delete section** — plus **Start / Interrupt / Restart / Shutdown kernel** when a kernel is bound.
- **Copy reference** copies `path/to/x.canvas#S3`. Pasted on a canvas it makes a diamond that opens that canvas with the section unfolded and its first node focused (an empty section: the view moves to its top). Pasted into the same canvas, the diamond shows the section's title.
- **Reflow section** puts every node into a column: code cells first, then the rest, each joining the nearest column that reaches it or starting its own; then it closes the holes in each column, sits the column pairs one gap apart left to right, and moves the notes a cell covers down out of the way. It is the only whole-section move — every other edit touches one column.
- **`+`** at the bottom of the rail adds a new section under the last one.
- Sections fit their content: a node placed past a section's bottom edge grows that section, slack shrinks it (never below the minimum), and the sections and nodes below move by the same amount.
- **Connections hold rows** — a connection drawn from the side of one node to the side of another holds the target on the source's row: when the source moves, the target follows, and dragging the target far away keeps the connection. The hold is stored on the connection.
- **Nothing moves up past a held node** — a cell added under a node held on a row stays under it. A node you drop above a held node keeps its place and the held node moves under it. A new or resized output never pushes the cell above it down: when it would cover a held cell's output, only that output moves under it, and the held cell keeps its row.
- A **folded** section draws its title and its node count (plus the kernel name when one is bound) in the band it collapses to, and **`Ctrl+M`** lists every section above the bookmarks — choosing one unfolds it and focuses its first node. A fold that leaves nothing in view pans until the folded band is in view (the zoom is kept).

**From MCP** — `canvas_add_node` takes `after` (any node; the new node goes under it in the same column) and `forkOf` with `side` (`right` by default: on that cell's row in the nearest column past its output column that holds a code cell, or under the cell's own output when that column is where the output sits; else a new column pair right of the cell's pair; or `left`: a new column pair left of the cell's column); both place the node themselves and ignore `x`/`y`. `canvas_reflow_section` runs the same reflow as the rail menu. Every MCP write that adds, moves or resizes nodes follows the same engine rules as the UI — the touched column is packed, the column pairs to its right are pushed clear, covered notes move down, no node crosses a section boundary, and the sections re-fit afterwards.

### Knowledge search
Search a knowledge server from the canvas and put a result on it as a node. The node keeps its own copy of the matched section, so it still reads with the server unreachable. First server: crtx (the `kb` MCP).

Configure at least one server in `settings.json` (shared) or `.vscode/settings.local.json` (personal — put the token there):

```jsonc
{
  "skena.knowledge.servers": [
    { "name": "crtx", "kind": "crtx", "url": "http://localhost:8788/mcp", "token": "…" }
  ],
  "skena.knowledge.refreshAfterHours": 24   // - default; how old a cached copy gets before it's refreshed on open
}
```

`Ctrl+F` opens the dialog (`/` still opens find-in-canvas):

| Key | Action |
|---|---|
| type | search the server as you type |
| `#tag` | filter by tag, when the server supports tags |
| `Tab` | cycle the vault, when the server has more than one |
| `↑` / `↓` | move the highlight |
| `Ctrl+J` / `Ctrl+K` | same as `↓` / `↑` |
| `Enter` | add the highlighted result — right of the focused node, or centred if nothing is focused — and close |
| `Shift+Enter` | the same, with the whole document the highlighted result belongs to |
| `Esc` | close |
| `Ctrl+F` | back to the input, from anywhere in the dialog |

Each result row shows the heading it matched (the file's name when there is no heading), then the vault, the file path and the tags on the line below.
When several results come from one file, they are listed together where the best-ranked one was: a line with the file's name and `N sections`, which the highlight skips, then one indented row per section, `› <heading>` (`› whole file` for a result with no heading).

A picked result becomes a `knowledge` node:
- header: `<server> › <title> · <age>`, where `<title>` is the heading the server matched, then its file in brackets, e.g. `2026-09-19 — state (projects/skena.md)`; a result with no heading shows the file alone.
- `●` before the title while the cached text has changed since you last looked at the node; it clears when you focus the node.
- `!` after the age when the last refresh failed — hover the header for the reason.
- `↻` refreshes the node now. `↗`, or `Enter` on the focused node, opens the source in the server's web reader.
- the body is the cached text, rendered as markdown, read-only.

On canvas open, every knowledge node older than `refreshAfterHours` is refreshed in the background, three at a time per server, without blocking the canvas. A server that does not answer is skipped for the rest of that run.

**From MCP** — `canvas_add_knowledge {canvasPath, server, uri, title, text, after?, x?, y?}` puts a result you already read on the canvas as a knowledge node (the MCP process holds no server token, so an agent searches the server itself and passes back the text); `canvas_refresh_knowledge {canvasPath, ref}` marks a node stale so the canvas refreshes it the next time it's open.

To add another server kind, write one adapter file under `src/extension/knowledge/adapters/` implementing `KnowledgeProvider` (`src/shared/knowledge/types.ts`), and register it in `registry.ts`.

### Monaco text editor inside nodes
Double-click any text node to edit it inline — full Monaco editor with vim keybindings, markdown syntax highlighting, and VS Code theme integration.

### Vault integration
Point Skena at a folder of `.md` files (a vault). Use `Ctrl+N` to fuzzy-search and add any entry as a node. The vault is watched for changes — nodes update automatically.

### Canvas portals
Select two or more nodes → right-click → **Move to sub-canvas…** — the selected nodes and the edges among them move to a new `.canvas` file and a portal node replaces them; edges to nodes left behind are deleted. Click the portal to open the linked canvas beside this one.

### Zoom
Zoom runs from 0.05 to 1 (`z` / `Z`, the wheel, `Alt+Shift+C` for 1). Below zoom 0.3 a file node hides its body and shows its title only, which keeps large canvases fast to pan.

### MCP server
On activation, Skena auto-deploys a local MCP server to `.vscode/skena-mcp.js` and adds a `skena` entry to the workspace's `.mcp.json`, so Claude Code and other AI tools can read and write canvas nodes programmatically.

- `canvas_add_node` makes text, code, cell, file, link, portal and noderef nodes; any other type is refused with an error that lists these. A new node gets the size the canvas UI gives that type; a code cell with content is as tall as its lines need.
- A `noderef` points at a node (`N3`) or a section (`S3`) in another canvas: `canvas` plus `label`, or `canvas` as `path.canvas#N3`.
- Jupyter servers for `canvas_run_cell` and the kernel tools are looked up on every call, and the first non-empty list wins: `SKENA_JUPYTER_KERNELS` (set when the AI companion starts the server); then `skena.jupyter.kernels` in `.vscode/settings.local.json`, then in `.vscode/settings.json`, of the nearest folder above the canvas that has a `.vscode` directory, then of the one above the server's working directory; then `JUPYTER_SERVER_URL` + `JUPYTER_API_TOKEN`. An unknown server name is answered with the names found, or with every place looked in.

### VS Code Remote SSH compatible
All processing runs in the extension host on the remote machine. No local toolchain needed.

---

## Getting Started

1. **Install** the extension from the marketplace
2. Create or open any `.canvas` file — Skena opens it automatically as a visual canvas
3. *(Optional)* Configure your vault in `.vscode/settings.json`:

```jsonc
{
  "skena.vaults": [
    { "name": "v1", "path": "~/vault" }
  ],
  "skena.vaultDirectories": ["notes", "knowledge", "logs"]
}
```

4. Press `Ctrl+N` on the canvas to fuzzy-search your vault and add nodes
5. *(Optional)* Enable the AI companion — if you have [Claude Code](https://claude.com/claude-code) installed and logged in, this is all it takes (no API key):

```jsonc
{
  "skena.ai.provider": "harness"
}
```

Then press ``Alt+` `` on any canvas to open the chat.

---

## Configuration

```jsonc
{
  // Named vaults — supports multiple. URI: vault://<name>/path/to/file.md
  "skena.vaults": [
    { "name": "v1", "path": "~/vault" }
  ],

  // Directories to scan in each vault
  "skena.vaultDirectories": ["alpha", "knowledge", "logs", "inbox"],

  // Rendered-markdown theme (nodes + chat)
  "skena.markdownTheme": "vscode",         // vscode | factors
  "skena.markdownMaxWidth": 0,             // max chars per line in md nodes (0 = unlimited; try ~88)

  // Jupyter servers for kernel nodes (the same key in .vscode/settings.local.json comes first)
  "skena.jupyter.kernels": [
    { "name": "local", "hubUrl": "http://localhost:8888", "token": "…" }
  ],

  // Knowledge servers for Ctrl+F — see "Knowledge search" above
  "skena.knowledge.servers": [],

  // Show source cells alongside notebook outputs
  "skena.notebook": {
    "showSourceCells": false
  },

  // AI companion — pick a provider
  "skena.ai.provider": "harness",          // harness | anthropic | openai-compat
  "skena.ai.model": "sonnet",              // model id or CLI alias

  // harness provider (Claude Code CLI — no API key)
  "skena.ai.harnessPermissionMode": "acceptEdits",
  "skena.ai.harnessAllowedTools": ["Bash"],
  "skena.ai.harnessAddDirs": ["~/projects"],
  "skena.ai.harnessPath": "claude",        // claude CLI on PATH by default
  "skena.ai.harnessMaxTurns": 40,          // agent turns per message before it auto-continues
  "skena.ai.session.restore": true,        // resume the canvas conversation on reopen

  // anthropic / openai-compat providers
  "skena.ai.apiKey": "",                   // anthropic / openai-compat API key
  "skena.ai.baseURL": "http://localhost:11434/v1"  // e.g. Ollama
}
```

> **Multi-root workspaces**: `skena.*` settings are window-scoped — VS Code ignores them in folder-level `.vscode/settings.json` inside a multi-root workspace. Put them in the `settings` block of your `.code-workspace` file instead.

---

## Canvas Format

Skena reads and writes [JSON Canvas 1.0](https://jsoncanvas.org/spec/1.0/) with its own node types added. Files are plain JSON, version-control friendly, and diffable.

**Supported node types**: `file`, `text`, `link`, `code` (code cell), `cell` (output or standalone cell), `kernel` (Jupyter kernel), `knowledge` (knowledge-search result with its cached text), `noderef` (reference to a node or a section in another canvas), `portal` (link to another canvas), `chat` (AI terminal, UI only)

The node types past `link` are skena's own additions to the format. A `group` node, written by another JSON Canvas editor, is kept in the file as it is but not shown, laid out or counted in a section; sections do that job here.

---

## License

MIT — [github.com/dmarienko/skena](https://github.com/dmarienko/skena)
