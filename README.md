# dsh-bili-live

一个 **DeepSeek Harness（DSH）插件**：让 DSH 在宿主机上观看 B 站直播间，读取弹幕、用本地 faster-whisper 转写语音、用 ffmpeg 截图，并把这些内容通过工具交给 DSH 里的 Agent。

> 这是从 QQ Agent 的 `bili-live` 插件移植、整理出的 DSH bundle，不是 B 站官方项目。它只使用 DSH 的 Host 插件与工具机制；不修改 DSH 本体。

![B站直播可视化设置页](docs/preview.png)

## 功能

- **内置可视化设置页**：安装后在 DSH 侧边栏出现「B站直播」，也可从 **Settings → B站直播** 或插件详情页的配置入口打开。页面实时展示直播状态，按分组调整全部直播设置，并支持开始/停止观看、切换直播间、重置声纹和整理记忆。
- 指定 B 站直播间号，或按关键词从直播推荐里自动选房间。
- 实时读取弹幕，支持按用户/关键词屏蔽。
- 持续读取直播音频，交给本机 faster-whisper 做准实时转写（可选 CUDA、中文/日语/英语等语种、按句切分、VAD）。
- 用 ffmpeg 定时抓取当前画面，供 `bili_live_context` 返回截图路径。
- 记录进过的直播间、主播与常客记忆，按房间保存独立配置。
- 可选发送 B 站弹幕/原生表情；需要 B 站登录 Cookie。
- 可选 OpenAI 兼容模型自动判断是否回复，发送到 B 站弹幕。
- 提供 `bili_live_*` 工具：开始/停止观看、状态、上下文、历史房间、切换房间、可用表情、重置声纹、整理记忆。

### 没有移植的功能

QQ Agent 的以下专属能力在 DSH 版中不可用，相关代码路径保留了明确报错或直接跳过：

- QQ / OneBot 发送与 QQ 会话存档（回复目标请使用「B站弹幕」）。
- 明日方舟 / MAA 接入（`gameIntegration` 无效）。
- `persona-grow` 人设生长插件联动。
- 跨 QQ 会话身份卡片、QQ 表情库、QQ 端 `persona-grow`。
- 自动回复**不会**写入当前 DSH 会话，也不会显示在 DSH 对话记录里；它由插件独立调用模型接口。
- 设置页只显示 DSH 支持的项目；QQ 回复目标、QQ 表情、MAA 接入和 QQ 存档等专属开关不显示。仍可通过 `cordis.patch.yml` 和环境变量做底层配置。

## 兼容性

- 已在 **DeepSeek Harness 0.3.0-rc.5 / Windows** 的 `desktop` profile 本地安装并实测直播观看；可视化设置页在同一个 DSH 版本的隔离 Web profile 中用真实浏览器验证。
- Host 端使用 DSH 的 `ctx.tools` 与 `ctx.effect`；设置页在可选 `ctx.webServer` 上注册同源 JSON 路由。浏览器端只通过 `dsh.client` / `__ModuleLoader__` 加载，不直接 import `@deepseek-ai/*` 客户端包。
- 运行时依赖只有 npm 包 `ws`。
- 需要 Node.js ≥ 20（DSH Desktop 自带的 Electron 运行时满足）。
- 其他平台未实测；代码使用跨平台 Node API，但 Python/ffmpeg 路径需要按平台调整。

### 实测记录

- 在本机通过 DSH 自带的 CLI 以本地链接安装到 `desktop` profile，bundle 与插件行均能加载；9 个 `bili_live_*` 工具在运行中的会话里可用，停止插件后定时器、WebSocket 和 Python worker 都会退出。
- 2026-12-27 实际观看公开直播间 `2639576`：ffmpeg 定时截图成功（960×540 JPEG）、音频持续接收、faster-whisper worker 就绪并产生 19 条带说话人标注的转写；`bili_live_context` 返回了弹幕、转写、截图路径和主播记忆。
- 房间切换时曾发现旧房间转写污染新房间上下文的移植期缺陷，已修复并实测切换后上下文从空开始。
- 当前上游实现只在 `SESSDATA` 非空时连接弹幕 WebSocket。测试时用已过期的 B 站 Cookie 虽能连上并收到 1 条弹幕，但账号状态为未登录，原生表情/发弹幕返回 `-101 账号未登录`，因此发送能力未验证。清理测试配置后不保留任何 Cookie；要稳定读弹幕或发弹幕，请配置有效登录态。
- 未验证：QQ/OneBot、MAA、`persona-grow`、BGE 语义向量、自动回复发送（默认关闭）。本次直播实测使用了本机已有的 Python 3.13/faster-whisper/模型、ffmpeg 和已下载的 YAMNet/CAM++ 资产。
- 可视化设置页实测（2026-12-27，DSH 0.3.0-rc.5 隔离 Web profile，无头 Edge）：侧边栏入口与 Settings → B站直播均可打开；12 个分组和 117 个可编辑字段渲染正常；开关修改会显示未保存数量并可撤销；保存后 Host 重启运行时并持久化；通过页面修改 `watchEnabled` 可实际开始/停止观看；房间输入可切换到真实直播并轮询看到房间、截图时间、ASR worker 等状态。见本仓库 `docs/preview.png`。
- 上述 UI 截图来自隔离 Web profile；正在使用的 DSH Desktop 窗口未截图验证（同一 bundle 已在 Desktop 进程经 HMR 加载，Host API 路由存在且要求认证）。

