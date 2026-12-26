# GETSSH

[English](README.md) | 中文

[![版本](https://img.shields.io/badge/版本-3.0.0-blueviolet?style=flat-square)](https://github.com/JiangchenShen/GETSSH/releases/tag/v3.0.0_VS4P5)
[![Electron](https://img.shields.io/badge/Electron-44-47848F?style=flat-square&logo=electron&logoColor=white)](https://electronjs.org/)
[![Rust](https://img.shields.io/badge/Rust-N--API-CE4A00?style=flat-square&logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![许可](https://img.shields.io/badge/许可-Apache%202.0-blue?style=flat-square)](LICENSE)

GETSSH 是一个免费、开源的 SSH 客户端，支持 macOS 和 Windows。

- SSH、Telnet 会话、本地终端和 SFTP 都在同一个窗口里。
- 服务器、密码和私钥加密存放在您的电脑上。
- 需要时，可以用自己的模型密钥让 AI 帮忙排查问题。

当前版本是 **3.0.0 正式版**（版本代号 `3.0.0-VS4P5`，2026-12-26），支持 macOS 和 Windows，同时提供 **FUSION**（功能完整版，含 AI、MCP 与本地 AI 历史记录）和 **LITE**（专注终端版，保留新界面、分屏、SFTP、运维工具箱与插件，不包含 AI、MCP 和本地 AI 历史记录）。Linux 用户请继续使用 [2.0](https://github.com/JiangchenShen/GETSSH/releases/tag/v2.0.0_R7K4S)，2.x 在 [`V2`](https://github.com/JiangchenShen/GETSSH/tree/V2) 分支上维护。

- 官网：<https://getssh.realmcloud.net>
- 3.0.0 正式版发布说明：[docs/release-notes/v3.0.0_VS4P5.md](docs/release-notes/v3.0.0_VS4P5.md)。从 2.0 升级的详细迁移说明另见 [3.0 预览版发布说明](docs/release-notes/v3.0.0-preview.md)
- 更新日志：[docs/CHANGELOG_CN.md](docs/CHANGELOG_CN.md)
- 和 2.0 比有什么不同：见下文 [3.0 和 2.0 有什么不同](#30-和-20-有什么不同)

## 下载

在 [GitHub 发布页](https://github.com/JiangchenShen/GETSSH/releases/tag/v3.0.0_VS4P5)下载：

| 系统 | 处理器 | FUSION（功能完整版） | LITE（专注终端版） |
|---|---|---|---|
| macOS 13 及以上 | Apple Silicon | `GETSSH-3.0.0-arm64.dmg` | `GETSSH-Lite-3.0.0-arm64.dmg` |
| macOS 13 及以上 | Intel | `GETSSH-3.0.0.dmg` | `GETSSH-Lite-3.0.0.dmg` |
| Windows 10 及以上 | x64 | `GETSSH-Setup-3.0.0-x64.exe` | `GETSSH-Lite-Setup-3.0.0-x64.exe` |
| Windows 10 及以上 | ARM64 | `GETSSH-Setup-3.0.0-arm64.exe` | `GETSSH-Lite-Setup-3.0.0-arm64.exe` |

`SHA256SUMS.txt` 里是全部 8 个文件的 SHA-256。

应用没有 Apple 开发者签名，Windows 安装包也没有签名。第一次打开时：
- macOS 13、14：在"应用程序"里右键点 GETSSH，选"打开"。
- macOS 15 及以上：先打开一次 GETSSH，系统提示无法验证开发者以后，打开"系统设置 → 隐私与安全性"，在下方点"仍要打开"。
- Windows：SmartScreen 提示时，点"更多信息"，再点"仍要运行"。

从 2.0 升级时，第一次启动会自动导入 2.0 的服务器和插件数据，2.0 的文件不改也不删。详见发布说明。

## 功能

- **连接**：
  - SSH：可以用密码、磁盘上的私钥文件，或存进 GETSSH 的私钥；
  - Telnet 和本地终端；
  - 第一次连接一台主机时要确认它的指纹，指纹变了会提醒；
  - 可以经 SOCKS5 或 HTTP 代理连接。
- **工作区**：可以建多个，每个工作区有自己的加密数据库。没设主密码时，主工作区以外的工作区可以各自设密码。
- **私钥**：
  - 可以导入 OpenSSH、PEM（PKCS#1、SEC1、PKCS#8）和 PuTTY `.ppk`（第 2、3 版）格式的 Ed25519、RSA、ECDSA 私钥；
  - 可以生成新的 Ed25519 私钥；
  - 服务器原来用的私钥文件可以导入 GETSSH，原文件可以选择移到废纸篓（Windows 上是回收站）。
- **SFTP**：在 SSH 会话旁边浏览和下载文件；双击文件可以编辑，保存后自动传回。还不能直接上传。
- **潮汐引擎（Tidal Engine）**：分屏、调整窗格比例、聚焦一个窗格，或者把会话移到独立窗口。
- **指令中心**：搜索主机、常用操作和 Runbook，也可以切换到 AI。快捷键是 ⌥ + Space 或 ⌘ + K，Windows 上是 Alt + Space 或 Ctrl + Shift + K。
- **加密备份**：把选中的工作区导出成一个 `.getssh-backup` 文件，在另一台电脑上只凭备份密码就能整份恢复。
- **AI 排障**：
  - 可以选 OpenAI、Gemini、Claude、DeepSeek、智谱 GLM、Kimi、MiniMax、通义千问 Qwen、Ollama（本地模型）或自定义端点；
  - 四种模式：只读问答、感知助手、审批执行、自动执行；
  - 每条命令执行前要不要经您同意，由所选模式决定；
  - 审批执行和自动执行模式下，AI 可以联网搜索，默认开启，可以在 AI 设置里关掉。
- **插件和 MCP**：后端插件和本地 MCP 服务器在受系统限制的进程里运行。插件开发见 [SDK 指南](https://getssh.realmcloud.net/zh/sdk)，示例插件在 [`plugins/`](plugins)。

## 数据怎么保护

**防住了什么**：
- **硬盘上的数据**：每个工作区一个数据库，用 SQLCipher 4 格式加密，钥匙各不相同。密码、私钥和口令在库里再用 AES-256-GCM 单独加密一层。
- **界面拿不到秘密**：秘密只在主进程里解开，连接时直接交给 SSH。
- **主密码**：可选，至少 12 个字符，用 Argon2id 处理（64 MiB，3 轮），不会存下来。
  - 设了主密码，加密数据库里的内容（服务器、密码、私钥、AI 会话和 AI 服务的密钥）都由它保护。数据加上主密码，在任何电脑上都能恢复。
  - 设主密码时会生成一个恢复码，只显示一次。
- **不设主密码**：钥匙由这台电脑保管，macOS 用 Secure Enclave 或登录钥匙串，Windows 用 TPM 或 DPAPI。数据库文件复制到别的电脑上打不开，数据也只能在这台电脑上打开。
- **Touch ID / Windows Hello**：可以代替输入密码，开不开都不影响数据能否带走。
- **加密备份**：备份密码至少 12 个字符，经 Argon2id 派生出钥匙，再用 AES-256-GCM 分块加密。
- **AI 请求**：发给模型服务之前，能识别出的敏感信息（如密码、令牌）会换成占位符。AI 发起的联网搜索也只带占位符。
- **插件**：插件安全模式为两种"隔离模式"时，每个后端插件在一个受限进程里运行，macOS 用 Seatbelt，Windows 用 AppContainer：只能读自己的目录、写一个临时目录，不能直接联网。插件用到的客户端功能要先声明，例如读写终端、剪贴板、经 GETSSH 联网。

**没防住的**：
- GETSSH 解锁期间，以您的账号运行的其他程序有可能读取它的内存。
- 不设主密码时，能登录您这个电脑账号的人就能打开 GETSSH。
- 还在用磁盘上私钥文件的服务器，那个文件的安全取决于它所在的磁盘，它也不在加密备份里。
- 敏感信息替换只能处理认得出的内容，不能保证发给模型的文字里没有一点敏感信息。
- 主机指纹、连接记录、界面设置（包括您填的 Google 搜索 API 密钥）、插件自己存的数据和终端录屏，不在加密数据库里，明文存在磁盘上。
- 可见的插件界面页面目前仍运行在主窗口的沙盒 iframe 中（后续计划迁出独立 session），但已不能直接联网：CSP、`Connection-Allowlist`、页首脚本与 `disable_non_proxied_udp` 同时拦截常规请求与 WebRTC。插件的 `renderer.js` 已迁入主进程创建的独立 `WebContentsView` 和内存 session。
- HTTP 类型的 MCP 服务器不在受限进程里，由主进程直接访问您填的地址。
- "开发者模式"下，后端插件直接在主进程里运行，权限和 GETSSH 一样。

## 隐私

GETSSH 没有账号，不做统计，也没有遥测。它只在这些时候联网：
- 您打开的 SSH 和 Telnet 连接；
- 检查新版本：启动时一次，之后每 12 小时一次，在"设置 → 关于"里点检查时也会查，访问的是 GitHub 的发布接口；
- 仅 FUSION 版：您使用 AI 时访问您配置的模型服务，以及审批执行和自动执行模式下默认开启的 AI 联网搜索（发往公共 SearXNG、DuckDuckGo、Bing 或您配置的 Google / SearXNG 地址）；
- 插件和 MCP 服务器：后端插件声明 `net:fetch` 后只能经 GETSSH 访问公网地址；FUSION 版中的本地 MCP 服务器默认不能联网（需手动授权），HTTP MCP 服务器访问您填的地址；插件页面和 `renderer.js` 不能直接联网（含 WebRTC）。

## 3.0 和 2.0 有什么不同

下面对比两个历史发布标签：2.0 的 `v2.0.0_R7K4S` 和首个 3.0 预览版（`v3.0.0-preview`）。每一条都对照过这两个标签上的代码，没有照搬当时的说明文字。到 3.0.0 正式版为止，又新增了 LITE 版本和运维工具箱，全面封堵了插件页面的 WebRTC 外连，将 `renderer.js` 迁入主进程独立 `WebContentsView`，修好了 Windows 后台更新检查，并升级了 Electron（44.10.0）与 Rust/npm 依赖。

### 主要变化

- **AI**：2.0 没有 AI。3.0 可以用您自己的密钥接 10 种模型服务，包括本地的 Ollama 和自定义端点。四种模式决定 AI 能读什么、能做什么；审批执行模式下，AI 要在终端里执行的每条命令都等您同意。
- **不设主密码也加密**：每个工作区一个 SQLCipher 4 格式的加密库，钥匙由 Secure Enclave、钥匙串、TPM 或 DPAPI 保管。2.0 不设主密码时，服务器和密码明文存在 `profiles.json` 里。
- **主密码**：改用 Argon2id（64 MiB、3 轮），至少 12 个字符，不存下来，另有恢复码。2.0 用 PBKDF2，还会把主密码存进 `profiles.key`，在 macOS 上用一个公开的常量就能解开。
- **界面拿不到秘密**：连接时由主进程取出密码和私钥交给 SSH，用完清零。2.0 解锁以后，整份服务器列表连明文密码都在界面里。
- **私钥**：可以导入（OpenSSH、PEM、PuTTY `.ppk` v2/v3，带口令的也行），也可以生成 Ed25519 私钥，加密存进 GETSSH。2.0 只存私钥文件的路径，带口令的私钥用不了。
- **工作区和备份**：可以建多个工作区，各自一个加密库。备份改成 `.getssh-backup`，在另一台电脑上只凭备份密码就能恢复；2.0 只能导出服务器列表。
- **插件**：两种隔离模式下，每个后端插件在单独的受限进程里运行（macOS 用 Seatbelt，Windows 用 AppContainer），不能直接联网，也读不到您的文件。2.0 在主进程里用 Node 的 `vm` 跑插件，`vm` 挡不住恶意代码。插件模式默认改成了安全模式。
- **MCP**：新增 MCP 客户端，本地 MCP 服务器也在受限进程里运行。
- **窗口和会话**：会话可以拆到独立窗口；关掉窗格会断开它的会话，2.0 里会一直连着，直到退出应用。
- **主机指纹**：确认弹窗打开时，握手计时会暂停；可以给单台服务器打开"严格主机公钥校验"。
- **系统**：只出 macOS 13 及以上和 Windows 版，不再有 Linux 版。
- **测试**：2.0 没有自动化测试；3.0 预览版有 1,317 个应用单元测试和 289 个 Rust 测试。
- **还没有的**：跳板机、端口转发、SSH agent、终端内搜索；SFTP 还不能直接上传。

### 代码量

从 2.0（`v2.0.0_R7K4S`，2026-06-06）到 3.0 预览版（`v3.0.0-preview`，2026-10-21），一共 272 次提交：

- 涉及 518 个文件，新增 101,664 行，删除 14,247 行。不算锁文件、内嵌的第三方源码和自动生成的文件。
- 2.0 的主进程、界面和 Rust 模块一共 15,632 行。其中 11,656 行（75%）在 3.0 里删掉或改写了，原样留下的是 3,976 行（25%）。
- 2.0 没有自动化测试。3.0 预览版有 1,317 个应用单元测试、289 个 Rust 测试，打包好的应用还会在 4 种系统和架构上各启动一次。

| 部分 | 文件数 2.0 → 3.0 | 行数 2.0 → 3.0 | 新增 | 删除 |
|---|---|---|---:|---:|
| 主进程（`electron/`） | 17 → 92 | 4,355 → 24,486 | 23,667 | 3,536 |
| 界面（`src/`） | 37 → 126 | 8,923 → 21,783 | 19,414 | 6,554 |
| Rust 模块（`rust-core/`） | 35 → 89 | 2,354 → 25,270 | 24,482 | 1,566 |
| 测试 | 0 → 98 | 0 → 18,993 | 18,991 | 0 |
| 脚本和构建 | 4 → 22 | 90 → 4,070 | 4,006 | 26 |
| CI | 1 → 5 | 126 → 479 | 393 | 40 |
| 插件示例 | 9 → 3 | 725 → 238 | 0 | 487 |
| 根目录配置等 | 14 → 13 | 631 → 874 | 508 | 265 |
| 文档 | 14 → 37 | 4,036 → 12,466 | 10,203 | 1,773 |
| **合计** | **131 → 485** | **21,240 → 108,659** | **101,664** | **14,247** |

按语言算，不含空行和只有注释的行：

| 语言 | 文件数 2.0 → 3.0 | 代码行 2.0 → 3.0 |
|---|---|---|
| TypeScript | 56 → 308 | 10,700 → 52,412 |
| Rust | 16 → 63 | 1,485 → 18,215 |
| JavaScript | 10 → 26 | 691 → 6,353 |
| CSS | 1 → 1 | 90 → 804 |
| Swift | 0 → 1 | 0 → 184 |
| PowerShell | 0 → 1 | 0 → 171 |
| HTML | 3 → 2 | 301 → 134 |

怎么算的：

- 增删行数来自 `git diff -M`。git 会认出移动过的文件（2.0 的代码在仓库根目录，3.0 移到了 `apps/getssh-client/`），和原来的版本比；和原文件相似度不到一半的，按删除加新增算。
- 不算：
  - `pnpm-lock.yaml`、`Cargo.lock`；
  - 内嵌的 SQLite3MultipleCiphers 源码（`rust-core/getssh-store/vendor/`，382,965 行）；
  - napi-rs 生成的 `index.js` 和 `index.d.ts`；
  - 图片、字体等二进制文件。
- 不加筛选时，git 的统计是 581 个文件、新增 489,699 行、删除 16,937 行，多出来的主要是内嵌的 SQLite 源码。
- 上面的"行数"含空行和注释。测试指文件名带 `.test.`、`.spec.`，或者放在 `tests/`、`e2e/` 下的文件；Rust 源文件里的单元测试算在 Rust 模块里。

自己算一遍：

```bash
python3 scripts/code-stats.py v2.0.0_R7K4S v3.0.0-preview
```

### 完整对比

按方向列出能看出来的区别，点开查看。没有变化的也列出来，方便看哪些功能还没做；"—"表示那个版本没有这一项。

<details>
<summary><b>连接、终端和文件传输</b>（37 项）</summary>

**用得到的变化**

| 项目 | 2.0 | 3.0 预览版 |
|---|---|---|
| SSH 实现和 `~/.ssh` 配置 | Node `ssh2` 1.17.0，在主进程里运行，算法用默认值；不读 `~/.ssh/config` 和 `~/.ssh/known_hosts` | 不变：`ssh2` 1.17.0，默认算法；仍不读 `~/.ssh/config` 和 `~/.ssh/known_hosts` |
| SSH 认证方式 | 密码，或磁盘上的私钥文件（设了私钥就不再试密码）；不能填私钥口令；没有 SSH agent、keyboard-interactive 和证书 | 密码、存进 GETSSH 的私钥，或磁盘上的私钥文件，可以填口令；仍没有 SSH agent、keyboard-interactive 和证书 |
| 主机指纹确认 | SHA256 指纹按"主机:端口"存在 `known_hosts.json`，不用 OpenSSH 的 known_hosts；新主机或指纹变了时弹窗，指纹变了要先勾选风险确认 | 同样的文件和弹窗；新增每台服务器的"严格主机公钥校验"（默认关），打开后指纹一变就直接拒绝；多个提示排队显示（1 / N） |
| 指纹弹窗的计时和应答 | 只发到主窗口；ssh2 的 20 秒握手超时在弹窗时照样计时，回答慢了连接就断 | 只有发起连接的窗口能回答，主进程不采信界面传回的主机名和指纹；弹窗时握手计时暂停，5 分钟没回答按拒绝处理 |
| 连接超时 | 只有 ssh2 默认的 20 秒握手超时；代理接通后卡住，或服务器迟迟不开 shell，会一直等下去 | 一个 20 秒计时覆盖代理拨号、握手和打开 shell，各有各的报错；SOCKS 拨号 20 秒超时；Telnet 仍是 10 秒 |
| 断线重连 | 只能手动：会话断开后按 Enter 重连、Esc 关窗格；重连时由界面重新发送连接配置，里面带着密码 | 仍是手动，按键不变；主进程用自己留着的配置重拨，界面不再发送密码；会话自己断开时，所有显示它的窗口都会标出；没有自动重连 |
| SOCKS5 / HTTP 代理 | 全局一个代理：SOCKS5（默认 127.0.0.1:1080）或 HTTP CONNECT；不能填代理账号，不能按服务器设；HTTP 代理不查回复码，跟在回复后面的数据会丢 | 仍是全局一个，不带认证；HTTP 代理必须回 200 才继续（407、403、502 会明确报错），跟在回复后面的数据交给 SSH |
| 跳板机、转发、X11、串口 | — | 不变：跳板机、端口转发、Agent 转发、X11、串口都没有；数据库有 `proxyJump` 字段，但表单不能填，连接也不用 |
| 连接后执行的命令 | 一个"全局初始化脚本"（设置 → 安全中心），只在自动连接时、确认后运行；手动连接不运行；不能按服务器设 | 每台服务器可设"初始目录"和"连接后执行脚本"，确认后输入到 shell；全局脚本移到"连接与传输"，仍只在自动连接时运行；工作区的"环境与初始化"能保存，但不会运行 |
| Telnet | 端口 23，10 秒连接超时，终端类型 vt100；按 Latin-1 解码，中文等 UTF-8 文字会乱码；跨包的 IAC 序列漏到屏幕上；没有窗口大小（NAWS）和自动登录 | 按 RFC 854/1143 协商，同一选项最多拒绝 3 次，不再来回应答；UTF-8 跨包正确解码，被截断的 IAC 序列留到下一包；仍没有 NAWS 和自动登录 |
| 本地终端 | node-pty 1.1.0；Windows 用 powershell.exe，其他系统用白名单里的 `$SHELL`，否则 `/bin/bash`；去掉 AWS_、GITHUB_ 等密钥类环境变量；有 Linux 版 | shell 选择和环境变量过滤不变；node-pty 打了补丁，程序不读输入时不再占满一个 CPU 核；只发 macOS 13+ 和 Windows 版，没有 Linux 版 |
| 终端输出 | 输出只发给主窗口，开头 800 ms 先缓存等界面加载；每个数据包单独解码，跨包的 UTF-8 字符变成 U+FFFD | 主进程给每个会话留最多 100 万字符输出，发给所有窗口；终端重新挂载、切工作区、拆出或放回窗口时从断点补齐；跨包的 UTF-8 正确拼接 |
| 回滚行数 | 默认 10,000 行；输入框最少 1000、没有上限，存下的负数或超大值直接交给终端 | 限制在 1,000–100,000 行（默认 10,000），无效值回到 10,000 |
| 字体、主题和响铃 | 字体预设 Fira Code、Consolas、Menlo；8 套主题，可导入自定义 JSON；响铃：无声、系统提示音、视觉闪烁（默认） | 同样的字体和主题；每台服务器可设"会话专属主题"；视觉闪烁每 200 ms 最多一次，`cat` 二进制文件时不再连闪；字号 8–48，行高 0.8–3 |
| 复制和右键 | "选中自动复制"（默认关）；右键可设为"直接粘贴/复制"（Windows 默认）或"显示右键菜单"（其他系统默认） | 选项和默认值不变；新增：选中的文字会放进 AI 的上下文，在终端里双击选中文字会打开 AI 中心 |
| 终端内搜索和链接 | — | 不变：没有终端内搜索，网址不能点击 |
| 终端录屏 | — | "数据与日志"里的"记录终端输出"，默认关：只录新 SSH 会话的输出，不录按键；存为 `.cast.gz`（asciicast v2），不加密；只有"打开录屏目录"，没有播放器 |
| 录屏的限制 | — | 本地终端和 Telnet 不录，但它们的窗格也显示 REC 标记；文件头固定 80x24；写入队列超过 16 MiB 或 10,240 帧时丢弃输出，并在录屏里写一行说明 |
| SFTP 面板 | 底部面板，从侧栏打开，对应当前 SSH 窗格，从 `/` 开始；列目录不设上限 | 每个 SSH 窗格上有 SFTP 按钮，独立窗口里也能用；一次最多列 10,000 项、8 MB 文件名或 20 秒，没列全会提示 |
| SFTP 文件操作 | 新建文件、新建文件夹、删除（只能删空文件夹）、下载单个文件；上传只能靠双击编辑、保存后自动传回；没有拖放、重命名、改权限、下载文件夹 | 不变：同样这些操作，上传仍只能靠编辑后传回；没有拖放、重命名、改权限、递归删除和下载文件夹 |
| 分屏 | Nexus Core：最多 4 个窗格（只在界面上限制），横竖交替，窗格宽高都 ≥200 px 才能分；Zen Mode 放大一个窗格；布局不保存 | 潮汐引擎（Tidal Engine）：4 个窗格和横竖交替由引擎强制，不满足时弹提示；向右分要宽 ≥200 px，向下分要高 ≥200 px；标签栏有"分屏"按钮；Zen Mode 还在，布局仍不保存 |
| 关闭窗格 | 关掉分屏里的一个窗格只是从布局里移走，它的 SSH、Telnet 或本地会话一直连着，直到退出应用 | 关闭或替换窗格、关掉独立窗口时，主进程断开对应的会话 |
| 独立窗口 | 只有一个窗口；窗格上的"Tear Off (Native Window)"其实是把窗格移到同一窗口的新标签 | 点窗格的拆出按钮，或把全是终端的标签拖出窗口，就开一个系统窗口；"Attach to Main Window"放回原来的分屏位置（合计 ≤4 个窗格时），否则作为新标签 |
| 会话标签 | 普通标签栏，标题是 user@host；没有主页，不能拖动或重排 | 常驻"主页"标签；有别名就显示别名；标签属于打开它的工作区，切走时隐藏但不断开；设置、AI 等页面也开成标签；仍不能重排 |
| 主页和最近连接 | 欢迎页的"快速访问"显示最近用过的 4 台（最多记 10 台），没有记录时显示前 4 台已保存主机 | "主页"标签有快速连接地址栏、"继续工作"（回到本工作区上次的标签）和前 4 台已保存主机；最近连接不再显示，也不再记录 |
| 指令中心 | 模糊搜索快捷操作、已保存主机和插件；输入 user@host 可快速连接；→ 或 ⌘/Ctrl+K 打开操作抽屉（执行、复制 IP、编辑连接、删除连接） | 还能搜工作区的 Runbook、MCP 提示（`/名称`）和资源（`@名称`）；可切到 AI 模式，把输入交给 AI；搜索框为空时按使用次数排序 |
| Runbook | — | 每个工作区的 Runbook 存在加密库里，在指令中心搜索；运行时合成一行填进当前终端，不自动回车；要求验证的高风险 Runbook 先过 Touch ID / Windows Hello 或密码 |
| Runbook 从哪来 | — | 应用里没有新建或编辑界面；只能从 3.0 开发版留下的 `runbooks.json` 迁入，或用"跨界资产桥"从别的工作区复制 |
| 服务器列表 | 一个平铺列表；搜索只匹配"用户名@主机"，不搜别名；没有文件夹和标签；点"添加"会马上存下一条空配置 | 按工作区分开；多级文件夹，可拖进文件夹，一次最多批量移动 500 台；搜索别名、主机、用户名和文件夹路径；新服务器保存前只是草稿；仍没有标签 |
| 工作区隔离规则 | — | 只有"Disable SFTP File Transfers"生效，主进程也会拦；"Block Plaintext Protocols""Strict Host Key Checking""Prevent Data Export"能保存，但不起作用 |

**内部实现**

| 项目 | 2.0 | 3.0 预览版 |
|---|---|---|
| 会话期间的凭据 | 界面进程拿着每台服务器的密码；窗格配置（也发给 Nexus Core）带着密码，每次连接都由界面发送 | 已保存的服务器按 id 连接，主进程从加密库取秘密，握手后清零私钥和口令；发给潮汐引擎和其他窗口的配置不含密码和口令；连接和输入请求只认已知窗口 |
| 粘贴处理 | 右键粘贴在界面里读剪贴板，原样写入会话；不加 bracketed paste 标记，也不过滤 ESC | 两种粘贴都去掉 ESC，粘贴的文字不能提前结束 bracketed paste、被当成命令执行；右键粘贴改在主进程做，界面没有读剪贴板的权限；仍没有多行粘贴确认 |
| SFTP 下载的检查 | 存到选定位置，或默认下载路径（须在"下载"或"桌面"下）；写盘大小不设上限；读入应用的文件按 stat 限 10 MB | 只处理普通文件，拒绝设备和 FIFO；不覆盖符号链接；大小按 stat 封顶（为 0 时 16 MiB，未知时 2 GiB）；拒绝含 NUL 或以 `..` 开头的路径；10 MB 上限传输中也检查 |
| 编辑后传回 | 双击文件（≤5 MB）下载到私有临时目录，在访达或资源管理器里显示；每次保存 500 ms 后传回；同一路径只有一个同步 | 流程和限制同 2.0；每次打开各自同步，停止后不会再上传，会话结束时同步一并停止；拒绝 `..` 这类文件名 |
| 终端渲染 | xterm.js 6.0.0，默认 Canvas 渲染；"终端防瞎眼"（高对比度）模式才用 WebGL | 默认改用 xterm 的 DOM 渲染，WebGL 仍只在这个模式下用；隐藏的终端不再重算尺寸，不会给服务器发 10x6 这类错误大小 |
| 连接记录 | `connection_history.json` 存最近 500 条（别名、主机、端口、起止时间、时长），在"审计日志"里分页查看、导出 JSON；全局，不加密 | 不变：同一个文件和上限，移到"数据与日志"，仍是全局、不加密 |
| 2.0 闲置的 libssh2 连接池 | Nexus Core 链接了 Rust `ssh2` 0.9.4（libssh2，自带 OpenSSL），带 group1-sha1、3des-cbc、ssh-dss 等旧算法，但没有代码调用它 | 删除；潮汐引擎里没有 SSH 代码 |

</details>

<details>
<summary><b>数据存储、钥匙和备份</b>（37 项）</summary>

**用得到的变化**

| 项目 | 2.0 | 3.0 预览版 |
|---|---|---|
| 数据存在哪里 | Electron 用户数据目录里的一份服务器列表：设了主密码是 `profiles.enc`，没设是 `profiles.json`；没有数据库 | `~/.getssh/` 下：`main.db` 放应用级数据，每个工作区一个 `workspace_<id>.db`，钥匙在 `keyring.json`；Unix 上目录 0700、文件 0600 |
| 磁盘上怎么加密 | 整个服务器列表转成 JSON，用 PBKDF2-SHA256（10 万次）派生的钥匙做 AES-256-GCM 加密 | 每个库都用 SQLCipher 4 格式加密（SQLite3 Multiple Ciphers 2.3.5），各用一把 32 字节钥匙 |
| 不设主密码时 | 服务器列表明文写进 `profiles.json`，密码直接能读；在“SafeStorage 加密配置”里点“关闭主密码加密”会改回明文 | 没有明文模式：库照样加密，由设备密钥打开，不用输密码；复制到别的电脑打不开，但能登录这个系统账号的人能打开 |
| 主密码 | 可选，只有弹出的设置框检查至少 8 个字符，设置页里开启或更改不查；PBKDF2-SHA256 10 万次；还会经 safeStorage 存进 `profiles.key`，设置框却写着不会保存 | 可选，至少 12 个字符（NFC 规范化后计数，最长 1024 字节）；Argon2id（64 MiB、3 轮）保护一把随机的应用钥匙，密码本身不存；一个主密码管所有工作区 |
| 系统保管的钥匙 | 只用 Electron safeStorage；macOS 上跑 mock keychain，它的钥匙来自公开常量，拿到文件就能解开 `profiles.key`；Windows 用 DPAPI | macOS 用 Secure Enclave（P-256），没有它的 Intel Mac 用登录钥匙串；Windows 用 TPM（RSA-2048），没有可用 TPM 时用 DPAPI；打包版不再用 mock keychain |
| Touch ID / Windows Hello | 只有 macOS；Touch ID 只是界面上的一道确认，通过后把主密码明文交给界面；`profiles.key` 不经 Touch ID 也能解开 | 解开钥匙要本人验证：Mac 上是要 Touch ID 或登录密码的 Secure Enclave 密钥，Windows 上是 Windows Hello 签名；可给主密码和有单独密码的工作区开启 |
| 恢复码 | — | 32 个 Crockford base32 字符（128 位随机数加 32 位校验），只存它对应的 P-256 公钥；忘了主密码时，用它解锁，再设新的主密码 |
| 恢复码能打开什么 | — | 设了主密码时能打开全部数据；没设时不覆盖有单独密码的工作区；设主密码会作废旧码，界面随即生成新码 |
| 输错密码 | 没有限制，只有 PBKDF2 本身的计算量 | 前 4 次不用等；之后每次要等，从 1 秒起翻倍，最多 30 秒，另加 Argon2 的计算时间；计数只在内存里 |
| 自动锁定 | 只在界面里计时（关/5/15/30/60 分钟，默认关），只算窗口内的操作；锁定后解密的服务器和密码仍在界面内存里；锁屏、休眠不触发 | 主进程负责：设了主密码时，系统空闲 5 分钟、锁屏或休眠就锁，丢掉钥匙并关库；界面计时（关/5/15/30/60）也能触发；没主密码时只锁有单独密码的工作区 |
| 界面能看到什么 | 解锁后整份服务器列表连明文密码交给界面；界面一直拿着主密码，连接时把密码放进连接参数 | 界面只拿到“有密码/有口令”的标记；连接时主进程按服务器 id 取出凭据交给 SSH，用完清零；存进去的私钥不会返回；存储接口只接受主窗口顶层页面，且只在解锁时 |
| 查看已存的密码 | —（密码本来就在界面内存里） | 先过 Touch ID / Windows Hello 或密码，查看窗口 5 分钟没用就关；密码显示在系统对话框里，复制后 30 秒若剪贴板里还是它就清空 |
| 私钥存放 | 只存私钥文件路径，连接时读文件原样交给 ssh2；没有口令字段，带口令的私钥用不了 | 可以存进工作区库，私钥和口令单独加密，每个最多 64 KiB（“设置 → 连接与传输”）；仍可用磁盘上的私钥文件（最多 1 MiB），口令可以加密保存 |
| 导入私钥 | — | OpenSSH、PEM（PKCS#1、SEC1、PKCS#8）和 PuTTY `.ppk` v2/v3，带口令的也行；Ed25519、RSA、ECDSA（P-256/P-384/P-521），不支持 DSA |
| 生成私钥 | — | 生成 Ed25519 私钥，加密存进库；可复制公钥行，贴进服务器的 `~/.ssh/authorized_keys`；没有导出私钥的入口，只随加密备份走 |
| 导入服务器在用的私钥文件 | — | 连接设置里点“导入到 GETSSH”，本工作区用同一文件的服务器一起改用它；原文件默认保留，可选移到废纸篓（Windows 上是回收站）；2.0 的服务器列表还在、有工作区锁着或仍有服务器在用时不移 |
| 工作区 | —（只有一份服务器列表） | 可以建多个，各有一个加密库和一把钥匙，可以分别锁定；主工作区不能删除，但可以把别的工作区设为主工作区；删除工作区会删掉它的库、钥匙和文件夹；每个库新增 `audit_logs` 表，记录保存、导入等操作 |
| 工作区密码 | — | 主工作区以外的工作区可以各设密码（至少 8 个字符，Argon2id），只限没设主密码时；设主密码后这些密码被移除，改由主密码保护 |
| 加密备份 | 只能导出 `getssh-profiles-v1` JSON：主机、用户名等明文，密码和私钥路径逐项用主密码加密；没设主密码不能导出 | `.getssh-backup` 文件：备份密码至少 12 个字符，经 Argon2id（64 MiB、3 轮）派生钥匙，按 64 KiB 分块用 AES-256-GCM 加密，块被调换或截断就打不开 |
| 备份里有什么 | 只有服务器；不含私钥内容、设置和主机指纹 | 所选工作区的库（仍用各自的钥匙加密）、AI 密钥、插件秘密、MCP 令牌、`app-config.json`、`mcp_servers.json`；不含主机指纹、连接记录、插件数据、终端录屏和磁盘上的私钥文件 |
| 恢复备份 | 导入 JSON 时输入当时的主密码，只添加 `host::username` 不重复的服务器 | 库和钥匙整份替换，不合并：先查看文件里的工作区，每个库通过完整性检查才动手；原 `~/.getssh` 改名为 `~/.getssh-backup-<时间>` 留着，备份里没有的插件数据等从中复制回来；设过的密码照旧有效，完成后重启 |
| JSON 主机配置 | 即上面的 `getssh-profiles-v1`，带加密的凭据 | 导出改成 `getssh-profiles-v2`“主机配置模板”：明文 JSON，去掉用户名、密码和私钥路径；导入仍接受 2.0 的 v1 文件，最多 8 MiB、5000 台 |
| 直接复制数据到别的电脑 | `profiles.enc` 凭主密码在哪都能打开；`profiles.key` 在 Windows 上绑定本机，在 macOS 上哪都能打开 | 设了主密码：复制 `~/.getssh`，再输主密码就能打开；没设：别的电脑上打不开，除非事先建过恢复码，否则要用加密备份 |
| 从 2.0 升级 | — | 第一次解锁时，把 2.0 的服务器导入主工作区一次，密码加密保存，重复的跳过；2.0 存下的主密码能用就不再询问；2.0 的文件不改也不删 |
| 升级后的主密码和其他 2.0 数据 | — | 2.0 的主密码不带过来，3.0 从未设主密码开始；插件数据复制一份到主工作区（每个最多 64 MiB）；初始化脚本和代理设置移进加密库，再回到 2.0 会丢这几项 |
| AI 密钥、插件秘密和 MCP 令牌 | 没有 AI 和 MCP；插件可用 `safeStorageEncrypt`，macOS 上走 mock keychain，safeStorage 不可用时原样返回明文 | 存进 `main.db` 的 `app_secrets` 表，用应用钥匙单独加密：AI 服务的密钥、插件秘密、MCP 的环境变量和请求头；`safeStorageEncrypt` 已去掉；随备份带走 |
| AI 会话和本地记忆 | —（没有 AI） | 会话存在各工作区库的 `ai_sessions`、`ai_messages` 表，受库加密保护，没有再单独加密；本地记忆的向量在本机算（384 维，不联网），存在 `main.db` |
| 仍未加密的数据 | 除 `profiles.enc` 和 safeStorage 加密块外都是明文：没主密码时的 `profiles.json`、主机指纹、连接记录、普通设置、插件数据、私钥文件；macOS 上的 safeStorage 块（含 `profiles.key`）等于明文 | `keyring.json`（只有封装后的钥匙，但看得出有哪些工作区、各用什么保护）、主机指纹、连接记录、界面设置、插件数据、终端录屏、按路径读的私钥文件、2.0 留下的文件 |
| 平台 | macOS、Windows 和 Linux（AppImage），都靠 safeStorage | 只打包 macOS 13 及以上和 Windows；`getssh-keystore` 没有 Linux 实现，Linux 上第一次启动建不了钥匙 |

**内部实现**

| 项目 | 2.0 | 3.0 预览版 |
|---|---|---|
| 钥匙层级 | —（主密码派生的钥匙直接加密文件） | 应用和每个工作区各有一把随机 32 字节钥匙，可由设备密钥、Touch ID / Windows Hello、密码、恢复码，或设了主密码时的应用钥匙解开 |
| `keyring.json` 不受信任 | — | 工作区有没有单独密码，记在用它的钥匙加密的记录里，改文件不能放松保护；文件里的 Argon2 参数只接受 8–256 MiB、t 1–8、p 1–4 |
| 库钥匙和换钥匙 | — | 每个库的钥匙由 HKDF-SHA256 从所属钥匙派生，以原始 32 字节经 `sqlite3_key` 传入，不走 SQLCipher 自己的 KDF；没打开的库在副本上换钥匙，通过完整性检查和行数核对才替换原文件，已打开的库原地换 |
| 库里再加密一层 | —（只有整文件加密） | 密码、口令、私钥和应用秘密在库里再用 AES-256-GCM 加密一层（`gk1:` 前缀），附加数据绑定工作区和行，挪到别处打不开；服务器复制到别的工作区时重新加密 |
| 内存里的秘密 | Rust 模块清零自己的缓冲区，但解密后的服务器列表是界面里的普通 JS 对象，主密码一直是界面里的字符串 | 能解开其他钥匙的钥匙不离开 Rust（`Zeroizing`）；主进程拿到的凭据是 Buffer，用完清零；界面拿不到 |
| 导入私钥时的转换和上限 | — | PKCS#8 和 `.ppk` 在主进程转成 ssh2 能读的格式再加密保存，其余原样保存；会核对公钥和文件一致；bcrypt 最多 256 轮、PBKDF2 最多 100 万次、Argon2 最多 256 MiB |
| 设置存在哪 | 普通设置明文存在 localStorage；初始化脚本和代理地址存成 safeStorage 加密块，macOS 上是 mock keychain，不可用时只是 base64 | 普通设置仍明文存在 localStorage；初始化脚本和代理地址改存进 `main.db`，用应用钥匙加密，解锁后才交给界面；AI 端点、服务商和模型两处都存，localStorage 里那份是明文 |
| 插件数据 | 每个插件一个明文 SQLite 文件 `plugin_data/<id>.db`；配额 5 MiB，声明权限后 500 MiB 或不限 | 按工作区分开，放在 `~/.getssh/workspaces/<id>/plugins/`；仍是明文 SQLite，配额不变；插件的密码类设置在读取时移进加密库 |

</details>

<details>
<summary><b>AI</b>（47 项）</summary>

**用得到的变化**

| 项目 | 2.0 | 3.0 预览版 |
|---|---|---|
| AI 排障 | —（没有任何 AI 功能） | 用您自己的模型密钥排查问题；在"设置 → AI 与集成"里配置，分模型服务、默认模型、网页搜索、MCP 服务 4 页 |
| AI 中心面板 | — | 点状态栏的"AI"打开；有对话、历史、提示词、智能体模式 4 页；"目标终端"要手动选，不选就不读终端 |
| 浮动 AI 窗口 | — | 在终端里双击、留下选中文字时弹出；560 × 620 px，可拖动，有对话和历史两页，对准当前终端；界面文字固定是中文 |
| 指令中心里的 AI | —（指令中心只能模糊搜索操作、主机和插件） | 点"AI"切到"AI 调度"，回车发送；不连终端，带上已存主机的别名和地址；智能体模式下能打开服务器，不能直接执行终端命令 |
| "启用 AI"开关 | — | 默认开；关掉后只有浮动窗口和 AI 中心不能发送，指令中心的 AI 和主进程都不检查它 |
| 内置提示词角色 | — | 内置 Linux 内核专家、日志分析师、Docker 架构师、安全审计员 4 个，可以自建；选中后替换系统提示里的身份说明 |
| 输入栏 | — | 仅浮动窗口：可选模型（能模糊搜索，也能手填 ID）、推理深度和模式，开关网页搜索；选中文字一键插入为 stderr 代码块。AI 中心面板只有搜索开关和原样插入 |
| 代码块填入终端 | — | AI 中心和浮动窗口回复里带语言标签的代码块有发送按钮：填进目标终端，换行变成空格，不按回车，由您检查后自己回车 |
| 模型服务 | — | OpenAI、Gemini、Claude、DeepSeek、智谱 GLM、Kimi、MiniMax、通义千问 Qwen、Ollama（本地）、自定义端点；默认 Gemini `gemini-3.7-flash`；从本机直连，不经 GETSSH 中转 |
| 服务地址 | — | 只有 Ollama、自定义端点、MiniMax（国内站填 `api.minimax.cn`）和 Qwen（其他地域或业务空间）能改；智谱、Kimi 固定用国内站 `open.bigmodel.cn`、`api.moonshot.cn` |
| 自定义端点 | — | 没有单独的适配器，按 OpenAI Responses API 请求 `<地址>/responses`；只提供 Chat Completions 的服务用不了 |
| Ollama 本地模型 | — | 默认 `http://127.0.0.1:11434`，不用密钥；输出最多 8,192 token，不发思考参数；模型列表取自 `/api/tags`，Ollama 没运行时报错 |
| 模型列表 | — | 用已存密钥实时拉取（10 秒超时），失败时用内置列表；去掉嵌入、语音、绘图等非对话模型；可以手填模型 ID |
| 推理深度 | — | 6 档：关闭、轻量、均衡（默认）、深度、更深、最大，设置里选 Gemini 时没有后两档；"关闭"只在模型允许时才真正关掉思考；思考过程折叠显示 |
| 上下文上限 | — | 滑块 4K–2M token，默认 200K；只决定截取多少终端内容（最后"上限 × 3"个字符，默认 60 万），不作为输出上限发出 |
| 四种模式 | — | 只读问答（默认）和感知助手只答一次、不调工具，感知助手会带上目标终端内容；审批执行和自动执行启动智能体，可以调用工具 |
| 智能体工具 | — | `execute_terminal`（选了目标终端时）、`open_session`（没选终端时）、`get_environment_info`、`search_web`（搜索开启时），加上已连接 MCP 服务器的工具；每次运行最多 15 轮 |
| 智能体怎么执行命令 | — | 把命令加换行写进目标终端，等输出停 800 ms（最长 15 秒）；遇到密码、[sudo]、yes/no 提示，请您在终端里输入，最多再等 60 秒；模型收到最后 2,000 个字符，遇到提示时再加上之后的输出 |
| 命令审批 | — | 审批执行模式下，每条 `execute_terminal` 命令都弹卡片等您同意；5 分钟没答复、切换工作区或锁定都算拒绝；拒绝后模型会换别的办法继续 |
| 高危命令提示 | — | 含 `rm -rf`、`chmod 777`、`mkfs`、`dd if=`、curl/wget 管道给 sh、写 /dev/sdX 的命令，审批卡片标红，同意按钮锁 3 秒 |
| 审批执行下不问的操作 | — | `open_session`、`search_web`、`get_environment_info` 和 MCP 工具直接运行；提示词告诉模型打开服务器要审批，实际上不问 |
| 智能体打开服务器 | — | 按别名、地址模糊匹配已存服务器并连接；附带的命令会在浮动窗口里另起一次请求，审批执行模式照样要审批；每个窗口 10 分钟内最多 8 次，带命令的最多 3 次 |
| 危险命令拦截 | 只查插件写进终端的命令：`rm -rf /`、`rm -rf /*`、`mkfs`、fork 炸弹、`dd` 写 /dev/sda 等，命中就进入黄色安全锁定 | 同样 5 条规则，改成线性时间匹配，另外拒绝超过 64 KB 的命令；AI 智能体的命令也过这道检查（自动执行模式也一样），命中同样黄色锁定 |
| 停止生成和用量 | — | 没有停止按钮，回复和智能体运行不能中途取消，只能等它结束（最多 15 轮）、超时或出错；不显示 token 用量 |
| 多轮对话 | — | 每条消息单独发送，不带这次对话前面的问答；只有一次智能体运行内部会保留工具调用的往来 |
| 每次请求带什么 | — | 系统提示含角色、工作区和目标主机、模式说明、工具和剧本列表、记忆片段，以及目标终端的全部回滚内容（只读问答不带）；指令中心在只读问答下也带已存主机列表 |
| 本地记忆：索引 | — | 每条对话消息在本机算成 384 维特征哈希向量，不用模型、不联网；存在 `main.db`（SQLCipher 4），删对话时一起删 |
| 本地记忆：发出去什么 | — | 四种模式下，每次请求都取最相似的最多 6 段旧消息（共 4,800 字符以内），替换敏感信息后随提示发给模型服务；当前对话不排除在外 |
| 敏感信息替换：能识别的 | — | IPv4 地址（127.0.0.1、0.0.0.0 除外）、AWS 访问密钥（AKIA…）、PEM 私钥、`Authorization: Bearer/Basic` 后的值、`password`、`secret`、`token`、`api_key` 等键名后 4 位以上的值 |
| 敏感信息替换：认不出的 | — | IPv6、主机名和域名、用户名、邮箱、没有键名的令牌；原生模块也不识别 JWT |
| 统一出口 | — | 所有模型请求（含 Ollama 和 MCP 反向采样）走同一个出口：提示、终端内容、系统提示、历史、工具结果和参数都先替换；替换出错就拒绝发送 |
| 占位符 | — | 格式 `[GETSSH_<32 位十六进制随机数>_<类型>_<n>]`，同一个值用同一个占位符；对照表只在本次请求的内存里；回复先换回真实值，再显示和执行 |
| 换回真实值时的检查 | — | 用 `tree-sitter-bash` 确认换回后命令结构不变；遇到 eval、ssh、sh -c、sudo -s 这类二次求值，以及聊天流式显示时，只换回不含空格、引号和 shell 符号的值；其余占位符原样写进终端 |
| 原生模块不可用时 | — | 改用 JS 规则，换成固定的 `[REDACTED_*]`，换不回来，智能体也用不到这些值；JS 规则另外识别 JWT 和单独的 Bearer 令牌 |
| 替换状态页 | — | "设置 → 海洋守护中心 → 运行详情"显示"原生脱敏""JS 脱敏兜底"或"脱敏失败"，以及本次、今天、累计的替换次数；只存次数，不存原文 |
| 联网搜索 | — | 只在审批执行和自动执行模式下用，默认开启，不需审批；可在输入栏或"网页搜索"设置里关掉；搜索词保留占位符，但模型用 &lt;ACTION&gt; 文本发起的调用（Ollama 的格式）可能带上真实值 |
| 搜索服务 | — | 默认"混合自动切换"：先试公共 SearXNG（列表取自 searx.space），再试 DuckDuckGo、Bing 网页版；也可单选 DuckDuckGo、Bing、Google Custom Search 或 SearXNG（地址可自填）；最多 10 条结果 |
| Google 搜索密钥 | — | API Key 和 Search Engine ID 明文存在界面设置（`localStorage`）里，不在加密库中；密钥放在请求 URL 里发出 |
| MCP 工具 | — | 已连接 MCP 服务器的工具（每个最多 128 个）在两种智能体模式下都能调用，不需审批；参数先换回真实值，远程 HTTP 服务器也一样；输出最多 20 万字符 |
| 对话历史 | — | 按工作区存在该工作区的 SQLCipher 库里，存的是换回真实值后的回复，含思考和命令输出；最多列 2,000 个对话，每页 200；可删单个或"清空全部记录" |
| 模型密钥 | — | 每家一个，存在 `main.db` 的 `app_secrets` 表（SQLCipher 4，再加一层 AES-256-GCM）；只在主进程读取，界面不显示已存密钥；Ollama 不用密钥 |
| 加密备份里的 AI 数据 | — | `.getssh-backup` 带着模型密钥，以及所选工作区的对话历史和记忆向量 |

**内部实现**

| 项目 | 2.0 | 3.0 预览版 |
|---|---|---|
| 各家接口协议 | — | 不用厂商 SDK：OpenAI Responses、Claude Messages、Gemini Interactions（密钥只放请求头）、DeepSeek/智谱/Kimi 用 Chat Completions、MiniMax 用 Anthropic 兼容接口、Qwen 用 DashScope 原生协议 |
| 按模型调整参数 | — | 按服务商和模型名查能力表，决定发不发思考、采样和 `tool_choice` 参数；不认识的模型只发必需字段；被 400/422 拒绝时去掉那个字段重试一次，记下的结果重启后丢失 |
| 重试、超时、并发 | — | 最多重试 3 次，间隔 1/2/4 秒加随机 0.5 秒内；只重试 429、5xx 和网络错误，额度或余额用尽、已输出文字后都不重试；超时 300–900 秒；每家并发 4–50，Ollama 不限 |
| 服务商那边的数据 | — | OpenAI 和 Gemini 请求带 `store:false`；不发用户或会话 ID；不开服务商自带的联网搜索，搜索都走 GETSSH 自己的搜索模块 |
| IPC 来源检查 | — | AI 请求只接受主窗口的顶层页面；模型密钥只从加密库取，不收界面传来的；审批只认发起请求的窗口和那次的随机 UUID |

</details>

<details>
<summary><b>插件、MCP 和进程隔离</b>（48 项）</summary>

**用得到的变化**

| 项目 | 2.0 | 3.0 预览版 |
|---|---|---|
| 插件安全模式的名称和位置 | “设置 → 通用设置 → 插件沙盒安全策略”：安全模式 (禁用所有插件)、严格模式 (最高级别沙盒)、普通模式 (默认/推荐)、开发者模式 (解除沙盒限制) | “设置 → 海洋守护中心 → 后端插件执行策略”：安全模式（禁用后端插件）、隔离模式（兼容严格策略）、隔离模式（兼容普通策略）、开发者模式（完全信任代码） |
| 严格 / 普通模式下插件在哪运行 | 在 GETSSH 主进程里用 Node `vm` 执行（`vm` 不是安全边界）；严格模式只许 `require` path、os，普通模式只禁 fs、child_process、net | 两种隔离模式在代码里没有区别：每个插件一个子进程，macOS 用 Seatbelt，Windows 用 AppContainer；缺少沙箱工具或在 Linux 上就拒绝启动 |
| 插件进程能碰到什么 | 和 GETSSH 是同一个进程；只靠 `require` 名单挡模块，普通模式下仍能用 http、https 直接联网 | 只能读自己的目录（macOS 上还能读系统文件），只能写一个临时目录；不能直接联网，也不能启动子进程 |
| 开发者模式 | 在主进程里直接 `require()`，权限和 GETSSH 一样；切换前弹出警告 | 不变：在主进程里直接 `require()`，权限和 GETSSH 一样；切换前确认，“海洋守护中心”的“待处理事项”会列出它 |
| 安全模式 | 只有以 `--safe-mode` 启动才不加载后端插件（存下的安全模式不管用）；保存插件设置会调用 `reloadPlugin()`，照样在 `vm` 里运行插件代码；只有界面的插件照常加载 | 任何时候都不运行后端插件代码，重新加载时也检查；只有界面的插件照常加载 |
| 默认模式和加载时机 | 默认普通模式；应用一启动就加载插件，不等解锁，而且总按普通模式的规则，存下的安全或严格模式不生效（`--safe-mode` 启动除外） | 默认安全模式，主进程没收到模式时也按安全模式处理；首次解锁后才加载插件 |
| 切换插件模式 | 只有切到安全或开发者模式才验证 Touch ID 或主密码，没设主密码就不验证；切到安全模式要重启，其他模式热重载 | 切到任何非安全模式，都在主进程验证（Touch ID / Windows Hello，否则输入密码），没设密码就不验证；只认主窗口；切换后立即重新加载插件 |
| 可声明的能力 | `lifecycle`、`storage:extended`、`storage:unlimited`、`ssh:read`、`ssh:write`、`host:clipboard`、`net:fetch`；没有文件权限，对话框和通知不用声明 | 不变：还是这组能力；仍没有文件权限，`showOpenDialog` 返回的路径插件自己也读不到；对话框和通知不用声明 |
| 插件写终端（`ssh:write`） | 直接写入，不问您；只用正则拦 `rm -rf /`、`mkfs`、fork 炸弹和 `dd` 写磁盘，命中就触发黄色锁定 | 写之前弹窗：“拒绝写入 / 仅本次允许 / 本次运行始终允许”（开发者模式是“总是允许”），显示命令前 200 个字符（开发者模式 50 个）；超过 64 KiB 拒绝；拦截规则不变 |
| 剪贴板（`host:clipboard`） | 可读写系统剪贴板，每次读取弹出“剪贴板安全提醒” | 同样可读写，读取仍有提醒；GETSSH 复制的秘密还在剪贴板里时，插件读到的是空字符串；写入 ≤1 MiB |
| 插件联网（`net:fetch`） | 只查 DNS 返回的第一个地址，内网段名单很短；请求时重新解析，重定向不再检查；不限大小和时间 | 解析出的每个地址都必须是公网地址，请求直连检查过的 IP；重定向最多 5 次，每次重查；响应 ≤1 MiB，每跳最多 30 秒 |
| 插件弹出的对话框和通知 | 消息框和文件对话框开在当前窗口上，不限数量；通知不限长度 | 每个插件同时只能开一个对话框，而且 GETSSH 窗口可见、没有最小化时才开；通知标题 ≤256 字符、正文 ≤4096 字符 |
| 插件自己的密钥 | 只有 `safeStorageEncrypt`：只能加密不能解密，系统加密不可用时原样返回明文 | 改用 `context.secrets`：加密存进 getssh-store（`plugin/<name>`），各工作区共用，随加密备份导出；每个插件最多 64 条、共 1 MiB；锁定时不能用，卸载时删除 |
| 密码类插件设置 | 和其他设置一样明文存在插件的存储文件里，设置窗口能读回原值 | 按工作区加密存进 `plugin/<name>`；设置表单只知道哪些已保存，拿不到值；2.0 留下的明文在读取时移进加密库 |
| 插件存储 | 每个插件一个不加密的 SQLite 文件，在 `userData/plugin_data/`；声明了扩展存储也只给 5 MiB | 每个工作区一份，在 `~/.getssh/workspaces/<id>/plugins/`，仍不加密；配额按声明生效：5 MiB、500 MiB 或不限 |
| 导入 2.0 插件数据 | — | 首次解锁时导入一次：把 2.0 的 `.db`（连同 `-wal`）复制到主工作区，目标已存在就跳过，单个 ≤64 MiB；2.0 的文件不动 |
| 安装和卸载 | 在“设置 → 插件”里拖入 .zip；卸载后要重启才清掉界面，插件存储保留 | 在“插件中心”点“安装本地 ZIP”或拖入；卸载先停进程，再删插件目录和插件密钥，插件存储保留 |
| 插件市场 | 没有，只能装本地 ZIP | 不变：没有，只能装本地 ZIP |
| 安装前的权限审查 | 只列存储、`ssh:write`、`ssh:read`、`lifecycle`、`host:clipboard`，声明了 `net:fetch` 也不显示；插件名按 HTML 渲染 | “插件权限审查”列出声明的每项能力，不认识的（包括 `net:fetch`）标“未识别的能力，请确认来源。”；并说明后端是否运行要看插件模式 |
| 后端插件接口 | `ssh.write` 是同步的，`ssh.onData` 不能取消订阅；`ctx.net` 总是存在，调用时才查权限 | 去掉 `safeStorageEncrypt`，新增 `secrets`；`ssh.write` 改为异步，`onData` 返回取消订阅的函数；隔离模式下声明了 `net:fetch` 才有 `ctx.net`，不支持 AbortSignal |
| 后端插件的必备条件 | 声明 `lifecycle`；主文件里要有非空的 `deactivate`（按文本检查）；`registerSettings()` 至少 1 项 | 声明 `lifecycle`；导出 `activate()` 和 `deactivate()`；`registerSettings()` 1 到 256 项；8 秒内完成激活；不再做文本检查 |
| 插件 SDK 文档 | 按 `vm` 沙箱写严格 / 普通模式的模块表；说界面插件“完全禁止”联网，代码里没有对应的限制 | 重写为“GETSSH 3.0 Plugin SDK Guide”（中英文）：模式表写明严格等于普通，另有能力表、限额表和从旧 SDK 迁移的对照表 |
| MCP 客户端 | — | 在“设置 → AI 与集成 → MCP 服务”里管理，可选 Stdio 或“HTTP / SSE”，读取工具、资源和提示词；插件模式管不到它；自带一条停用的“MCP Official Documentation” |
| MCP 配置和令牌 | — | 配置在 `~/.getssh/mcp_servers.json`（0600）；界面上不能填环境变量和请求头，写进这个文件后 GETSSH 会移进加密库 `mcp/<id>`；命令或地址在外面被改就丢弃 |
| 本地 MCP 服务能访问什么 | — | 默认读不到用户文件、不能联网；可加“额外读取路径”“读写路径”和“允许网络访问”；`~/.ssh`、`~/.aws`、`~/.getssh` 等凭据目录始终禁止；可以启动子进程 |
| HTTP MCP 服务 | — | 不在沙箱里，也不过滤内网地址，主进程直接请求您填的地址；每次调用一个 JSON POST，不解析 SSE 流，也不处理 `Mcp-Session-Id`；重定向只跟同站的 |
| MCP 工具给 AI 用 | — | 工具注册成 `mcp_<server>_<tool>_<hash>` 交给 AI，在“审批执行”模式下也不逐次确认；提示词和资源在指令中心显示为 `/name` 和 `@name` |
| 反向 AI 采样 | — | 每个服务单独开关（“允许反向 AI 采样”），默认关；开启后每分钟最多 10 次，不逐次询问；不论您选了哪家模型服务，都用 Gemini `gemini-2.5-flash` 和存的 Gemini 密钥 |
| GETSSH 原生 MCP 服务 | — | MCP 页可以复制 Claude Desktop、Cursor 的配置，配置里运行 `getssh --mcp-server`，但这个参数没有接上；服务端代码只返回固定文字 |
| Watchdog 处理卡死 | 5 秒没心跳就冻结锁定，60 秒倒计时后结束并以安全模式重启；倒计时只在没消息的秒数里走，应用恢复也不解除；macOS 提示只有英文 | 改按截止时间：5 秒没心跳就冻结，60 秒后结束并以安全模式重启（开发版不重启）；应用恢复响应就解除并关掉提示；提示有中英文 |
| 以 `--safe-mode` 启动时的 Watchdog | 仍会启动 Watchdog，但不发心跳，所以约每 65 秒就被结束并重启一次 | 不再启动 Watchdog |
| 安全锁定的处理选项 | 任何顶层页面都能发处理指令；主进程不验证身份，选“忽略”就关掉本次运行的 Watchdog | 只认已知窗口；红色锁定不能用“继续执行”或“关闭异常插件”解除；“忽略”只在锁定时可用，要验证 Touch ID 或密码，没设密码就不验证 |

**内部实现**

| 项目 | 2.0 | 3.0 预览版 |
|---|---|---|
| macOS 上的插件沙箱规则 | — | `sandbox-exec`，以 allow default 为底：禁读写主目录、userData、临时目录和 /Volumes，只放开插件目录、应用包和临时 HOME；禁网络、剪贴板和钥匙串服务；只许执行 Electron |
| Windows 上的插件沙箱 | — | 由 `getssh-sandbox.exe` 启动：每次新建不带能力的 AppContainer（不能联网），只授权读插件目录、读写临时 HOME；作业对象限 1 个进程、禁子进程、限制 UI；GETSSH 退出就结束 |
| 插件进程的环境和 Node 权限 | 在 GETSSH 进程里运行，环境变量和文件权限与 GETSSH 相同 | 只继承 PATH、LANG、TZ 等少数变量；HOME、TMPDIR 指向每次新建的临时目录（0700，退出后删除）；Node 带 `--permission` 启动，只许写这个目录 |
| 插件和主进程的通信 | 没有协议，插件直接调用主进程里的对象 | 经子进程 stdin/stdout 传逐行 JSON，只认固定的方法列表；拒绝非法 UTF-8、循环引用和超过 24 层的嵌套；插件的 console 输出转到 stderr，伪造不了消息；违规就结束进程 |
| 通信限额和超时 | 调用不限大小、频率和时间 | 单条消息 ≤2 MiB；激活 8 秒、RPC 和宿主调用 15 秒超时；宿主调用每秒 ≤250 次、同时 ≤32 个；每秒收 ≤500 条、≤16 MiB；SSH 订阅 ≤64 个，转发出错不影响会话 |
| `net:fetch` 拦截的地址 | 只拦 localhost、127.0.0.1、0.0.0.0 这几个名字，以及 10/8、172.16/12、192.168/16、169.254/16、127/8、::1；不查 IPv6 内网、CGNAT、NAT64 | 直接查 DNS（不读 /etc/hosts）；拦 IPv4 私有、回环、链路本地、CGNAT、文档、组播和保留段，IPv6 回环、ULA、链路本地、组播、6to4、文档段，以及映射和 NAT64 里的 IPv4 |
| 停止插件 | 关闭、重载、安全锁定和网络违规时，都在主进程里调用插件自己的 `deactivate()` | 重载、卸载和切换模式时在沙箱里跑 `deactivate()`，超时就结束进程；退出应用、安全锁定或网络违规直接结束进程，撤销监听和界面扩展，不再运行插件代码；退出时也停掉 MCP 服务 |
| 插件身份和路径检查 | 以 `manifest.name` 为身份，只用 `path.resolve` 加前缀检查路径，不比对目录名 | 名称须符合 `[A-Za-z0-9._:-]{1,128}`（不能带 @ 和 /），并和目录名一致；入口文件按 realpath 检查，必须在插件目录里 |
| ZIP 解压和安装预览 | zip 2.4.2：挡住 Zip Slip，但不限文件数和大小，符号链接条目被写成普通文件；源目录由界面传回；预览失败会留下临时目录 | zip 9.0.5：最多 50,000 项、展开后 ≤512 MiB；拒绝符号链接，只写入空的真实目录；源目录由主进程记住；预览失败就删除 |
| 插件页面（iframe） | `getssh-plugin://` 页面放在 `sandbox=allow-scripts` 的 iframe 里，不带 CSP；按消息里自报的 ID 认插件，能占用别的插件的面板；面板、按钮和 RPC 都不限 | 页面可以直接联网，不受插件声明的限制；同样的 iframe，仍不带 CSP（3.0.0-preview.2 起每个响应都带 CSP，页面只能加载本插件的文件，不能直接联网）；HTML ≤4 MiB；按发消息的 iframe 认插件；每个插件 ≤16 个面板、≤8 个侧栏按钮，RPC 同时 ≤32 个、每秒 ≤100 次、≤256 KiB |
| 本地 MCP 服务的沙箱 | — | macOS 用 `sandbox-exec`，规则和插件相近，但可以执行子程序（如 npx）；Windows 用同一个启动器，开网络才给网络能力，最多 64 个进程，不支持 .bat/.cmd；其他平台拒绝 |
| 本地 MCP 服务的启动环境 | — | 只继承 PATH、USER、LANG 等；拒绝 `NODE_OPTIONS`、`LD_PRELOAD`、`DYLD_*` 等注入变量；HOME、TMP、XDG_* 指向新建的临时目录；读、写路径各 ≤64 条，须是已存在的绝对路径 |
| MCP 协议限额 | — | 协议版本 2024-11-05；消息 ≤8 MiB，同时 ≤64 个请求；每秒超过 500 条或 32 MiB 就断开；每个服务 ≤128 个工具；`tools/call` 60 秒超时；工具输出截到 200,000 字符 |
| MCP 里没接好的部分 | — | stdio 握手里声明了 `roots`，但 `roots/list` 请求一律回 -32601；反向采样的“RASP 检查”调用了不存在的 `SecureCenter.checkSecurityRisk`，不起作用 |
| Watchdog 程序和平台 | 独立的 `rust-core/watchdog`，支持 Linux、macOS、Windows；Linux 和 Windows 上每 5 秒比对 `connect`、`open` 的前 8 字节；连接断开会被当成卡死，约 65 秒后结束该进程并以安全模式重启 GETSSH | 改为 `ocean-sentinel` 里的 `watchdog`，只支持 macOS 和 Windows；内存钩子比对只在 Windows 上做；连接断开时自己退出，不结束任何进程 |
| 测试和 CI | 没有插件、沙箱、存储或 Watchdog 的测试，只有手动用的测试插件 | 有插件隔离、网络网关、MCP 沙箱的单元测试和真实沙箱冒烟测试；`security-sandbox.yml` 在 macos-15 arm64、windows-2022 x64 上跑；旧测试插件已删 |

</details>

<details>
<summary><b>系统、安装包、界面和工程</b>（31 项）</summary>

**用得到的变化**

| 项目 | 2.0 | 3.0 预览版 |
|---|---|---|
| 支持的系统 | macOS、Windows、Linux，各有 x64 和 ARM64；没设 macOS 最低版本 | 去掉了 Linux，只剩 macOS 13 及以上和 Windows，各有 x64 和 ARM64；在其他系统上一启动就退出 |
| 安装包和校验值 | DMG、NSIS 安装程序（可选目录，装给所有用户）、Linux 的 AppImage；NSIS 关闭了 CRC 自检；不发布校验值 | 固定 4 个：Intel、Apple Silicon 的 DMG，x64、ARM64 的 `GETSSH-Setup-*.exe`，附 `SHA256SUMS.txt`；其余设置不变，CRC 自检仍关闭 |
| 代码签名和公证 | macOS 完全不签名（`mac.identity: null`），没有公证；Windows 也不签名 | macOS 改为 ad-hoc 签名，仍没有 Apple 开发者签名和公证；Windows 仍不签名 |
| macOS 钥匙串 | 正式版带 `--use-mock-keychain`，safeStorage 不进真实钥匙串，钥匙由公开常量派生 | safeStorage 的钥匙存进真实钥匙串；因为没有开发者签名，每次更新后系统会再要一次钥匙串权限 |
| 自动检查更新 | 启动时和每 12 小时一次，只提示不下载；macOS 查 GitHub 接口，Windows、Linux 走 electron-updater，但发布里没有 `latest.yml` | 不变：启动时和每 12 小时，只提示；发布里仍没有 `latest.yml`，Windows 的后台检查收不到新版（3.0.0-preview.2 起改成和 macOS 一样查 GitHub 接口） |
| 手动检查更新 | "设置 → 关于"里的"检查更新"在各系统上都查 GitHub 接口 | 不变：仍查 GitHub 接口，Windows 上也能查到新版 |
| 版本号比较 | 只比 x.y.z，忽略预发布标记 | 忽略开头的 `v` 和 `_build` 标记；预发布排在正式版前（`3.0.0-preview` &lt; `3.0.0`） |
| 统计和遥测 | 没有统计、崩溃上报或遥测 | 不变：仍没有统计、崩溃上报或遥测 |
| 什么时候联网 | 自己联网的只有更新检查；其余只在您操作时：连 SSH 主机和代理、点"关于"里的链接 | 新增：用 AI 时访问您配置的模型服务；AI 联网搜索（默认开启）发往 SearXNG、DuckDuckGo、Bing 或 Google；后端插件只能经 GETSSH 访问公网地址；插件页面可以直接联网（3.0.0-preview.2 起不能） |
| 界面布局 | 侧栏、标签栏、分屏窗格和空白页；设置是一个浮动窗口 | 加了工作区栏、状态栏和"主页"；设置、AI 中心、插件中心、工作区中心都在窗格里打开，一个窗格出错不影响其他窗格 |
| 窗口 | 一个窗口，1024×768，可调大小；Windows、Linux 用系统标题栏；"Tear Off (Native Window)"按钮只是新开一个标签 | 主窗口按屏幕可用区域打开，不能调大小，可以全屏；Windows 上无边框，用系统的标题按钮；拆出的会话是可调大小的独立窗口 |
| 设置的分页 | 浮动窗口里 8 页：外观、终端、网络与连接、通用设置、安全中心、审计日志、插件、关于 GETSSH | 窗格里 8 页，分 3 组：通用、外观、终端、连接与传输、AI 与集成、海洋守护中心、数据与日志、关于 |
| 设置项的位置 | 终端配色和"终端防瞎眼"在"外观"；插件列表、配置导出导入都在设置里 | 终端配色和"终端防瞎眼"移到"终端"；插件在"插件中心"，导出和隔离规则在"工作区中心" |
| 主题和强调色 | 跟随系统、浅色、深色；4 种强调色加自定义，默认"赛博紫" | 主题不变；单色 5 种（新增 `#176f60`）加自定义；新增 5 组"双轨拼色"，默认就是"电光蓝 & 机甲灰" |
| 毛玻璃和窗口材质 | 毛玻璃只在深色模式能开，不透明度 30–100%；macOS 用 vibrancy，Windows、Linux 不透明 | 浅色、深色都能开，系统要求减少透明度时自动关，不透明度 25–100%；Windows 11 用 Mica，Windows 10 1809 起用 Acrylic |
| 终端配色 | 默认加 Dracula、Nord、Gruvbox、Tokyo Night、Catppuccin、Monokai、Solarized，可导入 `.json`、删除 | 不变：同样 7 套，可导入、删除 |
| 界面语言 | 英文和简体中文，默认英文；选项在"外观" | 仍是这两种，默认英文；选项移到"通用"；英文缺 132 条文案，约 16 处显示中文，3 个侧栏提示显示键名 |
| 快捷键 | 指令中心：⌥/Alt + Space、Ctrl + Space、⌘/Ctrl + K，在终端里也照样触发，抢走 shell 的 Ctrl + K 和 Ctrl + Space | 加了 Ctrl + Shift + K；在终端里 Ctrl + K、Ctrl + Space 留给 shell；显示/隐藏窗口的全局快捷键仍是 Control + 反引号 |
| 无障碍 | 整个界面只有 8 行 aria 属性；没有对话框语义和焦点样式，不理会系统的减少动态效果和透明度 | 约 165 行 aria 属性，弹窗有 `role="dialog"`，部分锁定键盘焦点，开关用 `role="switch"`；遵守减少动态效果和透明度；仍不支持系统的高对比度模式 |
| "关于"页面 | 版本写死为 `2.0.0-R7K4S`；平台可以显示 Linux；3 个法律链接：服务条款、隐私政策、第三方开源许可 | 标题和版本读自 `package.json`："GETSSH 3.0 Preview"、"FUSION · 预览版计划"；平台只有 macOS、Windows；新增"字体许可（MiSans）"链接 |
| 第三方许可声明 | —（打包时还删掉了依赖自带的 LICENSE 文件） | 打包时生成 `THIRD_PARTY_NOTICES.txt`，列出前端、`app.asar`、Rust 依赖和字体的许可，缺一项就失败；macOS 另附 Electron、Chromium 许可 |

**内部实现**

| 项目 | 2.0 | 3.0 预览版 |
|---|---|---|
| Electron 和前端工具链 | Electron 42.3.0（`^42.3.0`）、React 19.2.6、Vite 8.0.14、TypeScript 6.0.3；应用在仓库根目录 | Electron 44.5.1（固定版本，3.0.0-preview.2 起 44.10.0）、React 19.3.0、Vite 8.3.3、TypeScript 7.0.2；应用移到 `apps/getssh-client`，pnpm 固定 11.2.2 |
| 打进安装包的 npm 依赖 | 6 个：electron-updater、framer-motion、fuse.js、immer、node-pty、ssh2 | 只剩 electron-updater、node-pty、ssh2，其余由 Vite 打包；node-pty 打补丁，EAGAIN 重试最长退避 250 ms；js-yaml 等 4 个包按安全公告锁版本 |
| Rust 原生模块 | 6 个 N-API 模块；`nexus-core` 依赖 ssh2 crate 和内置的 OpenSSL | 9 个：`tidal-engine` 取代 `nexus-core`，不再带 OpenSSL；新增 `getssh-store`、`ocean-sentinel`、`audit-stream` |
| 界面读取剪贴板 | 没有限制，Electron 默认允许 | 主进程拒绝界面的 `clipboard-read` 权限 |
| 界面的 CSP | `connect-src` 只放行本机和 `api.github.com` | `connect-src` 另加 OpenAI、Gemini、Anthropic 和 Azure OpenAI 的地址 |
| 发布流程 | 6 个任务，Mac 的两种架构都在 macos-latest 上打包；`pnpm install` 不锁版本；不做类型检查和测试；整个流程都有仓库写权限 | 4 个任务，各在同架构的机器上打包；`--frozen-lockfile`、`tsc -b`；只有最后的发布任务能写，汇总成一个草稿并附 `SHA256SUMS.txt` |
| 安装包检查 | — | `check-package.cjs` 核对 `app.asar` 内容和每个原生文件的架构；再用隔离的用户目录启动一次打好的应用，试 PTY、ssh2 握手、Rust 模块和加密存储 |
| 安全测试 CI | —（只有 `release.yml`） | `security-sandbox.yml`：PR 和推送时在 macOS arm64、Windows x64 上测插件和 MCP 隔离、网络网关、Sentinel、密钥库端到端 |
| 依赖审计 | — | 每周、推送和 PR 时跑 `pnpm audit`、`cargo audit`；OpenSSF Scorecard；Dependabot 只管 cargo 和 Actions，不管 npm |
| 自动测试 | —（有 `test` 脚本，但没有任何测试文件） | Vitest：91 个测试文件、1,317 个测试；Rust：289 个测试；存储层另有 50 个测试和 293 步一致性检查；CI 上跑安全相关的测试和打包检查 |

</details>

## 从源码构建

需要：
- Node.js 24；
- pnpm 11.2.2（`corepack enable` 会按 `packageManager` 字段装好）；
- Rust stable（用 `rustup` 安装）；
- macOS 13 及以上：Xcode 命令行工具，存储模块里有一段 Swift 代码要编译；
- Windows 10 及以上：Python 3，以及 Visual Studio 2022 生成工具，选"使用 C++ 的桌面开发"，再加上"MSVC Spectre 缓解库"组件（ARM64 电脑还要装 ARM64 生成工具）。装依赖时 node-gyp 要重新编译 node-pty。

```bash
git clone https://github.com/JiangchenShen/GETSSH.git
cd GETSSH
pnpm install --frozen-lockfile

# Rust 原生模块。按本机填 aarch64-apple-darwin、x86_64-apple-darwin、
# x86_64-pc-windows-msvc 或 aarch64-pc-windows-msvc
RUST_TARGET=aarch64-apple-darwin node scripts/build-native.js
pnpm --filter getssh build:native-tools   # watchdog，Windows 上还有 getssh-sandbox

pnpm dev
```

上面是 bash 的写法。Windows 的 PowerShell 里这样设环境变量：`$env:RUST_TARGET='x86_64-pc-windows-msvc'; node scripts/build-native.js`。

**注意**：开发版用的是您真实的数据目录 `~/.getssh`。只改界面时，可以用 `GETSSH_FAKE_STORE=1 pnpm dev`（PowerShell：`$env:GETSSH_FAKE_STORE='1'; pnpm dev`）：加密存储只放在内存里，但 `~/.getssh` 下的 `app-config.json`、插件数据和 MCP 设置仍会写入。

测试：

```bash
pnpm --filter getssh test                        # 应用的单元测试（vitest）
cargo test --workspace --exclude ocean-sentinel  # Rust 模块
```

在 Windows 上，请在 cargo test 后面加上 `-- --skip made_up_tpm_key_names_are_lost_keys`：这个测试会把改过的数据交给真实的 TPM，`scripts/windows-verify.ps1` 默认也跳过它。

`apps/getssh-client/package.json` 里还有插件隔离、MCP 沙箱、加密存储端到端等专项测试，它们要用编译好的原生模块。

安装包由 [`.github/workflows/release.yml`](.github/workflows/release.yml) 打出：
- 4 种系统和架构，各在对应的机器上打包，原生模块不交叉编译；
- 打包后检查每个原生文件的架构，再启动一次打好的应用；
- 推 `v*` 标签时，生成一个草稿版本。

## 目录

| 位置 | 内容 |
|---|---|
| `apps/getssh-client/electron` | 主进程和 preload：连接、存储接口、插件和 MCP 的进程隔离 |
| `apps/getssh-client/src` | 界面（React） |
| `rust-core/getssh-store` | 数据层：SQLCipher 加密库、服务器和私钥、加密备份 |
| `rust-core/getssh-keystore` | 钥匙层级、主密码、恢复码和设备密钥，编译进 getssh-store |
| `rust-core/ocean-sentinel` | 敏感信息替换、Watchdog，以及 Windows 上的沙箱启动器 |
| `rust-core/` 下的其他模块 | 插件存储（getssh-kv）、系统监控（getssh-sysprobe）、插件解压（getssh-unarchive）、2.x 的加密格式（getssh-vault）、SFTP 传输（sftp-stream）、布局（tidal-engine）、审计日志（audit-stream） |
| `docs` | 设计文档，大多是中文。`GETSSH_STORE_DESIGN_CN.md` 讲数据层，`PLUGIN_SDK_INTERNAL_CN.md` 讲插件接口 |

## 许可

Copyright © 2026 Jiangchen Shen。以 [Apache License 2.0](LICENSE) 授权。

安装包里附带 `THIRD_PARTY_NOTICES.txt`，列出用到的第三方软件和各自的许可，说明见 [docs/legal/THIRD_PARTY_LICENSES.md](docs/legal/THIRD_PARTY_LICENSES.md)。MiSans 字体的许可协议原文在[官网](https://getssh.realmcloud.net/zh/legal/licenses#misans)。
