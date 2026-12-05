# GETSSH 3.0 MCP 双向能力规格与架构设计

> **状态**：已定稿待排期（基于 `v3-next` 提交 `2c74d51`）  
> **协议范围**：Anthropic Model Context Protocol（兼容 `2024-11-05` 主体与 `annotations` / `list_changed` 约定）  
> **关联文档**：[GETSSH_TEAM_CN.md](file:///Volumes/Developer/GETSSH/docs/GETSSH_TEAM_CN.md) · [GETSSH_STORE_DESIGN_CN.md](file:///Volumes/Developer/GETSSH/docs/GETSSH_STORE_DESIGN_CN.md) · [GETSSH_COPY_STYLE_CN.md](file:///Volumes/Developer/GETSSH/docs/GETSSH_COPY_STYLE_CN.md) · [GETSSH_UI_DESIGN_SYSTEM.md](file:///Volumes/Developer/GETSSH/docs/GETSSH_UI_DESIGN_SYSTEM.md)

---

## 0. 已拍板的核心决策

| 决策项 | 本期定案（v3.0 首版 · P0） | 后续演进（二期 · P1/P2） | 决策原因 |
|---|---|---|---|
| **对外传输方式** | **轻量无状态 Stdio Bridge + 本机私有 IPC Socket / Named Pipe**（macOS `0700` 目录 / `0600` Socket；Windows 当前用户 SID DACL Named Pipe + 握手 Token） | `127.0.0.1` Streamable HTTP（需校验 `Host`、`Origin` 与 Bearer Token） | 兼容 Claude Code、Codex CLI、Cursor、Antigravity IDE 与 Claude Desktop；零 TCP 端口暴露，避免网页 DNS Rebinding 攻击面 |
| **宿主运行形态** | **已运行的 GETSSH 桌面主进程承载核心能力**；外部启动的 CLI / `--mcp-server` 仅作转发桥 | — | 活跃 SSH 会话（`connectionManager.sessions`）、本地 PTY、输出环形缓冲（`SessionOutputBuffer`）和解锁后的 `getssh-store` 只存在于主进程内存 |
| **权限与审批档位** | 默认 **`off`（关闭）**；开启后提供 **`readonly`（只读观测）** 与 **`approve`（协作审批，默认推荐）** 两档；**不设外部 Agent 免确认全自动执行档位** | 按需评估单个非敏感测试会话的限时（10 分钟）免重复确认租约 | 外部 Agent 运行在不受 GETSSH 控制的第三方上下文中，高危写操作与会话创建必须经桌面弹窗人工点头 |
| **单会话隔离授权** | 默认采用**单会话显式授权（Opt-in）**；仅用户在标签栏勾选“允许外部 MCP 访问”的终端可被读取或执行命令 | 按工作区预置允许列表（排除高敏工作区） | 防止用户同时连着测试容器与线上主库时被外部 Agent 跨会话误读或误操作 |
| **SFTP 开放范围** | 仅开放**只读 SFTP 工具**（`getssh_sftp_list`、`getssh_sftp_read`）；文本限 `<= 512 KiB`，拒绝二进制与敏感路径，遵守工作区 `disableSftp` | `getssh_sftp_write`（带桌面端 Diff 预览确认框） | 写远端文件需人工对照完整差异后确认，首版写操作先走审批下的 `getssh_exec_command` |
| **凭据与出口脱敏** | 凭据不出主进程（`savedConnection` 内存取用）；所有外发终端输出与 SFTP 文本默认过 `OceanSentinel.sanitize()`；执行命令过 `SecureCenter.auditPluginCommand()` 并写 `audit_logs` | — | 外部 Agent 会将工具返回值送入第三方模型，终端打印过的私钥、JWT、Token 必须在出口清理 |

---

## 1. 代码现状与差距盘点

基于对 `apps/getssh-client` 当前代码的核查，MCP 客户端隔离框架已经落地，但“对外暴露”仍为占位代码，内部消费也存在两处断链：

| 方向 | 模块 / 文件 | 当前状态 | 具体问题说明 |
|---|---|---|---|
| 对外（Server） | [McpTab.tsx](file:///Volumes/Developer/GETSSH/apps/getssh-client/src/components/ai-center/McpTab.tsx#L151-L168) / [index.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/index.ts#L1-L255) / [vite.config.mts](file:///Volumes/Developer/GETSSH/apps/getssh-client/vite.config.mts#L50-L55) | 未接通 | 界面给出 `getssh --mcp-server` 配置片段，但主程序不识别 `--mcp-server`，`vite.config.mts` 也未构建 [mcpCliEntry.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/services/mcp/server/mcpCliEntry.ts)，系统 `PATH` 默认没有 `getssh` |
| 对外（Server） | [GetSshMcpServer.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/services/mcp/server/GetSshMcpServer.ts#L265-L356) | 占位 / 2.0 残留 | `getssh_exec_command`、`getssh_read_terminal`、`getssh_trigger_runbook`、`getssh://audit/latest` 均返回写死字符串；`getssh_list_sessions` 与 `getssh://sessions` 仍在读废弃的 `~/.getssh/profiles.json`，未接通 `getssh-store` |
| 对外（Server） | 增量缓冲与 SFTP 工具 | 缺失 | 未接入 [SessionOutputBuffer.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/services/SessionOutputBuffer.ts) 的 `readScrollback`；`getssh_sftp_*` 未实现 |
| 对内（Client） | [McpProcessSandbox.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/services/mcp/McpProcessSandbox.ts) / [McpProtocolPolicy.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/services/mcp/McpProtocolPolicy.ts) / [McpClient.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/services/mcp/McpClient.ts) | 已实现 | 已覆盖 macOS Seatbelt / Windows AppContainer 沙箱、消息体积/频率上限、工具名散列防冲突与 HTTP 重定向防泄密 |
| 对内（Client） | [McpSamplingBridge.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/services/mcp/McpSamplingBridge.ts#L44-L128) | 存在断链 | `setAiConfigProvider` 无调用方，写死回落 `gemini` / `gemini-2.5-flash`；调用了 [SecureCenter.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/security/SecureCenter.ts) 中不存在的 `checkSecurityRisk`；直调 `streamLLM` 绕过统一适配器与出口脱敏 |
| 对内（Client） | [McpManager.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/services/mcp/McpManager.ts) / [CommandCenter.tsx](file:///Volumes/Developer/GETSSH/apps/getssh-client/src/components/CommandCenter.tsx#L195-L244) | 基础可用 | `McpManager` 未订阅 `tools/list_changed` 等刷新通知；`CommandCenter` 选中 Prompt / Resource 后不经过参数弹窗或预览即直接发送 |

---

## 2. 系统架构与运行时设计

### 2.1 整体架构图

```mermaid
flowchart LR
    Ext["外部 AI 客户端 (Claude Code / Codex / Cursor)"]
    Bridge["无状态 Stdio Bridge (mcp-bridge.js / --mcp-server)"]
    Pipe["本机私有通道 (Unix Socket 0600 或 Win Named Pipe SID)"]

    subgraph Main["GETSSH 运行中桌面主进程"]
        Gateway["ExternalMcpGateway (开关 权限模式 Token 校验 限流)"]
        Server["GetSshMcpServer (Tools / Resources / Prompts 路由)"]
        Runner["SessionCommandRunner (共享命令写入与输出采集)"]
        Approval["桌面人工审批队列 (随机 approvalId + 主窗口顶层 frame)"]
        Sentinel["OceanSentinel.sanitize (出口脱敏与统计计数)"]
        Audit["SecureCenter + DatabaseManager.logAudit"]
        Store["getssh-store / savedConnection (仅主进程读取密钥)"]
        Runtime["sshHandler / ptyHandler / SessionOutputBuffer / sftpHandler"]
    end

    Ext -->|"JSON-RPC 2.0 (stdin/stdout)"| Bridge
    Bridge -->|"长度分帧 JSON + Hello Token"| Pipe
    Pipe --> Gateway
    Gateway --> Server
    Server --> Approval
    Server --> Store
    Server --> Runner
    Server --> Runtime
    Runner --> Runtime
    Runtime -->|"原始终端输出与文件文本"| Sentinel
    Sentinel -->|"脱敏后结果"| Gateway
    Gateway --> Audit
```

### 2.2 本机私有 IPC 通道与握手协议

1. **Socket / Pipe 路径约定**（使用应用运行时目录，避免放在可被同机其他进程误删的公开路径）：
   - **macOS**：`<userData>/run/mcp.sock`（`run` 目录创建为 `0700`，Socket 创建后立即 `chmodSync(..., 0o600)`；若路径超过 Unix `sun_path` 长度限制，回退至 `os.tmpdir()` 下按 uid 命名的 `0700` 专用子目录 `<tmp>/getssh-mcp-<uid>/mcp.sock`）。
   - **Windows**：Named Pipe `\\.\pipe\getssh-mcp-<sha256(userSid + userData).slice(0, 16)>`；服务端创建时限定当前用户 SID 访问控制列表（拒绝其他本机账户读写）。
2. **握手 Token 与生命周期检查**：
   - 启用外部 MCP 时，在主进程内存与 `getssh-store` 应用秘钥（`mcp/external_token`）中保存 32 字节随机 Hex Token；支持在设置页随时重置。
   - **连接帧格式**：换行分隔 JSON（与当前 [McpClient.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/services/mcp/McpClient.ts) 一致，单条上限 8 MiB）。Bridge 连上 Socket 后先发送：
     ```json
     {
       "type": "getssh_bridge_hello",
       "version": 1,
       "token": "<GETSSH_MCP_TOKEN>",
       "clientPid": 12345,
       "clientHint": "claude-code"
     }
     ```
   - 注意：Stdio Bridge 由外部 AI 客户端直接拉起时，应尽量零额外手动配 env：
     - **方案优先级 1**：由 `McpTab.tsx` 生成带 `--mcp-server --token <token>`（或写进仅当前用户 `0600` 可读的 `<userData>/run/mcp-bridge.json` 由 Bridge 自动读取，再在 `mcp_servers` 界面提示 Token 适用范围）的启动配置。**采用 `<userData>/run/mcp-bridge.json`（权限 `0600`，仅含当前 Socket 路径与最新有效 Token，关闭外部 MCP 时立即删除，重置 Token 时覆写）**——这样用户复制到 Codex / Claude Desktop / Cursor 的配置里不需要明文夹带长期密码，重生成 Token 后桥接自动失效或需刷新。
3. **异常状态响应**：
   - 主进程未运行或 Socket 不存在：Bridge 不擅自拉起桌面窗口或读取数据库；收到 `tools/list` 时可正常运行并返回空列表或明确提示，收到 `tools/call` 时返回 `isError: true`：`GETSSH desktop app is not running or external MCP access is disabled.`。
   - 桌面处于锁屏状态（`appLock.isReady() === false`）：Gateway 立即拒绝工具与资源访问，返回明确错误：`GETSSH is locked. Unlock the desktop window first.`。

### 2.3 CLI 桥接入口打包与启动分流

为了避免外部 AI 客户端拉起 `GETSSH.app/Contents/MacOS/GETSSH` 时弹出多余 Dock 图标、与 Chromium 争抢单实例锁或报错崩溃：

1. 在 [vite.config.mts](file:///Volumes/Developer/GETSSH/apps/getssh-client/vite.config.mts#L50-L55) 的主进程构建条目增加：
   ```ts
   'mcp-bridge': 'electron/main/services/mcp/server/mcpCliEntry.ts',
   ```
   输出产物为 `dist-electron/main/mcp-bridge.js`（纯 Node CJS 模块，**不引入 `electron` GUI API**）。
2. 在 [electron/main/index.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/index.ts#L1-L26) 最顶部保留兜底兼容：若命令行包含 `--mcp-server`，在执行 `protocol.registerSchemesAsPrivileged` 与 Electron 开关之前直接短路进入 `mcpCliEntry` 并挂接 stdin/stdout，不初始化窗口。
3. 外部客户端配置中（见第 5 节），优先使用带有 Electron 捆绑 Node 模式的路径：
   - **macOS**：`command: "/Applications/GETSSH.app/Contents/MacOS/GETSSH"`, `args: [".../dist-electron/main/mcp-bridge.js"]`, `env: { "ELECTRON_RUN_AS_NODE": "1" }`（或直接 `--mcp-server`，具体以主进程包内解析逻辑为准）。这样用户无需额外安装系统 Node.js 也能跑通。
   - **Windows**：`command: "<installDir>\\GETSSH.exe"`, `args: ["<resources>\\app.asar.unpacked\\dist-electron\\main\\mcp-bridge.js"]`（或配合 `--mcp-server` 与 `ELECTRON_RUN_AS_NODE=1`）。

### 2.4 核心调用与审批脱敏时序图

```mermaid
sequenceDiagram
    participant Ext as "外部 Agent"
    participant Br as "Stdio Bridge"
    participant Gw as "ExternalMcpGateway"
    participant Sec as "SecureCenter 与主窗口审批"
    participant Sess as "SessionCommandRunner / SSH"
    participant OS as "OceanSentinel"

    Ext->>Br: "tools/call getssh_exec_command"
    Br->>Gw: "Socket 转发请求 (附带 hello 校验)"
    Gw->>Gw: "检查开关、appLock.isReady()、模式与会话授权"
    alt "开关关闭 / 锁屏 / 只读模式 / 会话未授权"
        Gw-->>Ext: "返回结构化拒错"
    end
    Gw->>Sec: "auditPluginCommand(command)"
    alt "命中高危命令规则 (如 rm -rf /)"
        Sec->>Sec: "记录 audit_logs (blocked)"
        Gw-->>Ext: "isError: true (被安全策略拦截)"
    end
    Gw->>Sec: "派发外源 MCP 审批卡片到主窗口顶层 frame"
    Sec-->>Gw: "用户允许 / 拒绝 / 超时"
    Gw->>Sess: "写入命令并监听输出直到 settle 或超时"
    Sess-->>Gw: "返回原始文本与结束状态"
    Gw->>OS: "OceanSentinel.sanitize(output)"
    OS-->>Gw: "脱敏后文本 + hits 计数"
    Gw->>Sec: "记录 audit_logs (approved/completed)"
    Gw-->>Ext: "返回 JSON + 文本摘要"
```

---

## 3. 对外 MCP 接口契约

协议版本优先宣告兼容 `2024-11-05`；能力声明 `capabilities: { tools: { listChanged: true }, resources: { listChanged: true }, prompts: {} }`。权限模式下发后，主进程模式切换（如从 `readonly` 切到 `approve`）会主动发送 `notifications/tools/list_changed`。

### 3.1 只读观测 Tools（`readonly` 与 `approve` 模式可用）

#### 1) `getssh_list_workspaces`
- **Annotations**：`readOnlyHint: true, destructiveHint: false, idempotentHint: true`
- **入参**：`{}`
- **出参**：`{ workspaces: Array<{ id: string; name: string; isMain: boolean; state: 'open' | 'locked'; disableSftp: boolean }> }`
- **数据源**：`DatabaseManager.getWorkspaces()`。

#### 2) `getssh_list_hosts`
- **Annotations**：`readOnlyHint: true, destructiveHint: false, idempotentHint: true`
- **入参**：`{ workspaceId?: string, query?: string, limit?: number }`（`limit` 默认 50，最大 100；未传 `workspaceId` 时遍历已解锁工作区）
- **出参**：
  ```json
  {
    "hosts": [
      {
        "profileId": "string",
        "workspaceId": "string",
        "alias": "string",
        "host": "string",
        "port": 22,
        "username": "string",
        "protocol": "ssh | local | telnet",
        "group": "string | null",
        "osType": "string | null",
        "activeSessionIds": ["string"]
      }
    ]
  }
  ```
- **安全约束**：禁止返回 `password`、`passphrase`、`privateKey`、`privateKeyPath`、`keyId`、`postConnectScript` 等可能含秘密的配置。

#### 3) `getssh_list_active_sessions`
- **Annotations**：`readOnlyHint: true, destructiveHint: false, idempotentHint: true`
- **入参**：`{ includeUnauthorized?: boolean }`（默认 `true`，便于外部 Agent 得知会话存在但未授权，提示用户去终端标签勾选）
- **出参**：
  ```json
  {
    "sessions": [
      {
        "sessionId": "uuid",
        "alias": "string",
        "host": "string",
        "port": 22,
        "protocol": "ssh | local | telnet",
        "workspaceId": "string",
        "connectedAt": "string",
        "mcpAuthorized": true,
        "bufferEndOffset": 48210
      }
    ]
  }
  ```

#### 4) `getssh_read_terminal`
- **Annotations**：`readOnlyHint: true, destructiveHint: false, idempotentHint: true`
- **入参**：
  - `sessionId: string`（必填；必须已授权 `mcpAuthorized === true`）
  - `fromOffset?: number`（可选；传入上次返回的 `endOffset` 即增量读取新输出）
  - `maxLines?: number`（可选，默认 `120`，区间 `[1, 1000]`；未传 `fromOffset` 时截取末尾 `maxLines` 行）
  - `stripAnsi?: boolean`（可选，默认 `true`）
- **出参**：`{ sessionId, text, startOffset, endOffset, reset, truncated, redactedCount }`
- **逻辑说明**：读取 `SessionOutputBuffer.readScrollback(sessionId, fromOffset)` -> 按 `maxLines` 裁剪与 `<= 64 KiB` 字符封顶 -> 可选清理 ANSI 转义序列 -> 默认经 `OceanSentinel.sanitize()` 脱敏。

#### 5) `getssh_sftp_list`
- **Annotations**：`readOnlyHint: true, destructiveHint: false, idempotentHint: true`
- **入参**：`{ sessionId: string, remotePath: string }`
- **安全校验**：会话需已授权且为支持 SFTP 的 SSH 会话；检查目标工作区 `isolationRules.disableSftp !== true`；路径经 `normalizeRemotePath()` 检查；底层复用 `listDirectoryBounded()`（单次最多 10,000 项 / 20 秒，返回 `entries` 与 `truncated`）。

#### 6) `getssh_sftp_read`
- **Annotations**：`readOnlyHint: true, destructiveHint: false, idempotentHint: true`
- **入参**：`{ sessionId: string, remotePath: string, maxBytes?: number, offsetLine?: number, maxLines?: number }`
- **安全校验**：
  - 校验 `mcpAuthorized`、`disableSftp`、`normalizeRemotePath()`；
  - 默认拒绝匹配高危凭据文件名模式（`id_rsa*`、`id_ed25519*`、`*.pem`、`*.key`、`*.p12`、`*.pfx`、`authorized_keys`、`shadow`、`.env` / `.env.*` 等），明确提示用户“出于安全限制，请直接在 GETSSH 内核对”；
  - 单次读取上限强制不超过 **512 KiB**（`524,288` 字节）；检查前 8 KiB 若含 `0x00` 字节则按二进制文件拒绝；
  - 返回文本经过 `OceanSentinel.sanitize()` 脱敏。

#### 7) `getssh_list_runbooks`
- **Annotations**：`readOnlyHint: true, destructiveHint: false, idempotentHint: true`
- **入参**：`{ workspaceId?: string }`
- **出参**：`[{ id, title, riskLevel, script }]`（从 `DatabaseManager.getRunbooks()` 读取；`script` 通过 `OceanSentinel.sanitize()` 后展示）。

### 3.2 受控执行 Tools（仅 `approve` 模式可用；`readonly` 模式下不可见且拒调）

#### 8) `getssh_open_session`
- **Annotations**：`readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true`
- **入参**：`{ profileId: string, workspaceId?: string }`
- **行为与安全**：
  1. 不接受外部传入的任意 `host`、`password`、`privateKey`；仅允许打开工作区中已保存的 `profileId`（或内置 `local` shell）；
  2. 在 GETSSH 桌面端弹出确认卡片：「外部客户端 `<clientName>` 请求打开主机 `<alias> (<host>)`」；
  3. 批准后主进程通过 `savedConnection({ profileId, workspaceId })` 取用密钥，走完整 Host Key 指纹检查弹窗，通过主窗口/状态服务打开对应标签，**默认将该会话标记为 `mcpAuthorized = true`**，返回 `{ sessionId, alias, host, protocol }`；
  4. 受 10 分钟连接预算限流保护（默认最多 8 次）。

#### 9) `getssh_exec_command`
- **Annotations**：`readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true`
- **入参**：`{ sessionId: string, command: string, timeoutMs?: number }`（`command` 限制 `<= 16 KiB`、禁空字节；`timeoutMs` 默认 `15000`，区间 `[1000, 60000]`）
- **架构重构要点**：把当前耦合在 [ExecuteTerminalTool.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/services/agent/tools/ExecuteTerminalTool.ts) 中的 `collectOutput` / `detectInteractivePrompt` 逻辑抽成共享服务 `SessionCommandRunner`（不向 AI 对话框输出 markdown 代码块），供内置 Agent 与外源 MCP 共用：
  1. 校验 `mcpAuthorized === true`；
  2. 先过 `SecureCenter.auditPluginCommand(command)`（拦截 `rm -rf /`、`dd of=/dev/sda|hda|nvme`、`mkfs` 等高危指令并写审计）；
  3. **桌面主窗口逐条弹窗审批**（展示来源客户端、会话主机、完整命令）；
  4. 写入命令并在终端正常回显（用户可见全过程）；等待输出静默 `800ms` 或最长 `timeoutMs`，若命中 `password:`、`[sudo]`、`(yes/no)` 等交互提示词立即中止等待并标记；
  5. 返回结构化结果：`{ status: 'completed' | 'timeout' | 'interactive_prompt' | 'rejected' | 'blocked', sessionId, command, output, interactivePrompt?, redactedCount, truncated }`，其中 `output` 经 ANSI 清理与 `OceanSentinel.sanitize()` 处理。

#### 10) `getssh_trigger_runbook`
- **Annotations**：`readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true`
- **入参**：`{ runbookId: string, sessionId: string, workspaceId?: string }`
- **行为**：从 `DatabaseManager.getRunbooks()` 读取脚本全文后，向桌面弹窗展示 `Runbook` 标题、`riskLevel` 与完整脚本预览；用户批准后交由 `SessionCommandRunner` 执行并返回结构化结果。

### 3.3 Resources 与 Prompts

| 类型 | URI / Name | 数据来源与说明 |
|---|---|---|
| **Resource** | `getssh://sessions` | 返回已解锁工作区脱敏主机 + 活跃会话 JSON（替换 2.0 时代的 `profiles.json` 读取） |
| **Resource** | `getssh://session/{sessionId}/buffer` | 返回指定已授权会话末尾 200 行经过 `OceanSentinel.sanitize()` 的终端文本（并在 `resources/list` 动态列出当前授权会话） |
| **Resource** | `getssh://audit/latest` | 读取当前工作区真实 `DatabaseManager.getAuditLogs(workspaceId, 50)` JSON |
| **Prompt** | `getssh-harden-ssh` | 引导外部 Agent 先用 `getssh_list_active_sessions` / `getssh_read_terminal` 只读检查 `/etc/ssh/sshd_config`，再按步骤提请 `approve` 执行检查 |
| **Prompt** | `getssh-diagnose-network` | 引导外部 Agent 依序申请只读诊断命令并汇总结果 |

---

## 4. 对内 MCP Client 修复规格（P1）

在落地对外能力的同时，修正当前内部消费外部 MCP Server 的两处已知问题：

1. **修复 [McpSamplingBridge.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/services/mcp/McpSamplingBridge.ts)**：
   - **接入当前 AI 配置**：在主进程保存/更新活跃 AI 配置时（或通过配置状态同步模块）调用 `mcpSamplingBridge.setAiConfigProvider(...)`，从受保护的 `appSecrets`（`getAiApiKey(provider)`） 读取当前服务商密钥与用户所选模型/端点，不再回落写死的 `gemini-2.5-flash`。
   - **经过统一脱敏与适配器网关**：将 `streamLLM` 替换为 `streamTurnLLM`（经过 `LlmGateway` 的 `OceanSentinel` 最终出口脱敏与八家模型专用适配器）；移除对不存在方法 `SecureCenter.checkSecurityRisk` 的调用。
   - **明确提示与限流**：保留 `MAX_MCP_SAMPLING_REQUESTS_PER_MINUTE = 10`；在设置文案与事件通知中明确标明触发了外部服务反向采样及所用服务商，并写入 `audit_logs`。
2. **补齐 [McpManager.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/services/mcp/McpManager.ts) 通知订阅**：
   - 监听 `McpClient` 发出的 `notification` 事件：收到 `notifications/tools/list_changed` 时重新 `fetchTools()` 并原子更新 `ToolRegistry`；收到 `resources/list_changed` 与 `prompts/list_changed` 时同步刷新缓存并通知主窗口界面。
3. **优化前端 `@` / `/` 消费体验（P2）**：
   - 改善 [CommandCenter.tsx](file:///Volumes/Developer/GETSSH/apps/getssh-client/src/components/CommandCenter.tsx) 及聊天输入框：支持带参数 MCP Prompt 的参数表单弹窗（`prompts/get`），以及先填入输入框编辑而非选中后直接发出。

---

## 5. IPC 契约与前端 UX 设计

### 5.1 新增 / 扩展主进程 IPC 通道

以下通道仅允许主窗口顶层 frame (`isMainWebContents(event.sender) && event.senderFrame?.parent === null`) 调用（与 [mcpHandler.ts](file:///Volumes/Developer/GETSSH/apps/getssh-client/electron/main/handlers/mcpHandler.ts#L18-L21) 一致），**禁止向渲染进程回传外部连接秘钥原文之外的非必要秘钥或内部栈路径**：

| Channel | 方向 | 入参 / 出参契约 | 说明 |
|---|---|---|---|
| `mcp:get-external-status` | Invoke | Out: `{ enabled, mode: 'off' \| 'readonly' \| 'approve', requireSessionOptIn, sanitizeOutput, bridgeRunning, socketPath, authorizedSessionIds, connectedClients, recentAudit }` | 获取外部 MCP 服务当前配置、运行状态与已连客户端列表 |
| `mcp:update-external-config` | Invoke | In: `{ enabled?: boolean, mode?: 'readonly' \| 'approve', requireSessionOptIn?: boolean, sanitizeOutput?: boolean }` -> Out: `{ success, status, error? }` | 启停外部 Socket 监听、切换只读/审批模式；关闭时立刻断开所有外部连接并拒绝挂起审批 |
| `mcp:set-session-external-access` | Invoke | In: `{ sessionId: string, authorized: boolean }` -> Out: `{ success }` | 开启或收回单个终端会话的外部 MCP 授权；收回时立刻取消该会话上待审批或运行中的外部调用 |
| `mcp:get-external-snippets` | Invoke | Out: `{ claudeCodeCmd, codexToml, claudeDesktopJson, cursorJson, bridgeReady }` | 由主进程按当前 OS 与安装路径生成**真实可用**的多客户端配置片段，不硬编码假命令 |
| `mcp:external-approval-request` | Send (Main → Win) | `{ approvalId, clientName, toolName, sessionId, targetLabel, commandOrSummary, riskLevel, createdAt, expiresAt }` | 桌面审批弹窗事件（每个请求使用独立随机 UUID `approvalId`） |
| `mcp:external-approve` | Send (Win → Main) | `{ approvalId, approved: boolean }` | 用户点击“允许”或“拒绝”后回传，主进程仅接受来自同一主窗口顶层 frame 且匹配挂起 `approvalId` 的一次应答 |

### 5.2 前端交互与文案要点（[McpTab.tsx](file:///Volumes/Developer/GETSSH/apps/getssh-client/src/components/ai-center/McpTab.tsx) + 终端区 + 审批卡片）

遵循 [GETSSH_UI_DESIGN_SYSTEM.md](file:///Volumes/Developer/GETSSH/docs/GETSSH_UI_DESIGN_SYSTEM.md) 与 [GETSSH_COPY_STYLE_CN.md](file:///Volumes/Developer/GETSSH/docs/GETSSH_COPY_STYLE_CN.md)：

1. **设置 → AI 中心 → MCP 页「让外部客户端使用 GETSSH」分区**：
   - 状态摘要条：直观显示 `已关闭` / `监听中（只读）` / `监听中（需逐条审批）` / `桌面已锁定（暂停接入）`；
   - 控制项：总开关（默认关闭）、模式选择（`只读观测` / `协作审批`）、`仅允许操作已授权终端`（默认开启）、`返回内容前脱敏敏感凭据`（默认开启）；
   - 四端真配置复制：`Claude Code`、`Codex CLI`、`Claude Desktop`、`Cursor / IDE`，展示生成的真实路径说明并提醒“需保持 GETSSH 运行且处于解锁状态”。
2. **终端标签 / 状态栏单会话授权开关**：
   - 右键终端标签（或会话工具栏小按钮）可一键开启/关闭「允许外部 MCP 访问」；授权中的标签显示温和的 `MCP` 状态标志，关闭后立即收回权限。
3. **外源 MCP 桌面审批卡片**：
   - 清晰标明来源 `[外部 MCP · Claude Code]`（区别于 GETSSH 内置 AI 助手请求）；
   - 完整展示目标主机别名/地址、待执行命令（等宽字体全文展示）或打开主机名称、Runbook 脚本内容；
   - 默认按钮聚焦在「拒绝」，点击「允许执行」后提示输出会在脱敏后发回外部客户端。

---

## 6. 团队分工与可执行任务单

严格遵循 [GETSSH_TEAM_CN.md](file:///Volumes/Developer/GETSSH/docs/GETSSH_TEAM_CN.md) 边界：每个角色在各自 worktree 开发、自测并附上完整命令与原始输出后合并进 `v3-next`。

### 任务单 A：后端、传输桥接、安全闸门与 QA（负责人：**Claude**）

- **工作目录**：Claude 专属 worktree（切自 `v3-next`）
- **改动范围**：
  - `apps/getssh-client/electron/main/services/agent/tools/ExecuteTerminalTool.ts` → 抽离无聊天耦合的 `SessionCommandRunner`；
  - `apps/getssh-client/electron/main/services/mcp/server/` → 新增 `ExternalMcpGateway.ts`（本机 Socket / Named Pipe 服务端 + `mcp-bridge.json` `0600` 凭据协调 + 单会话授权表 + 审批队列 + 速率限制）；重写 `GetSshMcpServer.ts` 接入真实数据库、会话、SFTP 与 `OceanSentinel.sanitize()`；完善 `mcpCliEntry.ts` 作为无状态 Stdio ↔ Socket Bridge；
  - `apps/getssh-client/electron/main/index.ts` 与 `vite.config.mts` → 构建 `dist-electron/main/mcp-bridge.js`，主进程生命周期停止与锁屏时联动关闭网关、清空挂起审批与 `mcp-bridge.json`；
  - `apps/getssh-client/electron/main/handlers/mcpHandler.ts` & `electron/preload/index.ts` → 接入第 5.1 节 IPC 与顶层 frame 校验；
  - `apps/getssh-client/electron/main/services/mcp/McpSamplingBridge.ts` & `McpManager.ts` → 修复反向采样配置与 `list_changed` 监听。
- **交付验证（必须用临时 `HOME` + `--use-mock-keychain`，并贴出完整原始输出）**：
  1. 新增覆盖所有 10 个 Tool、锁屏拒绝、`readonly` 拒绝写操作、未授权会话隔离、SFTP 512 KiB / 二进制 / 敏感路径拒绝、审批超时拒绝、出口 `OceanSentinel` 脱敏、`SecureCenter` 高危拦截与审计日志写入的单元测试（建议 `GetSshMcpServer.test.ts` 与 `ExternalMcpGateway.test.ts`）；
  2. 执行 `pnpm exec tsc -b tsconfig.json --force --pretty false`、`pnpm exec vite build`、`npm run test:mcp-sandbox`、`npm run test:sentinel`、`npm run test:package-contents`；
  3. 验证 macOS / Windows 打包产物下真实拉起 `mcp-bridge.js` 与主进程 Socket 的端到端握手。

### 任务单 B：前端界面、单会话授权与审批交互（负责人：**Codex 主导，Gemini 配合文案与样式复核**）

- **工作目录**：Codex / Gemini 专属 worktree（切自 `v3-next`，不碰 `electron/main/**` 与 `rust-core/**`）
- **前提依赖**：等待任务单 A 的 `preload/index.ts` 与 `src/types.d.ts` 接口合入，或按第 5.1 节先行联调。
- **改动范围**：
  - `apps/getssh-client/src/components/ai-center/McpTab.tsx` → 新增「让外部客户端使用 GETSSH」设置区、运行状态显示、Token/断开提示、真实配置片段复制与外部客户端列表；
  - 终端标签右键菜单 / 顶栏及全局审批弹层组件 → 增加单会话 MCP 授权开关状态与外源 MCP 桌面审批卡片；
  - `apps/getssh-client/src/locales/zh-CN.json` 与 `en-US.json` → 同步中英文界面词条（全部对用户使用“您”并符合文案规范）。
- **交付验证**：
  1. 在 `apps/getssh-client` 执行 `pnpm exec tsc -b tsconfig.json --force --pretty false` 与 `pnpm exec vite build`；
  2. 在仓库根目录执行 `node scripts/copy-lint.js --strict apps/getssh-client/src` 确保 0 命中。

---

## 7. 验收门禁（Definition of Done）

1. **端到端联动可用**：在 macOS 与 Windows 上打开并解锁 GETSSH，开启外部 MCP 并授权一个测试终端后，在 Claude Code / Codex CLI / Cursor 中粘贴设置页复制出的配置，可正常完成 `initialize`、`tools/list`、`getssh_list_hosts`、`getssh_read_terminal`（含 `fromOffset` 增量读取），并在 `approve` 模式下经桌面确认执行 `getssh_exec_command`。
2. **安全测试全绿**：
   - 关闭开关、锁屏、或会话未授权时，对应读取/执行调用均被拒绝且不崩溃、不返回秘钥或本机内部路径；
   - `readonly` 模式下调用 `getssh_exec_command` / `getssh_open_session` / `getssh_trigger_runbook` 返回拒绝错误；
   - 主机列表与会话列表输出不含任何密码、私钥、passphrase 或 API Key；
   - 含私钥或 Bearer Token 的终端输出经过 `OceanSentinel.sanitize()` 后才离开 GETSSH，且 `rm -rf /` 等指令被 `SecureCenter` 直接阻断并写入 `audit_logs`。
3. **打包完整**：`mcp-bridge.js` 进入构建产物并通过 `test:package-contents` 与 `test:packaged-startup`。