## 环境要求

可选功能按需安装：

| 功能 | 要求 |
|---|---|
| 看弹幕 | 需要 B 站登录态；当前版本在 `SESSDATA` 为空时不会连接弹幕 WebSocket |
| 语音转写 | Python 3.10+、`faster-whisper`、`numpy`、`soundfile`，以及一个 faster-whisper 模型 |
| 截图 | `ffmpeg`（在 `PATH` 中，或配置 `ffmpegPath` / `BILI_LIVE_FFMPEG`） |
| 唱歌/音乐分类 | 可选 `ai-edge-litert` + `yamnet.tflite`、`yamnet_labels.csv` |
| 声纹区分主播/连麦 | 可选 `funasr` + `campplus` 模型目录 |
| 语义去重/BGE 向量 | 可选 `torch`、`transformers` + 本地 `bge-*` 模型 |
| 自动回复 | 可选 OpenAI 兼容接口；默认无需配置，关闭 `replyEnabled` 时不会发起模型请求 |

## 安装

### 方式 A：从 GitHub 安装（推荐）

1. 把本仓库上传到 GitHub（完整步骤见根目录 [`GITHUB_UPLOAD.md`](./GITHUB_UPLOAD.md)）。
2. 打开 DSH 的 **Plugins** 页面。
3. 在插件安装入口选择 Add plugin，输入以下任一形式：
   - `github:<你的用户名>/dsh-bili-live`
   - 或完整的 Git 地址，例如 `https://github.com/<你的用户名>/dsh-bili-live.git`
4. DSH 会把它加入当前 profile 的 bundle 列表，并通过包管理器安装 `ws`。
5. 安装后确认 `bili-live` 这一行处于启用状态。新建一个会话，询问「你现在有哪些关于直播的工具」，应能看到下文列出的 `bili_live_*` 工具。

> 生产使用建议固定到提交，例如 `github:<user>/dsh-bili-live#<40位commit>`，避免上游更新后行为变化。
>
> Desktop profile 由 Electron 管理，网页 Plugins 页面是 Desktop 的推荐安装入口；不要手动改 profile 的 `package.json` 或 `cordis.patch.yml` 来模拟安装。

### 方式 B：本地目录安装

```powershell
git clone https://github.com/<你的用户名>/dsh-bili-live.git
cd dsh-bili-live
npm install --omit=dev
```

然后在 DSH 的 **Plugins** 页面选择 Add plugin，选中这个本地目录。本地链接安装不会按 `files` 字段裁剪文件，修改代码后通常需要重启或重新加载插件。

### 用 DSH CLI 管理非 Desktop profile

如果你使用的是普通 `dsh web` / CLI profile，而不是 Desktop：

```powershell
dsh plugin --profile <profile> add "github:<你的用户名>/dsh-bili-live"
```

`dsh plugin --profile <profile> ...` 会把参数转发给 pnpm。Desktop 的 `desktop` profile 不能用这条命令管理，请用 Plugins 页面。

## 准备 Python / 语音模型

以下命令以 Windows PowerShell 为例。先设置 DSH 数据根目录（如果环境里没有 `DSH_HOME`，默认是 `~\.dsh`）：

```powershell
$dsh = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $HOME ".dsh" }
$venv = Join-Path $dsh "bili-live-data\venv"

py -3 -m venv $venv
$python = Join-Path $venv "Scripts\python.exe"
& $python -m pip install --upgrade pip
& $python -m pip install -r .\requirements.txt
& $python .\scripts\download_models.py small
```

也可以直接运行封装脚本：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-env.ps1
```

安装后先用同一个 Python 检查环境：

```powershell
& $python .\scripts\check_env.py
```

模型会被下载到：

```text
<DSH_HOME>\bili-live-data\bili-live\faster-whisper-small\
```

可选依赖：

```powershell
& $python -m pip install -r .\requirements-optional.txt
```

- **唱歌/音乐分类**：把 `yamnet.tflite` 和 `yamnet_labels.csv` 放到 `<DSH_HOME>\bili-live-data\bili-live\`。
- **CAM++ 声纹**：把 `campplus_cn_common.bin` 放到 `<DSH_HOME>\bili-live-data\bili-live\campplus\`。

这些二进制资产没有随仓库分发；缺失时插件会跳过对应功能，不影响弹幕和基本转写。

## 配置

首次安装后，bundle 的默认配置在仓库的 [`cordis.patch.yml`](./cordis.patch.yml) 里。**最省事的启动方式是不改任何配置**：

1. 直接对 DSH Agent 说「开始看 B 站直播 5440」。
2. Agent 调用 `bili_live_start`，插件会设置 `watchEnabled=true`、切到该房间并开始连接。
3. 说「停止看直播」即可调用 `bili_live_stop`。

也可以手写 profile 覆盖。注意：DSH 的**同 id 覆盖会替换整个 `config`，不是逐字段合并**。下面的示例是完整配置，覆盖时请整块复制后再改，或只保留 bundle 配置并把 `watchEnabled` 改为 `true`：

```yaml
- id: bili-live
  name: dsh-bili-live
  config:
    enabled: true
    watchEnabled: true
    roomId: "5440"
    autoPick: true
    searchTerms: "虚拟主播,游戏"
    botName: "直播助手"
    livePersona: ""
    personaRoleText: ""
    frameMode: "定时截图"
    frameIntervalSec: 120
    maxFrameWidth: 960
    sttEnabled: true
    streamingStt: true
    sttEngine: "自动"
    sttModel: "small"
    sttPython: "python"
    ffmpegPath: "ffmpeg"
    replyEnabled: false
    replyTarget: "B站弹幕"
    replyIntervalSec: 60
    maxRepliesPerHour: 10
    triggerReplyEnabled: true
    triggerWords: ""
    replyQuietHours: "1-7"
    memoryEnabled: true
    archiveLiveMessages: false
    autoLikeEnabled: true
    autoLikeCount: 10
    scheduleEnabled: false
    scheduleTimes: ""
    gameIntegration: false
    llmBaseUrl: ""
    llmModel: ""
    llmVision: false
```

常用字段：

| 字段 | 说明 |
|---|---|
| `enabled` | 总开关；`false` 时不会连接直播 |
| `watchEnabled` | 是否开始观看；也可用 `bili_live_start` / `bili_live_stop` 修改 |
| `roomId` | 房间号；留空且 `autoPick=true` 时按 `searchTerms` 找直播 |
| `searchTerms` | 自动找房间的关键词，逗号分隔 |
| `frameMode` | `智能判断`（给自动回复视觉模型按需截图）、`定时截图`、`关闭` |
| `sttEnabled` / `sttModel` | 是否转写、使用哪个模型 |
| `sttPython` | Python 命令；推荐填 venv 里的完整路径，或用环境变量 `BILI_LIVE_PYTHON`。若值为 `python`/`python3` 且 `<数据根目录>\venv` 存在，插件会自动使用该 venv |
| `ffmpegPath` | ffmpeg 命令；或使用 `BILI_LIVE_FFMPEG` |
| `replyEnabled` | 是否让插件自动发弹幕；默认关闭 |
| `replyTarget` | 仅支持 `B站弹幕`（DSH 版无 QQ 通道） |
| `triggerReplyEnabled` / `triggerWords` | 关键词触发回复 |
| `memoryEnabled` | 跨场次保存主播/常客记忆 |
| `scheduleEnabled` / `scheduleTimes` | 每天北京时间定时进入，例如 `09:30,20:00` |
| `llmBaseUrl` / `llmModel` / `llmVision` | 仅在启用自动回复时使用 |
| `gameIntegration` | 必须保持 `false`；DSH 版未移植 MAA |

修改 profile 的 `cordis.patch.yml` 后，启用 HMR 的环境会重载插件，未启用 HMR 则需要重启；插件会把新配置当作新的初始配置，覆盖私有设置文件里的对应值。日常切房、重置声纹等一次性开关仍会保存在私有设置文件里。

### 环境变量（推荐存放敏感信息）

| 变量 | 用途 |
|---|---|
| `BILI_SESSDATA` | B 站 SESSDATA Cookie；弹幕 WebSocket、发弹幕/点赞/原生表情需要 |
| `BILI_JCT` | B 站 `bili_jct`；发弹幕需要 |
| `BILI_LIVE_DATA_DIR` | 覆盖插件私有数据根目录 |
| `BILI_LIVE_PYTHON` | 覆盖 Python 解释器路径 |
| `BILI_LIVE_FFMPEG` | 覆盖 ffmpeg 路径 |
| `BILI_LIVE_LLM_API_KEY` | 自动回复模型的 API Key |
| `DEEPSEEK_API_KEY` | 未设置 `BILI_LIVE_LLM_API_KEY` 时的回退 |
| `BILI_LIVE_LLM_BASE_URL` | OpenAI 兼容接口根地址；设置 Key 后默认 `https://api.deepseek.com` |
| `BILI_LIVE_LLM_MODEL` | 模型名；有 Key 时默认 `deepseek-chat` |
| `BILI_LIVE_LLM_VISION` | `1`/`true` 表示模型支持图片输入 |

使用环境变量后重启 DSH 才会被宿主进程读取。不要把 Cookie、API Key 写进 Git 仓库。

## 可视化设置页

安装并启用 bundle 后，可以用三种方式打开同一张设置页：

- 左侧导航栏的 **B站直播**（与 QQ Agent 的直播页类似，是独立工作面板）
- **Settings → B站直播**
- **Plugins → dsh-bili-live → 配置入口**（`settings.section` 同时注册在当前 bundle 的配置入口）

页面内容：

- **实时状态卡**：观看状态、直播间/主播、开播状态、B 站登录状态、弹幕缓冲、语音转写条数、ASR worker、音频字节、最近截图、唱歌判定、已回复次数和直播间记忆。
- **唱歌判定监控**：实时显示 speech / singing / music 三个 YAMNet 分数条。
- **直播间切换**：输入房间号或选择进过的直播间，直接切换并开始观看。
- **12 个设置分组**：直播间与连接、语音转文字、唱歌判定、打 call、直播间表情库、表情语义解释、弹幕回复与触发、画面与截图、记忆与身份、直播人格、凭证与运行环境、自动回复模型。
- **快捷动作**：重置当前主播声纹、立即整理直播记忆、重载运行。
- **保存与撤销**：每个修改会标记「已修改」并显示未保存数量；「保存并应用」通过 Host 保存设置并重启直播运行时（观看会短暂重连）；「撤销修改」恢复上次保存值。
- **敏感字段**：SESSDATA / bili_jct / 模型 API Key 不回显；留空表示不修改，已保存的字段可以点「清除」。环境变量提供的凭证会明确标记且不会被 UI 覆盖。

页面只列出 DSH 版实际使用的设置，不显示 QQ 回复目标、QQ 表情库、MAA 接入和 QQ 会话存档。Host API 与 DSH Web 服务器同源并沿用其认证策略，修改请求还需要 JSON 请求体和 `X-Bili-Live-Request` 标记。

> 设置页保存的是插件的私有 `settings.json`（`$DSH_HOME/bili-live-data/bili-live/settings.json`），不会改写你的 profile `cordis.patch.yml`；用 `cordis.patch.yml` 覆盖 bundle config 时仍是整块 config 替换规则。

## 工具

| 工具 | 作用 |
|---|---|
| `bili_live_start` | 开始观看；可传 `roomId` 指定数字房间号 |
| `bili_live_stop` | 停止观看，保留配置和记忆 |
| `bili_live_status` | 当前房间、连接、转写缓冲、截图时间、回复次数和最近错误 |
| `bili_live_context` | 读取最近弹幕、语音转写和当前画面截图路径 |
| `bili_live_rooms` | 列出进过的直播间 |
| `bili_live_switch_room` | 切换直播间（按房间号或历史标题）；不会自动开启未运行的观看，需要再调用 `bili_live_start` |
| `bili_live_emoticons` | 列出当前直播间可用原生表情 |
| `bili_live_reset_voiceprint` | 清空当前直播间的主播声纹 |
| `bili_live_consolidate_memory` | 手动把积累的主播/常客记忆整理成印象 |

使用示例：

```text
开始看 B 站直播 5440
直播里现在在聊什么？刚才那条弹幕是谁说的？
切到我上次看的那个直播间
这个直播间有哪些原生表情可以用？
整理一下直播记忆
先别看了，停一下
```

## 自动回复到 B 站弹幕

1. 设置 `BILI_SESSDATA`、`BILI_JCT` 环境变量（或写入插件配置的 `bilibiliSessdata` / `bilibiliJct`）。
2. 设置自动回复模型，例如：

```powershell
$env:BILI_LIVE_LLM_API_KEY = "sk-..."
$env:BILI_LIVE_LLM_MODEL = "deepseek-chat"
```

3. 在配置中把 `replyEnabled` 设为 `true`，`replyTarget` 保持 `B站弹幕`。
4. 可选：设置 `triggerWords`、`replyQuietHours`、`maxRepliesPerHour`、`replyCooldownSec`、`streamerWeight`、`danmakuWeight` 等。

自动回复只发送到 B 站弹幕。不要把它同时配置到不存在的 QQ 目标；QQ 相关分支会报错。B 站弹幕有频率和内容限制，请自行控制频率并遵守平台规则。

## 数据与隐私

所有运行时数据默认放在：

```text
<DSH_HOME>\bili-live-data\
├─ venv\                        # 可选 Python 虚拟环境
├─ bili-live\
│  ├─ settings.json             # 插件私有设置（可能包含 Cookie，建议用环境变量替代）
│  ├─ memory.json               # 主播/常客记忆
│  ├─ rooms\                    # 每个直播间的独立配置与历史
│  ├─ frames\                   # bili_live_context 保存的截图
│  ├─ voiceprints\              # 声纹
│  ├─ faster-whisper-small\     # ASR 模型
│  └─ campplus\                 # 可选声纹模型
└─ sessions\                    # 插件自己的用量统计文件
```

- 数据不会自动上传到本仓库或本插件；但插件会访问 B 站接口，自动回复会向配置的模型接口发送直播上下文。
- 截图不嵌入 DSH 会话，只返回本机文件路径。
- 不要提交 `bili-live-data/`、`.env`、Cookie、API Key 或截图。
- 本插件与 B 站、DeepSeek 均无官方关联。使用 B 站接口、Cookie 和自动发送功能时，请自行遵守相关服务条款和当地法律。

## 排障

- **安装后没有工具**：确认 bundle `dsh-bili-live` 已启用、`bili-live` 行未被禁用；新建会话后检查工具列表。
- **能连弹幕但没有转写**：检查 `sttEnabled`、`sttPython`、`sttModel`，并运行 `python scripts/check_env.py`；模型目录必须在 `<DSH_HOME>\bili-live-data\bili-live\faster-whisper-*`。
- **截图失败**：确认 `ffmpeg` 在 `PATH`，或设置 `ffmpegPath` / `BILI_LIVE_FFMPEG`。
- **发弹幕失败 / 收不到弹幕**：检查 `BILI_SESSDATA`、`BILI_JCT` 是否有效；音视频、截图和转写不需要登录态，但当前版本在未配置 `SESSDATA` 时不会连接弹幕 WebSocket。
- **自动回复没有发生**：确认 `replyEnabled=true`、`replyTarget=B站弹幕`、模型 Key/地址/模型名可用；自动回复受冷却、每小时上限、静默时段、重复审查和关键词触发配置影响。
- **修改配置后未生效**：DSH 的插件配置是静态配置，需要重载/重启插件；某些环境变量需要重启 DSH 进程。
- **被 B 站限制**：降低发送频率，停止自动发送；本插件不绕过风控。

## 开发

```powershell
npm install
npm run check
npm test
```

`npm test` 是不联网的冒烟测试：验证 bundle 能被导入、工具能注册、设置页 HTTP API 能返回状态并校验/保存设置，以及生命周期清理。仓库还带有 GitHub Actions CI（`.github/workflows/ci.yml`），在推送后自动运行同样的检查。

源码结构：

```text
index.js                              # DSH Host 入口、工具适配、生命周期
client.js                             # DSH 可视化设置页（React，无需构建步骤）
runtime/plugins/bili-live/index.js    # 从 QQ Agent 移植的直播运行时
runtime/plugins/bili-live/*.py        # 本地转写/声纹/向量 worker
runtime/live-config-schema.json       # 从原插件配置清单生成的中文标签/说明元数据
runtime/src/store.js                  # DSH 私有设置存储
runtime/src/config.js                 # 兼容 getConfig() 的配置外观
runtime/src/llm.js                    # 可选的 OpenAI 兼容回复客户端
runtime/src/live-ui.js                # 设置页分组、字段元数据、补丁校验
runtime/src/ui-api.js                 # 设置页同源 Host API 与运行操作
runtime/src/{onebot,stickers,reply-dedupe}.js
runtime/src/skills/config.js
runtime/                              # Python 脚本通过同目录布局被 spawn
scripts/                              # 环境安装、模型下载、检查
docs/preview.png                      # DSH 中实际渲染的设置页截图
```

## 许可证

MIT，见 [`LICENSE`](./LICENSE)。原 QQ Agent 插件逻辑由本仓库移植；第三方模型、B 站接口与 B 站名称/商标归各自权利人所有，不在本项目许可范围内。
