# 3.0 发布前的界面任务（Codex）

2026-10-11 整理，3.0 定于 10 月 20 日发布。下面每一条都对照过 `v3-next` 的 `0168672`，行号以这个提交为准。

后端都已经做好，这些任务只改 `apps/getssh-client/src/**`。需要新的 IPC 或接口改动时，写下来交给负责人或 Claude，不要改 `electron/main/**`、`electron/preload/**`。

建议的完成时间：P0 在 10-14 前，P1 在 10-16 前，P2 在 10-18 前。10-13 到 10-19 要做真机测试和真实数据的迁移演练，P0 越早交越好。

## 0. 开工前

1. 在 `/Volumes/Developer/GETSSH-codex` 里从 `v3-next` 新开分支：

   ```bash
   git switch -c feat/ui-store v3-next
   ```

   旧分支 `feat/ui-sidebar-hierarchy`（`3d6be57`）已经落后 `v3-next` 45 个提交，大部分改动已经随别的提交进了 `v3-next`。不要合并这个分支，剩下的部分按 U11 手工移植。
2. 开发时用临时 HOME 和假实现：

   ```bash
   HOME=$(mktemp -d) GETSSH_FAKE_STORE=1 pnpm run dev
   ```

   - 10-11 起（`electron/main/devProfile.ts`），这条命令会把 Electron 的 userData 也放进临时 HOME，钥匙串用模拟的。在这之前它只换了 HOME，macOS 上仍会读写真实的 `~/Library/Application Support/getssh` 和系统钥匙串。第 1 步从 `v3-next` 开的分支已经带上这个改动。
   - 不要不加 `GETSSH_FAKE_STORE=1` 启动开发版，也不要用真实 HOME。
   - 初始数据用 `GETSSH_FAKE_STORE_SEED` 等变量准备，用法在 `rust-core/getssh-store/store.fake.js` 的文件头部注释里。
   - 假实现的数据只在内存里，`relaunch()` 重启后就没了。要验证"重启后还在"，写 vitest，用 `__fake.restart()` 模拟重启。用真模块做的完整往返由 Claude 来测。
3. 接口说明：
   - 存储相关的函数：`apps/getssh-client/src/types.d.ts` 第 198–253 行（`window.electronAPI.store`）；
   - 返回值和错误码：`src/types/store.ts`。返回值统一是 `{ ok: true, ... }` 或 `{ ok: false, error }`。
4. 规则照 `docs/GETSSH_TEAM_CN.md`：
   - 改代码用 `apply_patch`；
   - 不削弱、不删除已有测试；
   - 不用 `git reset`、`git push`。
5. 交付前在 `apps/getssh-client` 下跑下面几项，并把原始输出附上：
   - `pnpm exec tsc -b tsconfig.json --force --pretty false`；
   - `pnpm exec vite build`；
   - `pnpm exec vitest run <改到的 spec>`；
   - 改了文案的话，在仓库根目录跑 `node scripts/copy-lint.js --strict <改过的文件>`。
6. 每完成一块，就在分支上提交，并把分支名告诉负责人。Claude 审的是 `git diff v3-next...feat/ui-store` 的实际内容。

## P0：不做会直接影响 3.0 用户

### U1 导出备份

- **现状**：设置页"导出 / 导入"标签里的"数据库备份"还是 Claude 加的临时提示。
  - `exportAll` 点了只显示"已改为加密备份，新的界面马上就到"：`src/components/secure-center/tabs/ExportTab.tsx:32-52`；
  - `exportWorkspace` 调的是已经失效的 `exportDatabaseWorkspace`：`ExportTab.tsx:54-59`；
  - 这一节的界面在 `ExportTab.tsx:129-139`。

  用户现在没有办法备份，也没法把数据搬到另一台电脑。
- **要做**：改用 `store.backup`。
  1. `candidates()` 列出工作区，用户勾选。每项带名称、`is_main`、`state`、`profileCount`、`unlockWith`。
  2. `unlockForExport({ workspaceIds })`：一次 Touch ID / Windows Hello。返回的 `failed` 里列出的工作区，要让用户输入这个工作区的密码，再调 `workspace.unlock`。
  3. 让用户设备份密码：至少 12 个字符，输两次。
  4. `export({ workspaceIds, password })`：保存对话框由主进程弹出。完成后显示 `report.path`。
- **错误处理**：
  - `cancelled`：用户关掉了对话框，不报错；
  - `rate_limited`：按 `retryAfterMs` 提示还要等多久；
  - `must_change_master_password`：提示先更换主密码，见 U3；
  - 其余错误码显示可读的说明，不显示原始错误码。
- **验收**：
  - 假实现里准备两个工作区，其中一个有单独密码；
  - 两个都能导出；
  - 取消 Touch ID 不显示错误。

### U2 导入备份

- **现状**：`ExportTab.tsx:68-80` 调的是失效的 `importDatabase`；`:107-121` 和 `:164-175` 是旧的"合并 / 覆盖"对话框，调的是 `confirmImportDatabase`。
- **要做**：
  1. `chooseImportFile()`：拿到 `fileId` 和 `fileName`。
  2. 用户输入备份密码，调 `inspect({ fileId, password })`。
     - 拿到 `info` 后，显示备份时间（`createdAt`）、应用版本（`appVersion`）和里面的工作区（`workspaces`）；
     - 返回 `wrong_password` 时让用户重输。
  3. 明确提示"会替换现在的全部数据"，用户确认后调 `import({ fileId, password })`。
  4. 显示 `report.backupPath`：旧数据会整份保留在这个目录里。
  5. 调 `relaunch()` 重启应用。重启之前，`store` 这组调用都返回 `unavailable`，界面要提示"需要重启"，不要当成出错。
- **做完 U1、U2 之后**：告诉 Claude，由 Claude 删掉下面这几个失效的旧接口：
  - `electron/preload/index.ts:85-90`；
  - `src/types.d.ts:138-146`；
  - 具体是 `exportDatabaseAll`、`exportDatabaseWorkspace`、`importDatabase`、`confirmImportDatabase`。

  同一个标签里的"导出脱敏主机配置"不受影响，保留。
- **验收**：
  - 开发版里导入后出现"需要重启"的提示，此时 `store` 调用返回 `unavailable`，界面不当成出错；
  - 密码输错时能重输；导入前取消，什么都不变；
  - 恢复后的数据写一个 vitest 检查：导入后调 `__fake.restart()`，服务器配置和工作区都在；
  - 用真模块从导出到导入、重启的完整往返，交给 Claude。

### U3 强制更换主密码

- **现状**：
  - 用 3.0 之前设的、不到 12 个字符的主密码解锁后，`appLock.getState()` 返回的 `masterPasswordMustChange`（`src/types/ipc.ts:131`）为 `true`。用 Touch ID 或恢复码解锁时它是 `false`；
  - 界面里没有地方读它，`src/hooks/useAppLockSync.ts:19` 的开发版兜底值还写死成 `false`；
  - 这类用户导出时会被拒绝（`must_change_master_password`），界面上却没有任何提示。
- **要做**：
  - 解锁后，如果 `masterPasswordMustChange` 为 `true`，弹一个关不掉的对话框；
  - 对话框里让用户输入当前主密码和新主密码（至少 12 个字符，输两次），调 `security.setMasterPassword({ password, currentPassword })`；
  - 返回 `recoveryReset: true` 时，说明旧恢复码已经失效，引导用户生成新的恢复码，可以复用 `SafeStorageTab.tsx` 里的"生成恢复码"流程；
  - 改完后重新读 `getState()`，对话框关闭。
- **验收**：
  - 假实现里设一个 11 个字符的 `masterPassword`，并用 `GETSSH_FAKE_STORE_PRESENCE=unsupported` 关掉 Touch ID，确保是输入密码解锁的；
  - 解锁后对话框出现，关不掉；
  - 改完后不再出现，导出可以正常进行。

### U4 设了主密码后，工作区的"设置密码"按钮要隐藏

- **现状**：
  - `src/components/secure-center/tabs/SafeStorageTab.tsx:224` 的显示条件是 `(!isMainWorkspace || status?.appProtected)`，写反了：设了主密码后，包括主工作区在内的每个工作区都显示这个按钮；
  - 点下去，主进程返回 `master_password_protects_workspaces`；
  - `describe()`（`:55-66`）没有这个错误码的说明，用户看到的是"操作失败（master_password_protects_workspaces）"；
  - `:223` 的"修改"在主密码下同样会失败。
- **要做**：
  - "设置密码"只在没有主密码、并且不是主工作区时显示，条件是 `!status?.appProtected && !isMainWorkspace`；
  - 有主密码时隐藏"修改"，保留"移除"；
  - `describe()` 补上 `master_password_protects_workspaces` 的说明。
- **可以顺手删掉的死代码**：`TidalDashboard.tsx:75-80` 和 `src/hooks/useSessionManager.ts:32-39` 各有一个 `handleSetup`，都调 `workspace.setPassword`，但都不会被执行到：`TidalDashboard` 只用 `mode="locked"` 渲染 `CryptoModal`，`useSessionManager` 的那个也没有人用。
- **验收**：
  - 设主密码前后各看一次设置页（`SafeStorageTab`），以及 `SecurityTab.tsx:197` 跳过去的入口；
  - 主密码下，不会出现点了必然失败的按钮。

### U6 导入 2.0 服务器时的密码提示和默认端口

- **现状**：
  - 能直接读出 2.0 密码的情况，应用在窗口加载服务器列表之前就自动导入了，这种情况已经没问题；
  - 需要用户输入 2.0 主密码，或者要补默认端口时，界面一直没有接上；
  - `store.legacyV2` 的三个函数（`src/types.d.ts:242-252`，preload 在 `electron/preload/index.ts:305-310`）在界面里没有任何调用。
- **要做**：
  1. 应用状态变成 `ready` 后调一次 `legacyV2.status()`，比如放在 `useAppLockSync` 里，或者应用启动的地方。
  2. `imported.portDefaulted > 0` 时，调 `applyDefaultPort({ port: appConfig.defaultPort })`。默认端口是 22 时也要调一次，之后就不会再提示。
  3. `needsPassword` 为 `true` 时，弹框请用户输入 GETSSH 2.0 的主密码，再调 `import({ password, defaultPort: appConfig.defaultPort })`：
     - 返回 `wrong_password` 时让用户重输；
     - 返回 `unreadable`、`failed` 时说明原因，并允许跳过。
  4. `import` 和 `applyDefaultPort` 返回的 `workspaceId` 是当前工作区时，用返回的 `profiles` 替换窗口里的服务器列表。不替换的话，窗口下一次整份保存列表时，会把刚导入的服务器又删掉。
- **验收**：
  - 假实现不读 2.0 数据，也不会自动导入（`electron/main/security/appLock.ts:238`），所以在 vitest 里 mock `window.electronAPI.store.legacyV2`：
    - `status()` 返回 `needsPassword: true` 时弹出输入框，`wrong_password` 时能重输，`imported` 时列表被替换；
    - `status()` 返回 `portDefaulted > 0` 时调 `applyDefaultPort`，列表被替换；
  - 用真模块和真实格式的 2.0 文件做的验证，交给 Claude。

## P1：3.0 里应该有

### U7 查看已保存的密码

- **现状**：密码已经不再发给界面，但界面里也没有地方能查看。`store.reveal` 在界面里没有任何调用。
- **要做**：
  - 在连接表单（`ConnectForm.tsx` 密码和口令输入框旁，`:289`、`:293`）加"查看密码"，只在 `hasPassword` / `hasPassphrase` 为真时显示。服务器列表现在没有右键菜单，要放那里就得新做一个；
  - 先调 `reveal.open({ workspaceId, method: 'presence' })`，失败或用户选择输入密码时，改用 `{ method: 'password', password }`。要输入的是：设了主密码时（`appProtected`）输主密码，否则输这个工作区的单独密码。两样都没有的工作区只能用 Touch ID / Windows Hello，不要显示输入密码的选项；
  - 再调 `reveal.show({ workspaceId, profileId, field, language })`。密码在主进程弹出的系统对话框里显示，界面拿不到，复制也只能用对话框上的按钮；
  - 离开页面时调 `reveal.close({ workspaceId })`。
- **错误处理**：
  - `cancelled` 不报错；
  - `wrong_password` 让用户重输；
  - `rate_limited` 提示要等多久；
  - `invalid_argument`：这个工作区没有可以输入的密码，只能用 Touch ID；
  - `show` 返回 `locked`：查看窗口已经关了（5 分钟没用，或者调过 `close`），重新 `open` 后再 `show`；
  - `unauthorized`：应用在这期间锁上了，什么都不做。
- **验收**：Touch ID 和输入密码两种方式都能看到密码；输入密码那种，在没有主密码、工作区有单独密码时测。界面的状态和日志里都不出现密码本身。

### U8 清除已保存的服务器密码

- **现状**：
  - `src/components/ConnectForm.tsx:46` 把输入框留空当作"保留"，`:59` 的提示是"已保存，留空则不修改"；
  - 密码和口令的输入框（`:289`、`:293`）都没有清除的办法。
- **要做**：
  - 已保存时，在输入框旁边加"清除已保存的密码"（口令同样）；
  - 点了以后，保存时这个字段传空字符串（或 `null`）。现在的保存通道已经支持：不传表示保留，`null` 或空字符串表示清除（`electron/main/services/DatabaseManager.ts` 的 `secret()`）。`SessionProfile` 的密码字段类型是 `string | undefined`（`src/store/sessionStore.ts:86-88`），传 `null` 要先放宽类型；
  - 保存通道只返回 `true`，不会重新读列表，所以清除后要在本地把这一条的 `hasPassword` / `hasPassphrase` 设成 `false`；
  - `secretInput`（`ConnectForm.tsx:46`）在 `hasPassword` 为真时把空输入当成"保留"。清除以后用户再改动输入框，不能把清除又变回保留。
- **验收**：清除后重新打开表单，不再显示"已保存"；连接时会要求输入密码；重启开发版后仍是清除状态（用 vitest 和 `__fake.restart()` 检查）。

### U9 AI 聊天每个 token 都重新解析全部消息

- **现状**：
  - `src/components/ai-center/ChatView.tsx:21` 订阅了整个 `conversations`；
  - 消息在 `:48-142` 里直接渲染，没有单独的组件，`parseThoughtProcess`（`:94`）每次渲染对每条消息都跑一遍；
  - `src/components/common/MarkdownRenderer.tsx:16` 没有 `memo`，`components`（`:32-164`）和 `remarkPlugins`（`:31`）每次渲染都新建；
  - `handlePaperPlane`（`useAiInteraction.ts:16`）每次渲染都是新函数；
  - `appendChunk`（`src/store/aiChatStore.ts`）每来一个片段就 `set()` 一次。
- **要做**：
  - 单条消息抽成用 `React.memo` 包住的组件，按 id、内容和状态比较；
  - `MarkdownRenderer` 加上 `memo`，`components`、`remarkPlugins` 改用 `useMemo` 或放到组件外面；
  - `ChatView` 只订阅当前对话的消息；
  - `handlePaperPlane` 和重试、选服务器的回调用 `useCallback`；
  - `appendChunk` 每一帧最多合并 `set()` 一次。
- **验收**：一个 200 条消息的对话里流式输出时，只有正在输出的那一条重新渲染。用 React Profiler 看。

### U10 "加载更早的消息"

- **现状**：
  - 10-11 起，对话打开时只读最新的 200 条；
  - 更早的消息由 `useAiChatStore().loadOlderMessages(conversationId)` 读；
  - 当前对话的 `olderMessages` 是非空字符串时，表示还有更早的消息。新建的对话里它是 `undefined`，判断时用真值，不要写 `!== null`；
  - 界面里还没有调用它的地方。
- **要做**：
  - 在 `ChatView` 消息列表的顶部加"加载更早的消息"按钮，或者滚到顶部时自动加载；
  - 加载后保持当前的滚动位置。`ChatView.tsx:28-30` 的 `scrollIntoView` 现在会跳到底部，要避开。
- **验收**：一个 450 条消息的对话，点两次能看到全部消息，滚动位置不会跳。

### U11 侧栏分支里还没进来的改动

`3d6be57` 的大部分改动已经随 `204ede6` 进了 `v3-next`。下面 6 处没有进来，对应 `/Volumes/Developer/GETSSH-ui-review-2026-10-03/QA.md`：第 1–3 处是第 14–16 行，第 4、5 处是第 17 行，第 6 处是第 18 行，第 19 行是下面的回归测试。请对照 `git diff 3d6be57^ 3d6be57` 手工移植到新分支上：

1. 工作区导轨和资产栏合成一个导航面：`src/App.tsx:257-271` 现在还是两个分开的 `sidebar-material`。要加 `index.css` 的 `.workspace-navigation`、`.workspace-rail-surface`。新的导航面自己画右边框，所以同时去掉 `ContextSidebar.tsx:454`、`:473` 两个根元素上的 `border-r border-line-soft`，否则会出现两条分隔线。
2. 侧栏层级：`src/components/ContextSidebar.tsx`
   - `:273` 现在没选中的主机名用 `text-ink-2` 变暗，改成统一用 `text-ink`；
   - `:484` 没有"工作区"标题；
   - `:498` 搜索框；
   - `:650` 虚线的"新建连接"按钮；
   - 补上展开、折叠、搜索的 `aria-label`。
3. 底栏没有工作区入口：`src/components/StatusBar.tsx:59-78`。
   - 补上这个入口；
   - `ContextSidebar.tsx:478-480` 和 `GlobalWorkspaceBar.tsx:44-45` 打开工作区中心时要带 `workspacePage: 'all'`，否则会停在上次的页面上。
4. 设置和工作区中心的分类导航改窄、改轻，去掉重复的可见标题：
   - `src/components/SettingsView.tsx:58-59`；
   - `src/components/WorkspaceCenter.tsx:78-80`；
   - 加 `.center-page-nav`。
5. 中心面板去掉整条强调色顶部线：`src/components/LeafPane.tsx:186`。终端面板保留这条线。
6. 浅色模式下，选中工作区的字母改用高对比的正文色，加 `aria-pressed`：`src/components/GlobalWorkspaceBar.tsx:68-69,89`。

另外，把 `workspaceNavigation.spec.tsx` 一起加进来。分支里的版本 mock 的是 `watchdogStatus`，`v3-next` 的状态栏用的是 `sentinelStatus`（`StatusBar.tsx:49,83,90`），要按它改写。

**验收**：
- QA.md 第 14–18 行的视觉改动逐条对照截图，深色、浅色、窄窗各看一次；
- `workspaceNavigation.spec.tsx` 通过（QA.md 第 19 行）。

## P2：文案、官网和小问题

### U5 工作区的 Touch ID 开关说明不准

（10-11 核实后从 P0 降到 P2：两个开关不会同时出现，只是文字和实际行为对不上。）

- **现状**：
  - 应用的开关（`SafeStorageTab.tsx:202-204`）只在设了主密码时显示；工作区的开关（`:226-228`）只在这个工作区有单独密码时显示。工作区只有在没有主密码时才能有单独密码，所以两个开关不会同时出现；
  - 工作区开关的说明是"用 Touch ID 代替输入这个工作区的密码"，实际上它对当时所有已解锁、有单独密码的工作区一起生效；当时锁着的工作区不受影响；
  - 工作区解锁界面用每个工作区自己的 `biometricEnabled`（`TidalDashboard.tsx:94`、`src/store/workspaceStore.ts:85,140`、`src/hooks/useCryptoBoot.ts:20`），这是对的，不要改成 `appLock.getState().presenceEnabled`：那个值只代表应用级，没有主密码时一直是 `false`。
- **要做**：
  - 改工作区开关的说明，写清楚它对哪些工作区生效；
  - preload 里的 `toggleWorkspaceBiometric` 已经没有人用，告诉 Claude 删掉。它在三处：`src/types.d.ts:153`、`electron/preload/index.ts:97`、`electron/main/handlers/workspaceHandler.ts:111-125`。
- **验收**：用真模块时由 Claude 一起验证；开发版里看说明文字即可。

### U12 官网的交接文档和夸张词

- `GETSSH-WEBSITE/website_handoff.md` 第 4 行写着"六层军事级安全防御体系"，第 105–108 行（第 5.3 节）还在要求写"军工级"；`GETSSH-WEBSITE/docs/website_v2_updates_zh.md:7,24` 有"降维打击""军事级安全隔离"。删掉，或者标明已作废。
- 网站正文：对 `GETSSH-WEBSITE/src` 跑 `node scripts/copy-lint.js`（在应用仓库根目录运行，参数写网站的路径），把"夸张"一类报出来的全部改掉。10-11 时至少有这些：
  - `src/content/changelog/zh.md` 的"军工级"（51）、"终极"（62、87）、"极致"（85、157、161、165、176、186、213）；
  - `src/content/changelog/en.md` 的 "Military-Grade"（51）、"Ultimate"（62、87、107）、"cutting-edge"（68）、"lightning-fast"（84）、"bleeding-edge"（88）、"impenetrable"（146）；
  - `src/content/models/en.md:184` 的 "cutting-edge"；
  - `src/dictionaries/zh.json:22,82,83,174,234` 的"极致"；
  - `src/dictionaries/en.json` 的 "ultimate"（101）、"blazing-fast"（234）。
- "无缝""seamless"不在"夸张"一类，`--strict` 不会因为它们报错，要人工看：`src/content/changelog/zh.md:90,128`、`en.json:234`。
- 都按 `docs/GETSSH_COPY_STYLE_CN.md` 改成陈述事实。
- **验收**：`copy-lint --strict` 通过，并且输出里"无缝""seamless"也没有了。

### U13 和代码对不上的技术说法

- 官网 `src/dictionaries/en.json:48-49,96,161-163` 和 `zh.json:48-49,96,161-163` 写着"零拷贝""绕过 V8 堆""WebGL Zero-Copy"，代码里没有这样的实现：
  - SFTP 读文件走的是 ssh2 的 `createReadStream`；
  - `rust-core/sftp-stream` 每个块都会复制一次。

  删掉，或者改成代码实际做的事。
- 应用的 `security.shieldDetails*` 一组文字有同样的说法，还写着 PBKDF2（`en-US.json:163`、`zh-CN.json:193`），3.0 实际用的是 Argon2id。这一组现在没有界面在用，整组删掉：`src/locales/en-US.json:156-169`、`zh-CN.json:186-199`。
- `README_CN.md:26,42,91,135,190` 和 `README.md:26,48,97,141,196` 也有"零拷贝"的说法。这两个文件由负责人决定怎么改。

### U14 官网 SDK 文档同步插件秘密

- `GETSSH-WEBSITE/src/content/sdk/zh.md:316` 还写着没有解密接口，`:397` 写着"password 只控制输入框遮罩"，两处都已经过时。
- 按应用仓库 `docs/PLUGIN_SDK_INTERNAL_CN.md` 的 6.1、6.3、6.5 节和第 8 节更新：
  - 新增 `context.secrets`；
  - `password` 类型的设置项改为加密存放；
  - `safeStorageEncrypt` 已弃用。

  英文版 `en.md` 对照 `docs/PLUGIN_SDK_INTERNAL.md` 更新。

### U15 应用里剩下的两处文案

- `src/locales/zh-CN.json:161` 的"无缝安全体验"；
- `src/components/ai-center/InputArea.tsx:73` 的"极致高并发低延迟模型"。

改完后在仓库根目录跑 `node scripts/copy-lint.js apps/getssh-client/src/locales apps/getssh-client/src/components/ai-center/InputArea.tsx`，确认输出里这两处都没有了。只看退出码不够：`--strict` 只对"夸张"一类报错，"无缝"不在里面。

### U16 关掉防眩光后终端的显示

- `@xterm/addon-canvas` 0.7 是为 xterm 5 写的，应用用的是 xterm 6（`package.json:50,55`）；
- 关掉防眩光时会加载它；开着防眩光、但 WebGL 加载失败或丢失上下文时，也会退回到它（`Terminal.tsx:194-220`、`:436-454`，其中 `:211`、`:217`、`:436`、`:443` 是退回的地方）。没人看过这些情况下的显示效果。
- **要做**：在开发版里关掉防眩光，看终端显示是否正常。不正常就改用 xterm 6 自带的渲染方式，几处退回的地方要一起改；正常的话，在这里记一句。

### U17 插件设置里"清除已保存的值"按钮

- 这个按钮是 Claude 10-11 加的，在 `src/components/PluginSettings.tsx:154`，样式很简单。
- **要做**：
  - 补上 `focus-visible` 的样式，照 `buttonClass`（`PluginSettings.tsx:7`）的写法；
  - 点了以后显示"保存后清除"，并允许撤销；
  - 位置和措辞按表单的整体风格调整。

## 不在这次范围

- **私钥管理界面（`store.sshKeys`），以及"导入私钥后删除原文件"的提示**：Rust 里还没有私钥函数，真模块返回 `unavailable`。要等负责人决定阶段 B 进不进 3.0。
- **迁移后提醒用户重新开启 Touch ID、创建恢复码**：`getState()` 的 `migration` 字段已经有了。这件事也跟阶段 B 一起定。
- **用"您"还是"你"**：等负责人定，定了以后再统一应用和官网的文案。
- **服务器配置仍然走旧的保存通道**：旧通道背后已经是 store，能正常用，3.0 不用改成 `store.profiles`。

## 10-12 审查结果（`feat/ui-store`，`a486014`）

U1–U17 都做了，测试从 623 个增加到 770 个，类型检查、构建、文案检查都通过；没有改 `src/**` 以外的文件，也没有削弱已有测试。审查发现下面这些问题，行号以 `a486014` 为准。

开工前先 `git merge v3-next`：Claude 10-12 的提交里有 R3 的后端修复和 R7 要用的新接口。

### 合并前要修

#### R1 加载服务器列表时丢弃结果，可能删掉所有已保存的服务器（高）

- **位置**：`src/lib/workspaceUnlock.ts:19-29`。
- **问题**：`stillCurrent()` 比较的是 `sessions` 数组本身。只要加载期间列表被别处改过，就把读到的列表丢掉，并直接返回 `true`。
  - 例子：开机或解锁后，加载还没完成时用户点了"+"，`useCoreAppEvents.ts:56` 加进一个草稿，于是读到的列表被丢掉，窗口里只剩这个草稿；
  - 用户接着连接或保存，`syncProfiles` 整份保存 `[草稿]`，工作区里其他服务器就都被删掉了。
  - 丢弃时也没有调 `opened()`，锁定状态不会被清掉。
- **要做**：
  - 只有工作区变了，或者 2.0 导入已经换过列表时，才保留现在的列表。可以在 `sessionStore` 里加一个版本号，只在整份替换（2.0 导入、切换工作区）时加一，比较版本号而不是比较数组；
  - 其他情况一律用读到的列表，再把现在列表里的草稿和快速连接合进去，参考 `AssetBridgeTab.tsx:85` 的做法；
  - 不管走哪条路，都要清掉锁定状态。
- **验收**：vitest。加载等待期间加一个草稿，加载完成后，列表里既有读到的服务器，也有这个草稿；之后保存，提交的整份列表里包含读到的服务器。

#### R2 "查看密码"不管电脑支不支持，都先用 Touch ID（中）

- **位置**：`src/components/SavedSecretControl.tsx:139`、`:117`、`:58-60`。
- **问题**：
  - 没有 Touch ID 的 Mac、没有 Windows Hello 的电脑，点"查看密码"会先走 Touch ID，然后显示"此功能暂时不可用，请重启应用后重试"。重启并不能解决；
  - 查看窗口过期后（`show` 返回 `locked`），重新打开时只走 Touch ID，即使用户刚才是输密码验证的。
- **要做**：
  - 从 `security.status()` 判断能不能用 Touch ID：`presenceSupported`，再加上对应范围的 `presence`。设了主密码时看 `id: 'app'` 那一项，否则看这个工作区那一项；
  - 不能用时，点"查看密码"直接展开输入密码；两样都没有时，说明无法查看；
  - 查看窗口过期后，用户上次怎么验证的就怎么重新验证。用的是密码就重新让用户输入，不要保存密码；
  - 修 spec：`unavailable` 之后不应该再提示 Touch ID。
- **验收**：spec 覆盖三种情况：不支持 Touch ID、支持但没开、开了。前两种不出现"重启应用"的提示。

#### R3 导出时取消 Touch ID，会要求给没有密码的工作区输入密码（中）

- **位置**：`src/components/secure-center/tabs/EncryptedBackupSection.tsx:123-126`。
- **问题**：真模块原来在用户取消后，把剩下所有工作区都标成 `cancelled`，界面就为每一个都要密码，包括根本没有密码的。
- **后端已修**（Claude，10-12）：取消后，不需要验证的工作区照常打开，没开 Touch ID 的仍然返回 `needs_password`，只有还没打开、开了 Touch ID 的才标 `cancelled`。
- **要做**：`git merge v3-next` 后补一个 spec 覆盖这种情况；界面只为 `unlockWith` 里有 `password` 的工作区要密码，作为保险。

#### R4 点过"加载更早的消息"以后，新消息不再自动滚到底（中）

- **位置**：`src/components/ai-center/ChatView.tsx:171`。
- **问题**：`followLatest` 被设成 `false` 以后，只有滚回底部或者切换对话才会恢复。用户发出新问题后，自己的消息和回复都在视野外面。
- **要做**：用户发出新消息时（最后一条变成 `role: 'user'`），把 `followLatest` 设回 `true`。
- **验收**：spec 覆盖先加载更早的消息、再发新消息，结果滚到底部。

#### R5 锁屏打断生成后点重试，旧请求的输出会混进新回复（中）

- **位置**：`src/components/ai-center/useAiInteraction.ts:92`（`requestId: aiMsgId`）。`CommandCenterAiChat.tsx` 也一样。
- **问题**：
  - 锁屏或切换工作区时，界面把回复标成结束，但主进程的请求还在跑，没有办法中止；
  - 重试用的还是同一个 `requestId`，旧请求后面的片段、结束信号和命令确认请求，都会发到重试的这条回复上。
- **要做**：每次生成都用一个新的 `requestId`，比如 `${aiMsgId}:${次数}` 或者 `crypto.randomUUID()`。消息 id 不变。
- **验收**：spec 模拟这个过程：生成到一半锁屏，解锁后重试，再往旧的 `requestId` 发片段，结果片段不会出现在回复里。

### 可以合并以后再修

| 编号 | 位置 | 问题 | 要做 |
|---|---|---|---|
| R6 | `SafeStorageTab.tsx:227` | 新说明写"此次更改不影响已锁定的工作区"，但关闭时会影响 | 照真模块的行为写（Claude 已用测试确认，假实现 10-12 起也一样）：开启时，只对当前已解锁、有单独密码的工作区生效；之后才设密码的工作区不会自动开启，要再开一次；关闭时对所有工作区生效 |
| R7 | `LegacyV2Import.tsx:107,143-148` | 选"暂时跳过"只在这次启动内有效，每次解锁都会再弹；读不出来的 2.0 文件每次都会报错 | Claude 已加 `store.legacyV2.dismiss()`（见 `src/types.d.ts`）。弹框加"不再提示"，调用它。`status().imported?.dismissed` 为真时不弹框、不报错，`kind` 是 `unreadable` 时也一样；文件换过以后后端不再报告 `dismissed`，界面照常询问。`portDefaulted > 0` 仍要处理，判断放在 `dismissed` 之前 |
| R8 | `LegacyV2Import.tsx:130` | 默认端口没设上时，提示写"服务器未能导入"，可实际上已经导入了，而且只有"跳过"按钮 | 单独写一句提示：服务器已导入，默认端口没设上；加"重试" |
| R9 | `LegacyV2Import.tsx:94,225` | 当前工作区锁着时弹框，输入框和按钮都不能用，也没有说明，还盖住了工作区的解锁界面 | 导入写的是主工作区，不需要当前工作区已解锁：输入框照常可用，只是返回的列表等当前工作区解锁后再用；或者等解锁后再弹 |
| R10 | `ConnectForm.tsx:298` | "清除已保存的密码"点了立刻删除，没有确认，也不能撤销 | 和插件设置一样：点了以后先显示"保存后清除"，可以撤销，保存时才真正清除 |
| R11 | `storeFeedback.ts:16`、`EncryptedBackupSection.tsx:195` | 导入后"需要重启"只在导出页显示；在其他地方，`unavailable` 仍然显示成"此功能暂时不可用" | `useBackupRestartStore` 为真时全局显示一条"需要重启"的提示，`storeFailureMessage('unavailable')` 也说要重启 |
| R12 | `EncryptedBackupSection.tsx:145,43-47` | 导出失败后，备份密码和确认密码还留在状态里；没有主密码时自动锁定，也不会清掉 | 失败时清空两个密码；`isVaultLocked` 变化或工作区锁定时也清空 |
| R13 | `PluginSettings.tsx:145` | 点"清除已保存的值"后，之前输入的值保存在 `draftsBeforeClear` 里，关掉面板也不清 | 关面板时清空 `draftsBeforeClear` |
| R14 | `EncryptedBackupSection.spec.tsx:90,166` | 测的是主进程不会返回的结果：`relaunch` 不会返回 `unavailable`，`unlockForExport` 不会整体返回 `cancelled` | 换成真实可能出现的：`relaunch` 的 `unauthorized`、`invalid_argument`；`unlockForExport` 的 `failed` 里有 `cancelled` |
| R15 | `useAiConversation.ts:61,77` | `onRetry`、`onServerSelect` 依赖 `isGenerating`，开始和结束生成时所有消息都会重新渲染 | 用 ref 读 `isGenerating`，回调保持不变 |
| R16 | `ChatView.spec.tsx:75` | "不订阅别的对话"这个测试，就算 `ChatView` 改回订阅全部对话也会通过 | 统计 `ChatView` 自己的渲染次数 |
| R17 | `ChatView.tsx:155-156` | 加载更早的消息时，滚动位置在后一次渲染才恢复，可能闪一下；加载期间底部有新内容，位置会偏 | 在同一次提交里恢复：用插入前第一条可见消息做锚点 |
| R18 | 官网 | 改动在 `codex/ui-store-copy` 分支上，工作目录在 `/private/tmp/getssh-ui-store-mepcx951/website`，系统清理临时文件时可能被删；`en.json`、`zh.json` 第 96、117 行写着"xterm.js + WebGL 渲染"，但默认设置用的是 xterm 自带的渲染，开了防眩光才用 WebGL | 工作目录挪到 `/Volumes/Developer` 下；改这两处说法；合并进 `main` 前问负责人，官网合并后会直接上线 |

### Claude 这边（10-12）

- 已做：
  - 批量解锁在取消后的处理（R3 的后端部分），Rust 测试 2 个；
  - 删掉没人用的 `toggleWorkspaceBiometric`（`types.d.ts`、preload、`workspace:toggleBiometric`）；
  - 新增 `store.legacyV2.dismiss()`（R7 用）：只是选过"不再提示"、没有导入过时，之后出现的新 2.0 文件照常自动导入；已经导入过一次的，自动导入仍然只有那一次。单元测试 8 个，端到端测试 2 个阶段；
  - 批量解锁还改了三处：同一个工作区只报告一次；不存在的工作区返回 `not_found`，不会被新建；打开工作区出错时返回真实的错误码，不再一律报 `needs_password`；
  - 假实现的 Touch ID 行为改成和真模块一致：开关只影响当时已解锁的工作区；新设密码的工作区不会自动开启；导出时每个工作区各问一次，取消后不再问；没有主密码时，`appState().presenceEnabled` 为 `false`。原来假实现是"一次验证解开全部、自动沿用、下次解锁时补开"，那是设计里想要的，真模块还没做到，放到 3.x；
  - 端到端测试用真模块验证了：加密备份从导出、导入到重启的完整往返（密码和有单独密码的工作区都恢复了）；输入 2.0 密码导入（输错能重输）；默认端口只补一次。端到端测试从 22 个阶段增加到 31 个。
- 等 `feat/ui-store` 合并时做：
  - 删掉 4 个旧的数据库导出导入通道（`exportDatabaseAll` 等）；
  - 删掉 `@xterm/addon-canvas`（`package.json`、`vite.config.mts`、lockfile）。
- Touch ID 的真机行为要负责人在场时测。

## 10-13 复查（`feat/ui-store`，`2a3551c`）

R1–R18 都处理了，大多数撤掉修复后测试会失败；整套测试 75 个文件、860 个测试全部通过（交付时报的 377 个只是其中一部分，下次请跑整套 `pnpm exec vitest run`）。合并提交 `2cd6c5d` 和自动合并的结果一致，改动都在 `src/**` 里。官网工作目录已挪到 `/Volumes/Developer/GETSSH-WEBSITE-codex`，没有合进 `main`。

复查又发现下面这些问题，行号以 `2a3551c` 为准。R19–R23 修完才能合并进 `v3-next`：负责人每天用 `v3-next` 处理真实数据，其中三条会丢数据或改错数据。

先 `git merge v3-next`：Claude 10-13 在主进程加了一道保护，工作区切换期间拒绝整份保存（R19 的兜底）。

### 合并前要修

#### R19 系统识别后的保存没有保护，切换工作区时可能删光所有服务器（高）

- **位置**：`src/components/IpcManager.tsx:104-110`。这段代码原来就有，但 R1 的保护没覆盖到它。
- **问题**：
  - 连接后大约 1.2 秒收到系统识别结果，50 毫秒后整份保存列表；
  - 如果这 50 毫秒里用户切换了工作区，`switchWorkspace` 会先清空列表（`workspaceStore.ts:110`），而 `activeWorkspaceId` 要等主进程回复才变，所以检查能通过，结果把空列表存进原来的工作区。
  - 主进程 10-13 起在切换期间会拒绝这类保存，但界面这边也要补上。
- **要做**：保存前和其他整份保存一样检查：`profilesWorkspaceId === workspaceId`，并且不在切换中（`!isSwitching`）、工作区没锁、应用没锁。
- **验收**：spec 模拟收到系统识别结果、50 毫秒内开始切换工作区，结果没有调用 `saveProfiles`。

#### R20 默认设置下无法查看已保存的密码（高）

- **位置**：`src/components/SavedSecretControl.tsx:68`。
- **问题**：
  - 现在只有 `presenceSupported` 为真，**并且**对应范围的 `presence` 也为真时，才允许用 Touch ID。可是没有单独密码的工作区，`presence` 永远是 `false`；
  - 默认设置（没有主密码、工作区也没有单独密码）下，两种验证方式都不能用，已保存的密码一个都看不了。
  - 这是 R2 写错了，不怪实现：查看密码时用 Touch ID，只是让系统确认一下"本人在场"（`open_reveal_with_presence` 只调用 `verify_presence`），和这个范围有没有开启 Touch ID 解锁无关。
- **要做**：
  - 只要 `presenceSupported` 为真，就可以用 Touch ID / Windows Hello 查看；不再看 `scope.presence`；
  - 输入密码那条路照旧：设了主密码时输主密码，工作区有单独密码时输工作区密码，两样都没有就不显示；
  - 两样都不能用（不支持 Touch ID，也没有密码）时，说明无法查看。
- **验收**：spec 覆盖默认设置、支持 Touch ID 的情况，点"查看密码"会调用 `open({ method: 'presence' })`。

#### R21 应用还没解锁时，开机检查把只剩草稿的列表当成了完整列表（中，可能丢数据）

- **位置**：`src/hooks/useCryptoBoot.ts:34-35`。
- **问题**：`check-profiles` 在应用没解锁时返回 `status: 'none'`（`electron/main/handlers/cryptoHandler.ts:38`）。这里却调了 `replaceSessions(只有草稿的列表, workspaceId)`，等于宣布"这个工作区的完整列表已经在内存里了"。解锁后的下一次保存，会把只有草稿的列表整份存进去，其他服务器都会被删掉。
- **要做**：`status` 是 `none` 时什么都不改，等应用解锁后由 `useAppLockSync` 重新加载。
- **验收**：spec 模拟 `checkProfiles` 返回 `none` 时，`profilesWorkspaceId` 仍是 `null`，之后的保存被拒绝。

#### R22 2.0 导入替换列表时丢掉草稿，可能把输入存进别的服务器（中）

- **位置**：`src/components/app-overlays/LegacyV2Import.tsx:94-98`（`adoptProfiles`）。
- **问题**：
  - 这里直接用导入返回的列表替换，没有合并草稿和快速连接，也没有调整 `selectedSessionIndex`；
  - 如果用户正在编辑一个草稿（第 n 项），替换后第 n 项变成了某个已保存的服务器，连接表单会切到它；用户接着输入，自动保存就写进了这个服务器。
- **要做**：照 `loadProfiles`（`workspaceUnlock.ts:39-43`）和 `AssetBridgeTab.tsx:84-89` 的做法，合并草稿和快速连接，并把选中项移到同一个服务器上。
- **验收**：spec 中编辑草稿时完成导入，草稿还在，选中项不变。

#### R23 "先跳过"在切换工作区后失效，提示框又弹出来（中）

- **位置**：`src/components/app-overlays/LegacyV2Import.tsx:64-75`。
- **问题**：每次切换工作区、锁定或解锁工作区，都会清掉 `checkedReady`，然后重新调 `status()` 并弹出提示框。R7 原本就是为了解决反复弹框，现在弹得比以前更频繁；每次重新检查还会再解密一遍 2.0 文件。
- **要做**：用户选了"先跳过"，就在这次运行里记住，直到应用锁定或重启。工作区变化时仍然清掉密码，但不重新弹框。
- **验收**：spec 中先跳过，再切换工作区，结果没有再调用 `status()`，也没有弹框。

### 可以合并以后再修

| 编号 | 位置 | 问题 | 要做 |
|---|---|---|---|
| R24 | `useCryptoBoot.ts:20-23` | 开机检查期间如果列表被别处替换过，直接返回，不再自动弹 Touch ID，用户只看到输入密码的界面 | 列表被替换时也照常判断要不要自动弹 Touch ID |
| R25 | `EncryptedBackupSection.tsx:24,125-128` | ① 用户选完工作区后，有工作区被锁上，它不在可以输密码的名单里，就被悄悄过滤掉，流程停住，也没有提示；② 当前工作区锁着时，导出和导入按钮都变灰，也不说明原因，可主进程并不要求当前工作区已解锁 | ① 被过滤掉的工作区要提示，并重新读取候选列表；② 只在应用锁定时禁用（和 `ExportTab.tsx:20` 一样） |
| R26 | `SavedSecretControl.tsx:95-101` | 导入备份后、重启前点"查看密码"，`unavailable` 被当成"系统验证不可用"，要用户输密码，可输了也没用，而且没提要重启 | 导入后（`useBackupRestartStore` 为真）显示"需要重启"，不再要密码 |
| R27 | `LegacyV2Import.tsx:133` | 默认端口没设上时，提示"请解锁主工作区后重试"。可主工作区在应用解锁后不会单独锁着；锁着的是导入时的那个工作区，它后来可能已经不是主工作区了 | 改成"请解锁导入这些服务器的工作区后重试"，或者不指明是哪个工作区 |
| R28 | `aiChatStore.ts:365-367` | 锁屏时把回复标成结束，但命令确认卡片还是"待确认"，解锁后仍能点"允许"。命令会在服务器上执行，可输出已经不显示了（原来就有的问题） | 锁屏时把待确认的卡片标成过期，并回复主进程拒绝 |
| R29 | 官网 `en.json`、`zh.json` 第 96、117 行；官网仓库的 `README.md`、`README_CN.md` | ① 官网写"防眩光模式"，应用里这个设置叫"终端防瞎眼"/"High-Contrast Terminal"，用户找不到；② 官网仓库的两个 README 还写着零拷贝、绕过 V8 堆、"xterm.js + WebGL" | ① 用应用里的设置名称；② 一起改掉 |

### Claude 这边（10-13）

- 已做：主进程在工作区切换期间拒绝整份保存（`workspaceHandler.ts` 的 `isWorkspaceSwitching`，`cryptoHandler.ts` 的 `save-profiles`），端到端测试覆盖了这种情况。这道保护在现在的 `v3-next` 上也有用：R19 那段代码在 `v3-next` 里本来就有。
- 等 R19–R23 修完：复查一次，删掉 4 个旧的数据库导出导入通道和 `@xterm/addon-canvas`，再合并进 `v3-next`。
- 之后可以考虑：整份保存带上"列表版本"，主进程发现版本对不上就拒绝。这样不管界面哪里出错，都不会因为整份保存删掉服务器。要改主进程和界面两边，3.0 之后再定。

## 10-14 复查（`feat/ui-store`，`c7efb37`；官网 `codex/ui-store-copy`，`246e61e`）

R19–R29 都处理了。

- **测试**：编译好原生模块后，整套测试 78 个文件、899 个测试全部通过。在 Codex 的工作目录里会有 14 个失败（`OceanSentinel.test.ts`、`LlmGateway.metrics.test.ts`），原因是那里没有编译 `rust-core/ocean-sentinel`（报 "Cannot find native binding"），和这次改动无关。以后交付时请注明这类失败，或者先编译再跑。
- **撤掉修复**：R19–R28 每撤一条，对应的测试都会失败。R19 里的 `isSwitching` 和 R23 工作区订阅里的那道检查是双重保护，单独撤掉不报错，因为另一道还在。
- **合并**：`f65fe5d` 和自动合并的结果一致，改动都在 `src/**` 里。
- **Claude 10-14**：删掉了 4 个旧的数据库导出导入通道和 `@xterm/addon-canvas`，跑完整套检查后合并进 `v3-next`。

### 还剩的小问题（不挡合并）

| 编号 | 位置 | 问题 | 要做 |
|---|---|---|---|
| R30 | `useCryptoBoot.ts` 的 `encrypted` 分支 | 开机检查期间，如果这个工作区的列表已经加载好了（`sessionsRevision` 变了，且 `profilesWorkspaceId === workspaceId`），现在还是会把界面锁上，开了 Touch ID 的还会再弹一次。原来的代码遇到这种情况直接当作已解锁。实际很难碰到 | `encrypted` 分支里先做和 `plain` 分支一样的判断：列表已经加载就设 `isVaultLocked: false` 后返回，否则照常锁上并按设置弹 Touch ID。补一个 spec |
| R31 | 官网 `en.json:24`、`en.json:33`、`zh.json:33`；官网仓库 `README.md`、`README_CN.md` | ① copy-lint 还报 3 处机器腔：peace of mind、not just … but …、不仅……更……；② 两个 README 还是按 2.0 写的，例如插件沙箱写成 "vm.Script + iframe"（3.0 的后端插件跑在受系统限制的独立进程里）、Electron 42 | ① 改成直接陈述；② 3.0 发布前把 README 按 3.0 的实际情况更新，可以只留官网仓库本身的说明，产品介绍链到官网 |

官网分支合进 `main` 会直接上线，要等负责人同意。

### 10-14 晚：R30、R31

- R30（`ae5fc1f`）：改对了。撤掉修复后 3 个 spec 失败；整套测试 78 个文件、902 个测试全部通过。已合进 `v3-next`。
- R31（官网 `d8ac971`）：三处文案改好了，copy-lint 不再报机器腔。两个 README 改成了官网仓库本身的说明，版本号、脚本、Dockerfile 和链接都和仓库一致。
- 新发现一处，合进官网 `main` 之前要改：

| 编号 | 位置 | 问题 | 要做 |
|---|---|---|---|
| R32 | 官网 `zh.json:24`（`aiAnnouncement`） | 英文这句改成了"3.0 预览版已包含 AI 排障"，中文还是旧的"下一代原生 AI 引擎即将接入"，两种语言说法相反。中文里"AI 运行在独立沙箱中，通过受控中间件安全通信"也不准确：AI 请求经客户端的网关发给模型服务，发出前做脱敏；放进系统沙箱的是 MCP 服务器和后端插件 | 中文按英文的意思重写，只写实际有的：3.0 预览版可以用 AI 排障，代理模式下操作终端和执行命令要经过确认 |

## 阶段 B：私钥存进 GETSSH，恢复码和 Touch ID 的提醒（10-15）

负责人 10-15 决定阶段 B 进 3.0。分工：
- **Claude**：存储模块（Rust 和假实现）、主进程、preload、类型定义；
- **Codex**：下面 B1–B5 的界面和文案，只改 `src/**`。

Claude 先改主进程接口、preload、`src/types` 和假实现（10-15 当天），之后再写 Rust 正式模块，接口保持不变。所以界面可以先在 `GETSSH_FAKE_STORE=1` 的开发模式里做，测试照常 mock `window.electronAPI`。接口有缺的或者不顺手的，写在本节最后，不要改 `electron/**`。

### 接口（Claude 提供）

都在 `window.electronAPI.store.sshKeys` 下，返回 `StoreResult`：

| 方法 | 做什么 | 返回 | 要处理的错误 |
|---|---|---|---|
| `list({ workspaceId })` | 这个工作区里保存的私钥，按创建时间排序 | `{ keys: SshKey[] }` | `locked` |
| `chooseFile()` | 主进程弹出文件对话框（从 `~/.ssh` 开始），读取并检查格式 | `{ fileId, fileName, encrypted }`；`fileId` 只在 10 分钟内、只在主窗口有效 | `cancelled`（安静处理）、`file_too_large`、`unsupported_key` |
| `import({ workspaceId, fileId, name?, passphrase? })` | 导入选好的文件；`name` 不填时用文件名 | `{ key: SshKey }` | `needs_password`、`wrong_password`（`fileId` 还能用，让用户重输口令）、`not_found`（`fileId` 过期，请重新选择）、`locked` |
| `generate({ workspaceId, name })` | 生成新的 ed25519 私钥 | `{ key: SshKey }` | `locked` |
| `delete({ workspaceId, id })` | 删除私钥；用到它的服务器 `keyId` 变成 `null` | `{ workspaceId, profiles }`：主进程已保存的完整列表 | `not_found`、`locked` |
| `importProfileFile({ workspaceId, profileId, passphrase?, trashOriginal, language? })` | 把一台服务器正在用的私钥文件（`privateKeyPath`）导入；这个工作区里所有用同一个文件的服务器都改用导入的私钥 | `{ workspaceId, key, profiles, trashed, kept? }` | `needs_password`、`wrong_password`、`unsupported_key`、`io`（文件不在了）、`not_found` |

- `SshKey`：`{ id, name, algorithm, fingerprint, publicKey, hasPassphrase, created_at }`。
  - `algorithm` 是 `ed25519`、`rsa-3072`、`ecdsa-p256` 这类写法；
  - `fingerprint` 是 `SHA256:...`；
  - `publicKey` 就是要放进服务器 `~/.ssh/authorized_keys` 的那一行。
- 私钥本身和口令永远不会传到界面。
- 支持的格式：
  - OpenSSH（可以带口令）；
  - PEM：PKCS#1、SEC1、PKCS#8（都可以加密）；
  - PuTTY `.ppk` 第 2 版和第 3 版。
  - 只收 Ed25519、RSA、ECDSA 私钥。DSA 返回 `unsupported_key`，因为 Electron 不能用它签名；可以提示用户换一个 Ed25519 私钥。
  - 文件里只能有一段私钥。
  - 别的格式返回 `unsupported_key`，提示用户先转成 OpenSSH 格式。
  - 口令保护的计算量超过上限的私钥也返回 `unsupported_key`：bcrypt 超过 256 轮、PBKDF2 超过一百万次、Argon2 超出预算。ssh-keygen、OpenSSL、PuTTY 默认写的都远低于上限。遇到这种情况，可以提示用户用 `ssh-keygen -p` 重新设置口令。
- `trashOriginal` 为真时，原文件**移到废纸篓**，不是直接删除。
  - 主进程会先用自己的对话框问一次，对话框里写出文件路径，语言按 `language`（`zh-CN` / `en-US`，默认英文）。界面里那个勾选项就是用户的意思，界面不用再加一层确认。
  - 下面几种情况会保留原文件，原因放在 `kept` 里：
    - `used_elsewhere`：GETSSH 里还有服务器在用它（按文件本身比较，链接、大小写不同的路径也算），或者 2.0 的服务器列表还在；
    - `workspaces_locked`：有工作区锁着，没法确认有没有在用；
    - `declined`：用户在主进程的对话框里选了保留；
    - `trash_failed`：移不动。
- **返回 `profiles` 的两个方法（`delete`、`importProfileFile`）**：
  - 主进程已经把整份列表存好了。界面要像 R22 的 `adoptProfiles` 那样采用它：保留草稿和快速连接，选中项留在同一台服务器上，**不要再保存一次**。
  - 返回的 `workspaceId` 不是当前工作区时（等待期间切换了工作区或锁定了），丢掉这个结果。
  - 界面手里还留着已删除私钥的 `keyId` 时，主进程保存时会把它当作没有，不会让整份保存失败；但界面照样应该采用返回的列表。
- 服务器配置：
  - 用保存的私钥时，设 `authType: 'key'`、`keyId: <id>`、`privateKeyPath: null`；
  - 连接时主进程从库里取私钥和它的口令，界面什么都不用传。

### B1 私钥管理（新）

- **位置**：设置 → SSH（`SSHTab.tsx`）里加一节"私钥"。私钥按工作区存，标题写明"当前工作区"。
- **列表**：每个私钥显示名称、算法、指纹（等宽字体，太长可以截断，悬停显示全文）、创建时间，以及有几台服务器在用（从当前工作区服务器的 `keyId` 统计）。
- **导入**：
  - 先 `chooseFile()`；`encrypted` 为真时显示口令输入框，再 `import()`；
  - `wrong_password` 时保留对话框，提示"口令不对"；`not_found` 时提示重新选择文件；`unsupported_key` 时说明支持哪些格式。
- **生成**：
  - 输入名称后调用 `generate()`；
  - 成功后显示公钥那一行和"复制"按钮，并说明"把这一行加到服务器的 `~/.ssh/authorized_keys` 里"。
- **每个私钥都能复制公钥**。
- **删除**：
  - 确认框里列出正在用它的服务器名称，说明删除后这些服务器要重新选择私钥；
  - 删除后采用返回的 `profiles`。
- **状态保护**：工作区锁定、切换工作区、应用锁定时清空状态、作废进行中的请求，和 `SavedSecretControl` 的 generation 做法一样；工作区锁着时按钮不可用。
- **验收**：spec 覆盖导入（含 `needs_password` 后补口令成功）、生成后复制公钥、删除后采用列表、切换工作区时丢弃迟到的结果。

### B2 连接表单用保存的私钥（改）

- 认证方式选"私钥"时，可以从"已保存的私钥"里选，也可以选"使用文件"（原来的路径输入）。
  - 选已保存的：`keyId` 设为它，`privateKeyPath` 清空，同时传 `passphrase: null`，清掉原来文件的口令；口令框隐藏，因为口令跟着私钥一起存了（连接时私钥自己的口令优先）。
  - 选文件：`keyId` 设为 `null`。
- 已保存的服务器如果还在用私钥文件：
  - 显示一行说明："这个私钥还是磁盘上的文件，加密备份里不包含它。"另加一个按钮"导入到 GETSSH"；
  - 点了以后弹确认框，里面有一个默认不勾的选项："导入后把原文件移到废纸篓"，并说明同一工作区里用这个文件的服务器会一起改用导入的私钥；
  - 调 `importProfileFile`。`needs_password` 时请用户输入口令再试；完成后采用 `profiles`，并告诉用户原文件移走了没有、没移走的原因。
  - 草稿和快速连接不显示这个按钮（它们还没有 `profileId`）。
- **验收**：spec 覆盖选择保存的私钥后保存的 `keyId`、`privateKeyPath` 和 `authType`；导入文件私钥后采用列表，正在编辑的草稿还在。

### B3 恢复码提醒（改）

- 设主密码时已经会生成恢复码（`SafeStorageTab.tsx:119-120`）。要补的是：设了主密码（`appProtected`）但没有恢复码（`recoveryConfigured` 为 false）时，在设置 → 安全的"待处理事项"里加一行，例如："还没有恢复码。忘了主密码时，只有恢复码能打开数据。"再给一个跳到生成恢复码的按钮。
- 顺便检查：设主密码后，生成恢复码那一步失败了、或者用户没看就关掉了，最终状态是否正确，提醒会不会出现。
- **验收**：spec 覆盖 `appProtected && !recoveryConfigured` 时出现提醒；有恢复码后提醒消失。

### B4 迁移后重新开启 Touch ID 的提示（新，做最简单的）

- `appState().migration?.presenceToReenable` 不为空时，解锁后显示一条提示，列出这些工作区的名称，再给一个按钮调用 `security.setPresence`。用户关掉提示后，这次运行内不再显示。
- **10-19 更正**：原来这里写的"逐个调用 `setPresence({ workspaceId })`"是错的。`setPresence` 是一个总开关，主进程不看 `workspaceId`：
  - 它给所有**已解锁**的范围打开 Touch ID，设了主密码时也包括主密码解锁；
  - 锁着的工作区原样跳过，不报错，照样返回 `ok`。
  - 名单里的工作区都有自己的密码，迁移后都是锁着的；切换到别的工作区时又会锁上。所以一次只能开当前这一个。见下面 10-19 复查的 R37。
- 这个名单只在迁移 3.0 开发版旧数据的那一次启动时出现。2.0 用户升级不会遇到，所以不用做持久化。
- **验收**：一个 spec，有名单时出现提示、点按钮会调用 `setPresence`。

### B5 文案和更新日志

- 应用里：设置页的私钥说明、连接表单的提示，都按 `docs/GETSSH_COPY_STYLE_CN.md` 写，跑 `scripts/copy-lint.js`。
- 官网的 3.0 更新日志加一条：私钥可以导入 GETSSH，导入后随加密备份带走；还在用磁盘文件的私钥不在备份里。官网照旧先别合进 `main`。

### 顺序和交付

- 先做 B1、B2（今天就能用假实现开发），再做 B3、B4、B5。
- 交付前合并 `v3-next`，跑整套 `pnpm exec vitest run` 并附上原始输出。原生模块没编译导致的失败请注明。
- Claude 的正式模块合进 `v3-next` 以后，再在真实存储上点一遍 B1、B2。

### Claude 这边

- **10-15 已完成**，接口和上面的表一致：
  - 主进程接口、preload、类型和假实现；
  - Rust 正式模块：导入、列出、删除，口令随私钥加密保存，连接时取用，跨工作区复制和备份都带上私钥；
  - 主进程里的格式处理：`.ppk` 第 2、3 版和 PKCS#8 转成 ssh2 能用的格式；生成 ed25519 私钥。
  - 详见 `GETSSH_STORE_DESIGN_CN.md` 第 9 节"阶段 B"。
- 正式模块和假实现的行为一致（逐项对照零差异），所以在假实现上做好的界面，换到正式模块上不用改。
- 界面里的 `SessionProfile` 还没有 `keyId` 字段，B2 需要加上：`keyId?: string | null`。选"使用文件"时要明确传 `keyId: null`。不传这个字段时，主进程会保留原来的值。
- 之后复查 B1–B5。

## 10-19 复查阶段 B（`feat/ui-store`，`1be590e`；官网 `codex/ui-store-copy`，`1cf64ea`）

B1–B5 都做了，界面和接口对得上。

**测试和检查**：
- 在 Claude 的工作目录里，合上 `v3-next` 的后端一起跑：整套测试 84 个文件、1004 个测试全部通过；
- 类型检查、构建、完整的 21 项检查（含打包后启动）都通过；
- 新文案过了 copy-lint，官网报的几处都在旧版本的更新日志里，不是这次加的；
- 阶段 B 的后端 10-19 在 Windows CI 上也通过了，包括用导入的私钥真的登录。

**审查**：3 个只读审查分头看，再由第 4 个逐条对着代码核实。下面是核实成立的。

R33–R37 要在合进 `v3-next` 之前改，其余的可以一起改，不挡合并。每条请补一个 spec，撤掉修复时它要失败。

**10-19 晚更新**：负责人决定 R33–R37 由 Claude 改，已经改完（`eaea435`，见本节最后）。R38–R45 和官网的 R32 交给 Codex。表里的行号以 `1be590e` 为准；`MigrationPresenceNotice.tsx` 已被 Claude 重写，R43 请在新版本上改。

**另外，spec 里的服务器要和真实数据一样带 `keyId: null`。** 主进程读出来的服务器都有这个字段，没用库里私钥的是 `null`，不会没有。现在的 spec 不带它，所以 R35、R39 都没测出来。

| 编号 | 位置 | 问题 | 要做 |
|---|---|---|---|
| R33 | `ConnectForm.tsx:410`（"密码"按钮）、`SshKeysSection.tsx:57` | 已经改用库里私钥的服务器，切回"密码"后 `keyId` 还留着，连接时主进程只试私钥，密码永远试不到。设置页也还把它算成"在用"这个私钥，删除确认里会列出它 | 主进程这一半 Claude 已改（`febb076`）：`authType` 是 `password` 时不带库里的私钥。界面：切到"密码"时同时传 `keyId: null`；统计"几台服务器在用"只算 `authType === 'key'` |
| R34 | `ConnectForm.tsx:421-424`（`onSelectKey`） | 先在"密码"下点了"清除已保存的密码"，再换成库里的私钥，然后保存：界面显示密码已清除，库里其实还留着，还会随备份导出。原因是 `onSelectKey` 把 `password` 改成了 `undefined`，而 `undefined` 的意思是"保留" | `onSelectKey` 不要动 `password`。spec：先清除密码，再选私钥，保存后发出去的 `password` 是 `''` 或 `null` |
| R35 | `ConnectionPrivateKey.tsx:110` | 导入服务器的私钥文件时，主进程已经保存好列表（必要时把原文件移进了废纸篓），这时连接表单如果关了、或者列表版本变了，界面就丢掉返回的列表。界面手里还是旧的 `keyId: null` 和文件路径，下一次整份保存会把服务器改回去，指向已经在废纸篓里的文件，登录失败 | 只要 `adoptWorkspaceProfiles` 自己的检查通过（同一个工作区，没在切换，没锁），就采用返回的列表，不管组件还在不在。对话框、提示这些界面状态再看 `alive` 和 generation。spec 的服务器加上 `keyId: null`；"卸载后丢弃"那个 spec 改成"卸载后仍然采用" |
| R36 | `SafeStorageTab.tsx:79`、`SecurityTab.tsx:142` | 恢复码只显示一次。没勾"我已保存"，就关掉详情、切到别的设置页、或者应用自动锁定，恢复码就没了。库里已经算"有恢复码"，所以 B3 的提醒不会出现，总览还写着"已创建恢复码"。B3 要检查的正是这种情况 | 记一个"这次运行里显示过、还没确认保存"的标记，不含恢复码本身，放在 store 里，只有点"完成"才清掉。标记在的时候，"待处理事项"里显示："新的恢复码还没确认保存过，请重新生成一个"，按钮和现在一样。改掉 `SafeStorageTab.spec.tsx:115-123` 的预期 |
| R37 | `MigrationPresenceNotice.tsx:60-64` | 按我写错的接口做的（见上面 B4 的更正）。名单里的工作区迁移后都锁着，点"开启"后每次调用都返回 `ok`，界面就把它们都标成已开启、提示消失，其实一个都没开。设了主密码时，还会顺带打开主密码的 Touch ID，提示里没说 | 只调一次 `setPresence({ workspaceId: null, enabled: true })`，再读 `security.status()`，只把 `presence` 已经为真的工作区标成完成。其余的留在列表里，写"切换到这个工作区并解锁后再开启"；当前工作区不在名单里、或者锁着时，按钮不可用。文案里说一句：设了主密码时，主密码解锁也会改用 Touch ID。spec 的 mock 照假实现的规则写：一个总开关，锁着的不变 |
| R38 | `SecurityTab.tsx:39, 223, 266` | `recoveryRequest` 只加不减。点过一次"生成恢复码"以后，再打开"主密码和恢复码"详情，生成恢复码的表单会自己弹出来；删掉主密码以后，它还会要求输入已经不存在的主密码 | 做成一次性的：`SafeStorageTab` 打开表单后回调一次，`SecurityTab` 把它清零 |
| R39 | `ConnectForm.tsx:298` | 从库里读出的服务器都带 `keyId: null`，所以每次连接已保存的服务器，都要先等一次整份保存。保存被拒（比如列表版本刚变）时，连接直接不发起，而且没有提示 | 只在私钥选择改过时先保存：`readySession.keyId !== (session.keyId ?? null)`，或者有待清除的密码时。spec：`keyId: null` 的服务器直接连接，不调用 `saveProfiles` |
| R40 | `ConnectionPrivateKey.tsx:149, 168-169` | "导入到 GETSSH"在两种情况下一直不可用，旁边写着"等待连接更改保存"，可这些更改永远不会自动保存：点过"清除"的口令，以及连接失败后留下的口令 | 判断"有没有未保存的更改"时，不比较 `password`、`passphrase`、`hasPassword`、`hasPassphrase`；待清除的另外处理，提示"先点保存"。最好直接用 `ConnectForm` 自己的状态（还在等防抖、有待清除的项） |
| R41 | `SshKeysSection.tsx:96-104, 189-195` | 设置页的私钥对话框，提交失败后（口令不对、格式不支持、生成失败）焦点落到页面上：Esc 关不掉，Tab 会跳到对话框后面的设置页 | 照 `ConnectionPrivateKey` 的做法，在 document 上监听 keydown 和 focusin；或者 `finish()` 时把焦点放回口令框或第一个控件，对话框加 `tabIndex={-1}` 兜底 |
| R42 | `SshKeysSection.tsx:167-173` | 导入时除了口令问题以外的失败（比如 DSA 的 `.ppk`、PKCS#8 DSA、口令计算量超限、`io`），主进程会忘掉这个文件，界面却还留着它：再点"导入"会提示"文件已过期" | 除了 `needs_password`、`wrong_password` 以外的失败，都把 `panel.file` 设成 `null`，显示"重新选择文件"。补一个 spec：`import` 返回 `unsupported_key`（不是 `chooseFile`）之后重试 |
| R43 | `MigrationPresenceNotice.tsx:79` | 层级 `z-[80]`，盖在主机指纹确认等 `z-50` 的对话框上面，窄窗口里会挡住按钮；在隐私模式的模糊范围之外，窗口失焦时工作区名称照样看得见；出现时读屏软件不会读 | 放到对话框下面一层；隐私模式模糊时隐藏；标题或说明加 `role="status"` |
| R44 | `SafeStorageTab.tsx:83` | 设置页开着时，在 B4 的提示里开了 Touch ID，设置页那一行还显示"开启" | `appLockStore` 的 `presenceEnabled` 变了也刷新状态 |
| R45 | `ConnectionPrivateKey.tsx:93, 98, 178`；`SshKeysSection.tsx:215`；`ConnectionPrivateKey.tsx:95` | 文案：① Windows 上应该叫"回收站 / Recycle Bin"，主进程的对话框已经这么写，界面的勾选项和结果还写"废纸篓 / Trash"；② 英文"Used by 1 servers"；③ `used_elsewhere` 写的是"仍被其他连接或 2.0 数据使用"，可主进程只要 2.0 的服务器列表还在就保留原文件，不检查里面有没有用到它 | ① 按平台用词，`useAppStore` 有 `isMac`；② 区分单复数；③ 改成"GETSSH 里还有服务器在用这个文件，或者 GETSSH 2.0 的服务器列表还在，原文件已保留。" |

**官网**：B5 的更新日志写得对。R32（中文 AI 公告）还没改，合进官网 `main` 之前要改。

### Claude 10-19

- `febb076`：R33 的主进程一半。`authType` 是 `password` 时，连接不带库里的私钥；Rust、假实现、逐项对照（293 步，0 处不一致）都覆盖了。
- `7014d0d`：Rust `zip` 升到 9.0.5，修 RUSTSEC-2026-0367、-0368、-0369。这三个问题都在 `zip` 自带的 `extract()` 里，GETSSH 没用它：插件解压是自己逐项写的，拒收链接，也不应用压缩包里的权限。升级是为了让依赖审计不再报红。
- `eaea435`：R33–R37 的界面部分，每条都有 spec，撤掉修复时对应的 spec 会失败（12 处逐一试过）。做法和表里写的一致，有几处细节：
  - R33：点"密码"时，有 `keyId` 才传 `keyId: null`；设置页只把 `authType === 'key'` 的服务器算作在用。
  - R34：`onSelectKey` 仍然丢掉输入框里没保存的密码，但有待清除的密码时传 `''`（清除），不再传 `undefined`（保留）。
  - R35：`current()` 要在采用列表之前判断，因为采用列表会让 `sessionsRevision` 变化。工作区切走再切回、应用锁定再解锁、列表被重新载入之后，返回的列表照样采用，只是不再显示提示。返回的是别的工作区、应用还锁着、正在切换工作区时，照旧丢掉。
  - R36：新加 `src/store/recoveryReminderStore.ts`，里面有两个标记：`unconfirmed` 表示生成过、还没确认保存；`visible` 表示恢复码正显示在屏幕上，这时不提醒。恢复码一生成，主进程返回成功就记下 `unconfirmed`，界面那时有没有显示出来都算。"待处理事项"里新加一行"恢复码还没确认保存"，只在设了主密码时出现。
  - R37：只开当前工作区。完成与否以 `security.status()` 为准：Touch ID 已开、工作区已经没有自己的密码、或者工作区已被删除，都算完成。提示出现时先查一次，主进程每次通知状态变化时再查，在设置里已经开好的工作区不再列出。
- 复核这次改动时又发现 3 处，已一起改好：
  - 强制更换主密码的对话框里生成的恢复码，也接上 R36 的提醒。
  - 把服务器的私钥文件导入 GETSSH 时，主进程在用户回答"移到废纸篓"之后，再检查一遍有没有服务器在用这个文件。问题出在这里：对话框开着时，窗口还在跑，可能存一次旧列表，又把服务器改回这个文件。返回给窗口的列表也改成对话框之后读的。
  - B4 的提示开着时，在设置里开了 Touch ID，提示里的那个工作区会马上消失。

### 交给 Codex：R38–R45 和官网 R32

- 先合并 `feat/master-key-store`（含 `eaea435`），在它上面改。
- 做法见上表。和 Claude 这次改动有关的两条：
  - R38：Claude 在"待处理事项"里新加的"重新生成恢复码"按钮，也会让 `recoveryRequest` 加一，一次性的处理要把它一起覆盖。
  - R39：判断"私钥选择改过"时，用保存时的 `session.keyId ?? null` 来比。R33 以后，点"密码"会把 `keyId` 设成 `null`。
  - R38 改完后：`SafeStorageTab` 里 `recoveryRequest` 打开的表单，`needsCurrent` 改成 `!!status?.appProtected`，和 `open()` 一致。然后去掉 `SecurityTab` 里"恢复码还没确认保存"那一行的 `appProtected` 条件，没设主密码时也提醒，`securityOverview.spec.tsx` 里对应的预期一起改。
- spec 里的服务器按真实数据带上 `keyId: null`，至少 R39、R40 的 spec 要这样写。
- 每条补一个 spec，撤掉修复时它要失败。交付时附上整套 `pnpm exec vitest run` 的原始输出。

## 10-20 负责人的决定和要做的事

**负责人定了**：
1. 删掉插件接口 `safeStorageEncrypt`：替代它的 `context.secrets` 10-11 就做好了。
2. 中文称呼用"您"。
3. MiSans 的许可协议原文放在官网，应用的设置里留一个入口，点击后打开官网上对应的那一节。
4. 开 dependabot。

**Claude 10-20 已做**：
- 删掉 `safeStorageEncrypt`：直接调用的插件和沙箱里的插件都删了（`PluginManager.ts`、`plugin-host.ts`、`pluginProtocol.ts`），类型定义也删了。旧插件调用它会报 `context.safeStorageEncrypt is not a function`。`docs/PLUGIN_SDK_INTERNAL_CN.md`、`docs/PLUGIN_SDK_INTERNAL.md` 已改成"3.0 删除了"。
- `docs/GETSSH_COPY_STYLE_CN.md` 第 6 节写了称呼的规则。`scripts/copy-lint.js` 加了一类"称呼"，会把"你"列出来。
- 打包附带的 `THIRD_PARTY_NOTICES.txt` 里，MiSans 两条后面写上了原文的地址：`https://getssh.realmcloud.net/en/legal/licenses#misans`。
- `.github/dependabot.yml`：每周一检查 Rust crate 和 GitHub Actions，PR 开到 `v3-next`。这个文件合进 `main` 以后才生效。

**交给 Codex**（和 R38–R45、R32 一起做）：

| 编号 | 位置 | 要做 |
|---|---|---|
| R46 | 应用 `src/**`，现在 19 处"你" | 改成"您"。写给 AI 模型的提示词不改：`utils/persona.ts` 的角色预设、`zh-CN.json` 的 `personaSystemPromptPlaceholder`。`ChatView.tsx:51` 用户消息的标签，改成"您"或者别的说法都行。spec 里对应的文字一起改。跑 `node scripts/copy-lint.js`，"称呼"一类里只能剩提示词那几处 |
| R47 | 官网，现在 68 处"你" | 同上，全部改成"您"。`copy-lint` 的"称呼"一类要清零 |
| R48 | 官网 `src/content/legal/licenses/zh.md`、`en.md` 的 MiSans 一节 | 补上小米 MiSans 字体许可协议的原文，从小米官方页面（<https://hyperos.mi.com/font/zh>）原样照抄，注明来源和版本或日期。英文页放原文（中文），前面用一句英文说明。这一节的锚点要是 `#misans`：打包附带的第三方声明里已经写了 `…/legal/licenses#misans`，请打开页面确认能跳到这里 |
| R49 | 应用 `src/components/settings/tabs/AboutTab.tsx` 的"合规"一节 | 在"开源许可"下面加一行"字体许可（MiSans）"，点击打开 `https://getssh.realmcloud.net/${languagePath}/legal/licenses#misans`，写法和上面那几行一样 |
| R50 | 官网 `src/content/sdk/zh.md`、`en.md` 的 6.1 节和第 8 节 | `safeStorageEncrypt` 改成"3.0 删除了"，照着应用仓库 `docs/PLUGIN_SDK_INTERNAL_CN.md` 和 `docs/PLUGIN_SDK_INTERNAL.md` 现在的写法；接口定义里那一行删掉 |

## 10-20 复查 R38–R50（应用 `706cc09`；官网 `19025cd`）和发布前最后一轮

**结果**：
- R38、R41、R42、R45、R46、R47、R48、R49、R50 做对了；
- 完整的 21 项检查都通过，整套测试 1056 个；
- 官网能构建，lint 通过，中英文许可页都有 `#misans`；
- MiSans 许可原文和小米官方 PDF 逐字对得上；
- "称呼"一类：应用只剩写给 AI 的 6 处提示词，官网 0 处。

**负责人希望这一轮改完就发布。** 下面每一条都写了具体做法。每条请补一个撤掉修复就会失败的 spec。

### 应用（只改 `src/**`）

| 编号 | 位置 | 问题 | 要做 |
|---|---|---|---|
| R51 | `ConnectForm.tsx` 的 `submit`（约 292–305 行） | **必须改。** R39 改出了三个问题：① 新建服务器时，选了私钥文件或库里的私钥，过了 400 毫秒再点"连接"，这台服务器不会被保存，重启就没了；用库里私钥的那种还会直接连不上，因为主进程按 id 找不到这台服务器。② 已保存的服务器，改完用户名、地址或私钥文件立刻连接，改动还在 400 毫秒的防抖里，`onUpdateSession` 只是发出保存，不等它完成，主进程按 id 读到的还是旧值。③ `keyId` 只在一边做了 `?? null`，这次运行里新建的服务器，以后每次连接都会先保存 | 改成下面这样，其余不动：<br>`const keyChanged = (readySession.keyId ?? null) !== (session.keyId ?? null);`<br>`const saveFirst = !readySession.isQuickConnect && (Boolean(session.isDraft) \|\| hasPendingUpdate \|\| keyChanged);`<br>`if (Object.keys(pendingClearsRef.current).length \|\| saveFirst) { 和现在一样 await savePending }`<br>`else if (readySession.isQuickConnect && hasPendingUpdate) onUpdateSession(identity.current.index, readySession);`<br>新建的、有未保存改动的、私钥选择改过的，都先保存，等保存完成再连接；什么都没改的已保存服务器直接连接，不保存。<br>spec：① 新建服务器，选私钥文件，过 400 毫秒点连接：`saveProfiles` 收到这条（`isDraft: false`），在它返回之前 `sshConnect` 不能被调用；② 同上，换成库里的私钥；③ 已保存的服务器，改用户名后 400 毫秒内点连接：同样要等保存完成；④ `keyId` 为 `undefined` 的已保存服务器，什么都没改直接连接：不调用 `saveProfiles`；⑤ 快速连接：不调用 `saveProfiles`。R33、R34、R35 的 spec 要照样通过 |
| R52 | `ConnectForm.tsx`（防抖）、`ConnectionPrivateKey.tsx:159` | 连接表单里刚输入口令、还在 400 毫秒防抖期间，"导入到 GETSSH"就能点。防抖到时会把导入前的旧列表存一遍，可能把服务器改回原文件 | `ConnectForm` 加一个状态 `autosavePending`：防抖开始时设为真，防抖执行、被 `submit`、`clearSecret`、`savePending` 取消时设为假。把它传给 `ConnectionPrivateKey`，和 `pendingSecretClear` 一样，为真时导入按钮不可用。spec：输入口令后立刻按钮不可用，400 毫秒后可用 |
| R53 | `SafeStorageTab.tsx:88` | R44 只在 `presenceEnabled` 变化时刷新，可 `presenceEnabled` 只表示主密码的 Touch ID。没有主密码时，工作区开了 Touch ID，这个值不变，设置页那一行还写"开启"。迁移提示最常见的就是这种情况 | 应用状态每次广播都刷新（`next.state !== previous.state`，并且 `phase` 还是 `ready`），**只调 `refresh()`，不要调 `invalidate()`**：`invalidate` 会清掉屏幕上的恢复码。spec：① 没有主密码，工作区有自己的密码，状态里它的 `presence` 从假变真、`presenceEnabled` 一直为假，那一行变成"关闭"；② 恢复码显示着的时候来一次广播，恢复码还在 |
| R54 | `MigrationPresenceNotice.tsx`；`App.tsx` 里的主网格（`zIndex: var(--z-app-chrome)`） | R43 只改了 z-index，可主网格自己是一个层级为 20 的层叠上下文，设置页、连接表单里的对话框（`SshKeysSection` 的 `z-[1000]`、`EncryptedBackupSection`、`ExportTab`、`ConnectForm.tsx:491`）都被限制在 20 以内，提示的 `z-40` 照样盖在它们上面 | 有模态对话框打开时隐藏提示：在 `document.body` 上用 `MutationObserver` 监听 `childList`、`subtree`，以及属性 `aria-modal`，看有没有 `[aria-modal="true"]`。同时检查所有全屏的对话框都带 `role="dialog" aria-modal="true"`。`rg 'fixed inset-0' src` 找出来的这些现在附近没有 `aria-modal`：`App.tsx:221`（高风险剧本）、`CommandCenter.tsx`、`ConnectForm.tsx:491`、`CreateWorkspaceModal.tsx`、`HostKeyVerificationModal.tsx`、`SecurityOverlay.tsx`、`UnlockVaultModal.tsx`；`SplitEngine.tsx:143` 先看是不是对话框。spec：页面里加一个 `aria-modal="true"` 的元素，提示消失；去掉以后提示回来，之前的状态不丢 |
| R55 | `MigrationPresenceNotice.tsx:47, 66-68` | 开了隐私模式时，系统弹出 Touch ID 或 Windows Hello 会让窗口失焦、触发模糊，进行中的"开启"请求被作废，失败的结果不会显示 | 隐私模糊时只隐藏，不作废：`hidden.current` 和 `invalidate()` 只看 `suppressed`；`privacyBlurred` 只影响渲染。spec：开始开启，进入模糊，请求返回失败，退出模糊后能看到错误提示 |

### 官网

| 编号 | 位置 | 要做 |
|---|---|---|
| R56 | 官网仓库 `docs/PLUGIN_SDK_3.0_ZH.md`、`docs/PLUGIN_SDK_3.0_EN.md`，`README.md:43`、`README_CN.md:43` | 这两份旧指南还把 `safeStorageEncrypt` 写成能用的接口，也没有 `context.secrets`，README 链到的就是它们。删掉这两个文件，README 的链接改到线上的 `/zh/sdk`、`/en/sdk`，这样只有一份 SDK 文档 |
| R57 | 官网 `zh.json:24`（`aiAnnouncement`）和 `announcements.spec.mjs:11` | 我写的 R32 那句不对："完整接管"模式不会逐条确认命令。改成：`GETSSH 3.0 预览版已支持通过客户端网关进行 AI 排障。代理模式下，AI 能否操作终端、执行命令前是否逐条确认，由您选择的模式决定。` spec 的正则一起改 |
| R58 | 官网 `package.json` | 加 `"test": "node --test src/dictionaries/*.spec.mjs src/content/**/*.spec.mjs"`，或者直接列出这 4 个文件。交付时附上 `npm test` 的原始输出 |
| R59 | 官网 `src/app/[lang]/(inner)/download/page.tsx`、更新日志 | 下载页现在全是 2.0 的文件。macOS 和 Windows 改成 3.0 预览版，Linux 还是 2.0：<br>- 版本号和标签按负责人定的写，暂定 `3.0.0-preview`，标签 `v3.0.0-preview`，见下面"发布"；<br>- 文件名和 2.0 的规则一样：`GETSSH-3.0.0-preview-arm64.dmg`、`GETSSH-3.0.0-preview.dmg`（Intel）、`GETSSH-Setup-3.0.0-preview-x64.exe`、`GETSSH-Setup-3.0.0-preview-arm64.exe`；<br>- 版本号和标签各只写一处，方便改；<br>- 安装包没有签名，页面上要写首次打开的办法：macOS 在应用上点右键选"打开"，Windows 在 SmartScreen 里点"更多信息"再点"仍要运行"；<br>- 更新日志的标题从"预计 2026-10-20 开放体验"改成实际日期 |

### 发布（Claude 和负责人）

- **版本号**：官网写的是 `3.0.0-preview`，应用现在是 `3.0.0-rc.1`。负责人定一个，Claude 改 `package.json`，标签用同一个。
- **顺序**：
  1. Codex 交付后，Claude 复查，跑完整检查，合进 `v3-next`，跑 CI；
  2. 负责人同意后，Claude 改版本号，合进 `main`；
  3. 负责人打标签，发布流程在 4 个平台上打包，生成一个草稿版本；
  4. 负责人检查草稿，下载页上的 4 个文件名都要在里面，然后发布。要不要标成 pre-release 由负责人定：标了以后，GitHub 的"最新版本"仍是 2.0；
  5. 官网合进 `main` 上线，要和发布同时，最晚紧跟着发布。应用"关于"页和第三方声明都链到官网的 `#misans`，下载页也要指向新文件。

## 10-21 发布前（Claude）

**R51–R59 复查**：做对了，完整检查和官网的测试、lint、构建都通过。

**发布当天 Claude 直接改了官网分支**（`codex/ui-store-copy`），Codex 合并时请留意：
- `a3c3ee2`：下载页"第一次打开"的说明。macOS 15 起，右键选"打开"已经不能放行没公证的应用，要去"系统设置 → 隐私与安全性"点"仍要打开"。之前那句是照我的 R59 写的，错在我。
- `7d484a7`：首页主按钮从"下载 v2.0.0"改成"下载 3.0 预览版"，3.0 的几节去掉"即将上线"，路线图改成已提供，SDK 页的标记改用 `common.previewBadge`，JSON-LD 的 `softwareVersion` 改成 `3.0.0-preview`。另加了一个 spec 守住这些说法。

**发布配置**（Claude）：
- 每台机器只打自己那种架构；
- macOS 应用改为临时签名（ad-hoc）；
- `check-package` 检查每个原生文件的架构；
- 4 个平台都跑打包后启动检查；
- Intel 版补上了 Swift 运行库的 rpath；
- 发布流程手动运行时只打包检查，打标签才生成草稿版本。

详见 `release.yml` 和 10-20、10-21 的提交。

**MiniMax 和通义千问 Qwen 接进界面**（Claude，负责人要求这次就带上）：
- 设置里可以选这两家，各有默认模型；两家都显示"服务地址"，切换服务商时清空地址；
- 两个适配器各加了一份按官方文档写的测试（`MiniMaxAdapter.test.ts`、`QwenAdapter.test.ts`），查出的问题已经修掉：
  - MiniMax：M3.1-Flash 不能关思考；无参数的工具调用；输入 token 从 `message_start` 读；流里的请求错误不再重试；文档写"请稍后重试"的 1039、2064、2066 会重试；200 但返回 JSON 错误时报出真正的原因；模型列表加上 M3.1-Flash，去掉已下线的 M2.1、M2；
  - Qwen：能输入图片的模型和带图片的请求走 multimodal-generation 接口，其余走 text-generation 并且纯文本发字符串（规则见下）；Qwen3.8 按所选强度发 `reasoning_effort`，思考预算上限 262144；思考模式下不强制指定工具；流里错误按 `:HTTP_STATUS` 行的状态码判断能否重试；SSE 格式的 HTTP 错误能读出错误码；统计思考 token。
- 复查后又修了：
  - Qwen 接口：文档写明"输入模态包含图片或视频的模型使用多模态接口，即使只传入文本也需要使用多模态接口"，走错接口每轮返回 400。按各型号详情页的输入模态：Qwen3.5 起的型号（含 qwen3.8-flash、qwen3.8-27b、qwen3.7-flash）都走多模态，只有 qwen3.7-max（含 -preview、-2026-05-17、-2026-05-20）和 qwen3.8-2.4t-a95b 是纯文本；VL、QVQ、audio 系列也走多模态。模型总览页把 qwen3.8-flash 只列在"文本生成"下，但它的详情页写的是 Image/Text/Video；
  - Qwen 的输出上限：文档只给 Qwen3.7-Max、Qwen3.5-Plus、Qwen3.5-Flash 及以后的型号，以及 kimi-k2.5、glm-5、MiniMax-M2.5、deepseek-v4 及以后的第三方型号写了 `max_completion_tokens`（不含带厂商前缀的"三方直供"型号），其余用 `max_tokens`；都不超过已知的最大输出；
  - MiniMax M3.1-Flash 按所选强度发 `output_config.effort` / `reasoning_effort`（原来一律按最深的 max 跑）；缓存命中的 token 从 `message_start` 读；
  - **所有服务商**：只读问答和感知助手两种模式会把"上下文上限"（默认 200K，最大 2M）当成输出上限发给模型，超过多数模型的最大输出。现在不再发，和两种执行模式一样由适配器自己决定；没选模型时由适配器用自己的默认模型，不再发 gpt-3.5-turbo；
  - 服务地址在离开输入框或按回车时才保存，原来每按一个键保存一次，模型列表会带着保存的 API 密钥去请求打到一半的地址；地址不是完整网址时不拉模型列表；
  - 没选模型时，聊天发出的模型和界面上显示的默认模型一致（`defaultModelFor`）。
- 没修、留在测试里标 `it.fails` 的：MiniMax 不认识的模型仍会带 `thinking` 字段；没有签名的思考块在下一轮不回放。
- 两家都没用真实密钥测过。负责人可以在开发版里填自己的密钥试一次。

**发布以后再做**：
- R51 还剩一个几毫秒的窗口：防抖刚触发、自动保存还在路上时点"连接"，主进程可能读到旧值。修法：`onUpdateSession` 返回保存的 Promise，`submit` 等它完成。
- ~~Windows 后台的自动更新检查用的是 electron-updater，发布里没有 `latest.yml`，所以不会提示新版本；"设置 → 关于"里的手动检查没问题。以后改成和 macOS 一样查 GitHub 的发布列表。~~ 已改（Claude，10-21）：两个平台的后台检查和手动检查都走 `services/updateCheck.ts`，启动时查一次，之后每 12 小时一次；去掉了 electron-updater。手动检查失败时显示原因，原来会说"已经是最新版本"。

**10-22 写 README 的 2.0 / 3.0 对比时，从代码里查到的问题**（都是读代码确认的，没有运行验证；README 里已经如实写了，没有回避）：
- 主进程（Claude）：
  - ~~**插件页面可以直接联网**：`getssh-plugin://` 注册时带 `bypassCSP`，返回的 HTML 没有 CSP 头，iframe 只有 `sandbox="allow-scripts"`。插件声明的 `net:fetch` 只管后端。修法：给插件页面的响应加 CSP（`connect-src 'none'` 等），或按来源拦截插件页面的网络请求。~~ 已改（Claude，10-26），见下面"10-26 插件页面的 CSP"；WebRTC 还挡不住（11-02 已改，见下面"11-02 插件页面不能再用 WebRTC"）。
  - **MCP 反向采样不用您选的服务商**：`setAiConfigProvider` 没有调用方，`resolveAiConfig` 落到 Gemini `gemini-2.5-flash`；"RASP 检查"调用的 `SecureCenter.checkSecurityRisk` 不存在。设置里的说明（"使用您配置的 AI 服务商和额度"）和代码不符。
  - **本地记忆没有排除当前对话**：`aiHandler` 把终端会话 id 当成 `excludeSessionId`，而 `ai_memory_vectors.session_id` 存的是对话 id。
  - **"启用 AI"开关只管浮动窗口和 AI 中心**：指令中心的 AI 和主进程都不检查它。
  - **审批执行模式下，`open_session` 不需要审批**，但提示词告诉模型要审批。
  - **"GETSSH 原生 MCP 服务"没有接上**：MCP 页给出 `getssh --mcp-server` 的配置片段，但主程序不处理这个参数。
  - **工作区隔离规则里只有"Disable SFTP File Transfers"生效**："Block Plaintext Protocols"默认打开，但 Telnet 照样能连；"Strict Host Key Checking"等其余规则也不生效。要么接上，要么从界面去掉。
  - "清空全部记录"只删列表里加载的对话（最多 2,000 个）。
- 界面（Codex）：
  - en-US 比 zh-CN 少 132 个键：英文界面里 `sidebar.editSession`、`autoStartSession`、`deleteSession` 等提示显示成键名，约 16 处显示中文（AI 中心的审批按钮、内置角色名、安全锁定的按钮等）。
  - `SecurityTab.tsx` 用到的 `security.autoLockTitle`、`security.hour` 在两种语言里都不存在。
  - `ConnectionPrivateKey.tsx` 让用户去"设置 → SSH"，实际的分页叫"连接与传输"。
  - 插件模式在下拉框里叫"隔离模式（兼容严格策略/普通策略）"，在安全页的汇总里叫"严格模式 / 常规模式"。
  - 浮动 AI 窗口的输入栏把两种智能体模式写成"半托管 (审批)""全托管 (Agent)"，和其他地方的"审批执行""自动执行"不一致。

## 10-26 插件页面的 CSP（Claude）

**改了什么**：
- `getssh-plugin://` 的每个响应都带一条 CSP，HTML、脚本、图片、SVG 和出错的回复都带（`electron/main/services/plugin/pluginPageProtocol.ts` 的 `pluginPageCsp`）：
  - 只能加载本插件目录里的文件，以及 `data:`、`blob:`；
  - `connect-src`、`frame-src` 只有本插件自己；
  - `form-action`、`base-uri` 都是 `'none'`；
  - 内联脚本和 `eval` 照常能用：这条 CSP 管的是页面能连到哪里，不管插件自己的代码怎么写。
- 去掉了这个协议的 `bypassCSP`。开着时，页面自己的 CSP 管不到这个协议的文件，一个插件的页面能加载另一个插件的脚本。主窗口的 CSP 本来就在 `frame-src` 里写了 `getssh-plugin:`，去掉以后 iframe 照常打开。
- 处理函数从 `index.ts` 挪进了上面这个文件，另外改了两处：
  - 路径检查收紧到本插件的目录。原来地址里写 `%2e%2e%2f` 就能读到别的插件目录里的文件；
  - 读不到文件时，回复里不再带本机的完整路径。
- **顺带修了一个 3.0.0-preview 安装包里就有的问题**：打包版的插件页面收不到主窗口发来的任何消息。
  - 原因：主窗口是 `file://` 页面，它发出的消息 `origin` 是 `"null"`，桥接脚本却拿 `location.ancestorOrigins[0]`（`"file://"`）去比。
  - 结果：`invokeBackend()` 的回复、`onBackendMessage()` 的推送、主题和语言的变化，全部被丢掉。
  - 开发版的主窗口是 `http://localhost`，所以一直没发现。

**测试**：
- `pluginPageProtocol.test.ts`，9 条。
- `npm run test:plugin-page`（`scripts/security/plugin-page-smoke.cjs`），用真实 Electron 跑：
  - 主窗口用 `index.html` 里的 CSP，插件页面放进和 `PluginPane` 一样的 iframe；
  - 探测页面试了 21 种外连：fetch、XHR、WebSocket、EventSource、sendBeacon、图片、外部脚本和样式、CSS 里的 `@import` 和背景图、字体、音视频、嵌套 iframe、嵌套页面跳转、meta refresh、SVG 文档、Worker、srcdoc、blob 和 data 页面、动态 import 等。本机的测试服务器一个请求也没收到；
  - 同一个页面去掉 CSP 再跑一遍，27 个请求都到了，说明这些探测确实能连出去；
  - 插件自己的脚本、样式、图片、JSON，以及桥接的 `invokeBackend()` 往返都照常能用。
- 这个冒烟测试已加进 `security-sandbox.yml`，macOS 和 Windows 都会跑。还没在 CI 上跑过。
- 逐一撤掉 8 处修复，每次都有对应的测试失败。
- 示例插件 `plugins/system-monitor` 在新 CSP 下显示正常，没有 CSP 报错。
- 整套 vitest：94 个文件，1343 个通过，另有 2 个本来就标着 `it.fails`。`test:plugin-isolation`、`test:plugin-network`、`test:plugin-sandbox`、`test:mcp-sandbox` 都通过。

**还没解决的**：
- ~~**WebRTC 挡不住**。页面仍能连到外部的 STUN（UDP）和 TURN（TCP）服务器，并通过 TURN 的用户名之类的字段带出数据。~~ 已改（Claude，11-02），见下面"11-02 插件页面不能再用 WebRTC"。当时试过、不行的办法：
  - CSP 管不到 WebRTC，Chromium 没有实现 `webrtc 'block'`；
  - `setWebRTCIPHandlingPolicy('disable_non_proxied_udp')` 只挡住 UDP，TURN 走 TCP 照样能连；
  - 在页面里删掉 `RTCPeerConnection` 也没用：插件嵌一个 srcdoc 子页面，就能拿到新的 `RTCPeerConnection`。
  - 要彻底关掉，只能等 Electron 提供开关，或者把插件页面从主窗口的 iframe 挪到单独的 `WebContentsView`。
- ~~**`renderer.js` 从来没有运行过**（读代码和实测都确认了）：~~ 已改（Claude，11-01），见下面"11-01 插件的 renderer.js 能运行了"。
  - ~~`PluginBridge.bootSandboxedPlugins` 对带 sandbox 的 iframe 调 `doc.open()`，主窗口没有这个权限，会抛 SecurityError。第一个插件就停了，后面的插件也都不跑。~~
  - ~~SDK 文档却写着 `renderer.js` 可以注册侧栏按钮和面板。~~
  - ~~修的时候不要改成 srcdoc，也不要用其他会继承主窗口 CSP 的写法：那样会带上主窗口的 `connect-src`（`localhost:*`、`*.openai.azure.com` 等）。要做成 `getssh-plugin://` 页面，让它也拿到插件页面的 CSP。~~
- ~~**README 下次发布时改**：README 写的是 3.0.0-preview 的实际情况，所以这次没动。到时要改 `README_CN.md` 和 `README.md` 的第 86 行（"可以直接联网"）、第 97 行（隐私一节里插件页面的说法）和对比表第 392 行。~~ 已改（Claude，10-29），随 3.0.0-preview.2 发布，见下面"10-29 发布 3.0.0-preview.2"。
- ~~**官网 SDK 文档（Codex）**：照 `docs/PLUGIN_SDK_INTERNAL_CN.md` 第 7 节新加的"页面能加载什么"同步，英文页照 `docs/PLUGIN_SDK_INTERNAL.md`。~~ 已同步（Claude，10-29），另在 `renderer.js` 一节注明它目前不运行。

## 10-28 依赖升级（Claude）

10-28 推送 `2b9de94` 后，Dependency Audit 报出 10-21 之后新公布的安全公告：npm 高危 12 个、中危 14 个、低危 2 个，Rust 2 个。

**升了什么**：
- Electron 44.5.1 → 44.10.0：
  - 44.9.1 起修了 GHSA-jr5w-w6x2-84p9（被盗用的 eMudhra 中间证书）；
  - 44.10.0 另修了 asar 包大小字段和文件长度对不上时的处理，Chromium 升到 152.0.7977.169，Node 升到 24.22.1；
  - 原生模块 ABI 还是 149，SQLCipher 和 node-pty 的预编译包不用换。
- undici：6.29.0 → 6.29.1，7.30.0 → 7.30.1，8.11.2 → 8.12.3。分别来自 node-gyp、`@electron/get`、jsdom，都不进安装包。
- fast-uri 3.1.8 → 3.1.9（electron-builder 里的 ajv），ip-address 10.7.2 → 10.7.5（`socks`，进安装包）。这两个是中危，和 undici 一样只是在原来的版本范围里升，`package.json` 只改了 Electron 那一行。
- Rust：
  - crypto-bigint 0.7.5 → 0.7.10（RUSTSEC-2026-0387，经 `p256` 进 `getssh-keystore`）；0.7.6–0.7.8 已被撤回；
  - ctutils 0.4.2 → 0.4.6（RUSTSEC-2026-0385，经 `aes-gcm` 进 `getssh-keystore`、`getssh-vault`）；
  - tokio 1.53.1 → 1.53.3（RUSTSEC-2026-0386，审计里是警告，不挡 CI）。没有跟着 `cargo update` 升到 1.54。

**检查**（本机 macOS arm64）：
- `pnpm audit --audit-level high` 通过，只剩 1 个中危（见下）。
- Rust 模块用 `scripts/build-native.js` 重新编译，9 个 `.node` 都能加载。
- cargo test：
  - keystore 70 条，其中 4 条 golden 测试：旧版本生成的密钥环、恢复码照样能打开；
  - store 122 条，vault 5 条；
  - CI 里那组 hardened 模块和 sandbox 启动器的测试。
- 整套 vitest 跑了 3 遍。第 1 遍 `sshKeyFiles.test.ts` 有 1 条失败，后 2 遍都是 1343 个全过。那条测试只用 ssh2 和 `node:crypto`，断言拒绝要在 1000 毫秒内完成（墙上时间），整套并行跑、机器负载高时会超时，和这次升级无关。
- 冒烟测试：插件隔离、插件页面、Sentinel、keystore 端到端（迁移、应用锁、2.0 导入、加密备份、回滚）都通过。
- 打包：`electron-builder --mac --arm64 --dir` 加 `check-package.cjs` 通过，打包后的启动检查也通过（Electron 44.10.0，11 个原生和运行时模块，getssh-store 用 Secure Enclave）。
- Windows 还没在这次升级上跑过，要等推送后的 Security Sandbox 结果。

**没升的**：
- ~~postcss-selector-parser 6.0.10（中危，选择器解析的复杂度问题）。`@tailwindcss/typography` 连最新的 0.5.20 也锁死这个版本，要升只能加 override。它只在构建 CSS 时处理我们自己的样式，不进安装包，这次没加。~~ 已改（Claude，10-29）：加了 override，升到 6.1.5，见下面"10-29 修 #205、Scorecard 的漏洞告警和一条偶发失败的测试"。
- ~~`sshKeyFiles.test.ts` 那几条墙上时间断言（1000 毫秒）在负载高时会偶发失败，可以改成测"派生函数没被调用"，不测时间。~~ 已改（Claude，10-29），见同一节。

## 10-29 发布 3.0.0-preview.2（Claude）

**版本号**：负责人定 `3.0.0-preview.2`，对外叫"3.0 预览版 2"（Preview 2）。
- 没用 `3.0.0-beta.2`：已装的 3.0.0-preview 拿自己带的 `compareVersions` 比版本，预发布标记逐段按字母比，`beta` 排在 `preview` 前面，会被当成旧版本。预览版用户收不到提示，"设置 → 关于"里手动检查也会说已是最新。拿标签上的代码实测过：`v3.0.0-preview.2` 比 `3.0.0-preview` 新（1），`v3.0.0-beta.2` 比它旧（-1）。
- 以后的版本号都要排在上一版后面：`3.0.0-preview.3`、`3.0.0-rc.1`、`3.0.0` 可以，`alpha`、`beta` 不行。
- 发布要设成 Latest，不能标成预发布：两个平台的检查都只看 GitHub 的 `releases/latest`，它不含草稿和预发布版本。

**改了什么**（`a8df52d`，main 和 v3-next 都快进到这里）：
- `apps/getssh-client/package.json`：版本号；`getsshRelease.stage` 改成 `Preview 2`，"关于"页标题显示"GETSSH 3.0 Preview 2"。
- `docs/release-notes/v3.0.0-preview.2.md`（中英文）、两份更新日志。
- README 两种语言各 16 处：版本、下载、发布说明链接；安全和隐私两节改成插件页面不能直接联网。"3.0 和 2.0 有什么不同"仍是两个标签的对比，这次变了的几行在括号里注明。
- 内部 SDK 文档：CSP 从 3.0.0-preview.2 起生效；`renderer.js` 一节注明它目前不运行。

**发布**：
- 标签 `v3.0.0-preview.2`，和上一版一样是附注标签。Release 运行 40923127811：4 个平台的构建、`check-package.cjs` 和打包后的启动检查都通过，生成了草稿。
- 草稿核对：4 个安装包加 `SHA256SUMS.txt`，文件名都对；`SHA256SUMS.txt` 和 GitHub 记录的 4 个摘要一致；正文就是发布说明文件。
- 2026-10-29 17:55（UTC）发布为 Latest。`releases/latest` 返回 `v3.0.0-preview.2`，5 个下载链接都返回 200。
- 推送后的 CI：main 和 v3-next 的 Security Sandbox、Dependency Audit 都通过。
- Scorecard 在 main 上失败，10-21 起每次都这样：工作流固定用 `gcr.io/openssf/scorecard-action:v2.3.1`，拉镜像时报"requires billing to be enabled"。要把 `ossf/scorecard-action` 升到从 ghcr.io 拉镜像的版本。

**官网**（`8317af2`，推到官网 main，由 Vercel 部署）：
- 下载页的 `VERSION` 改成 `3.0.0-preview.2`，标记和说明写"FUSION 预览版 2"、2026-10-29；首页 JSON-LD 的 `softwareVersion` 同步。
- 首页和下载页的 SEO 描述：原来还写着下载 2.0、3.0 预览版"计划"支持 macOS 和 Windows，改成 macOS 和 Windows 下载 3.0 预览版 2，Linux 下载 2.0。
- 更新日志加 3.0.0-preview.2；SDK 指南同步"页面能加载什么"，加了 `renderer.js` 的说明。
- `announcements.spec.mjs` 跟着改版本号，另加一条：更新日志要有两个预览版的条目。
- `npm test` 22 个通过，lint 和 `next build` 通过。
- 上线后核对（发布后约 5 分钟）：中英文的下载页、更新日志、SDK 指南和首页 JSON-LD 都是新内容，下载页的 4 个链接都指向 `v3.0.0-preview.2`。

**检查**（发布前，本机）：
- copy-lint：新发布说明和所有改动的行，0 处。
- vitest：compareVersions、updateCheck、systemHandler、AboutTab、pluginPageProtocol 5 个文件，37 个通过；`tsc -b` 通过。

**还没做的**：
- ~~WebRTC，见 10-26。~~ 已改（Claude，11-02），见下面"11-02 插件页面不能再用 WebRTC"。~~`renderer.js`~~ 已改（Claude，11-01），见下面"11-01 插件的 renderer.js 能运行了"。
- ~~Scorecard 工作流，见上。~~ 已改（Claude，10-29）：`ossf/scorecard-action` 升到 v2.5.0，镜像改从 `ghcr.io/ossf/scorecard-action` 拉。这个工作流只在 main 上跑，改动进了 main 才生效。

## 10-29 合并 Dependabot #207、#208（Claude）

两个都用合并提交并进 v3-next，保留 Dependabot 原来的提交，推送后 GitHub 会把 PR 标成已合并。

**#207：12 个 Cargo 小版本更新**（只改 Cargo.lock）
- 加密核心，用在 getssh-keystore、getssh-store、getssh-vault：
  - sha2 0.11.0 → 0.11.1：只改了 AArch64 后端加载常量的写法，输出不变；
  - zeroize 1.9.0 → 1.9.1：`Zeroizing` 的 Debug 输出不再显示内容，另修了一处可能读到未初始化内存的问题；
  - unicode-normalization 0.1.25 → 0.1.26。
- 插件解压：zip 9.0.5 → 9.1.1，间接带上 typed-path 0.12.3 → 0.13.0。9.1 改的是 `extract()`、`extract_with_options()` 和写入；getssh-unarchive 不用这些，自己逐项检查 `enclosed_name()`、符号链接和大小。typed-path 0.13 对 Windows 路径更严，`\\server\share` 算绝对路径。
- tokio 1.53.3 → 1.54.1：1.54 起 `BufReader` 或内存管道的容量为 0 会 panic，我们的代码里没有这类调用。
- napi 3.14.0 → 3.15.0：环境销毁时会等 Tokio 的线程结束。keystore 端到端测试里 Electron 照常退出。
- 其余：napi-derive、serde_json、cc、uuid、tree-sitter、libc，以及间接的 find-msvc-tools、napi-sys、napi-derive-backend、tree-sitter-language。

**#208：7 个 action 升大版本**
- checkout 4→7、setup-node 4→7、pnpm/action-setup 3→6、upload-artifact 4→7、download-artifact 4→8、action-gh-release 2→3、CodeQL 3→4，都改用 Node 24 运行。
- 对照了每个大版本的发布说明，和我们的用法有关的都没问题：
  - setup-node v5 曾给有 `packageManager` 字段的项目自动开缓存，v6 起只对 npm 开；
  - pnpm/action-setup v4 起，`packageManager` 和 action 里的版本不一致会报错，我们两处都是 11.2.2；
  - download-artifact v5 改的是按 ID 下载单个 artifact 的路径，我们按 `pattern` 加 `merge-multiple` 下载；v8 起摘要不符默认报错；
  - 新版的 action.yml 里，我们用到的参数都还在。
- PR 上的 Security Sandbox（macOS、Windows）和 Dependency Audit 已经用新的 checkout、setup-node、pnpm/action-setup 跑过，都通过。
- 还没跑过的：release.yml 里的 upload-artifact v7、download-artifact v8、action-gh-release v3，要等下一个标签（手动运行 release.yml 能先试上传，下载和建草稿只在打标签时跑）；Scorecard 里的 CodeQL v4 和 upload-artifact v7，要等下次推送 main。

**本机检查**（`96f8598`，macOS arm64）：
- 9 个原生模块用 `scripts/build-native.js` 重新编译，都能加载；两个 `index.d.ts` 照例还原。
- cargo test：keystore 70 条，其中 4 条 golden 测试，旧版本的恢复码和密钥环照样能打开；store 122 条；vault 5 条，其中 2 条 golden；hardened 那组 80 条；沙箱启动器 1 条。
- 冒烟测试：插件隔离、插件页面（21 种外连都被拦下）、Sentinel、插件网络网关、插件沙箱、MCP 沙箱、本地语义记忆、keystore 端到端都通过。
- 整套 vitest：94 个文件，1343 个通过，另 2 个本来就标着 `it.fails`。
- 打包：`electron-builder --mac --arm64 --dir` 加 `check-package.cjs`（267 项）通过；打包后的启动检查也通过（Electron 44.10.0，11 个原生和运行时模块，getssh-store 用 Secure Enclave）。

## 10-29 修 #205、Scorecard 的漏洞告警和一条偶发失败的测试（Claude）

三个提交，都在 v3-next：`0723e7e`、`37623ab`、`418521c`。

**#205：windows-future 0.3.2 → 0.100.0**（Dependabot，10-21 起在 Windows 上编译失败）
- 原因：windows-rs 9 月发的 0.100 只有 windows-core、windows-future 这些小 crate，`windows` 本身没发，最新还是 0.62.2。官方说明（microsoft/windows-rs#4867）写的是两个大包还要再测。windows-future 的类型只认构建它的那一版 windows-core，单独升到 0.100 以后，`windows` 0.62.2 返回的 `IAsyncOperation<UserConsentVerificationResult>` 就对不上了，报 5 个编译错误。本机用 `cargo check --target x86_64-pc-windows-msvc` 复现，和 CI 的一样。
- 改法（`0723e7e`，只动了 getssh-keystore）：去掉对 windows-future 的直接依赖。原来只拿它在 Windows Hello 验证里写出 `RequestVerificationForWindowAsync` 要的接口类型；现在这个调用和 `RequestVerificationAsync` 放在同一个 `match` 里，类型从后者的返回值推断出来。还是同一个类型、同一个接口 ID，调用的顺序也没变。windows-future 改由 `windows` 按它自己的版本带进来，Dependabot 就没有可以单独升的了。`Cargo.toml` 里写了原因。
- 推送到 v3-next 以后，Dependabot 下次运行时会因为依赖已经不在，自动关掉 #205。
- 以后 `windows` 发了 0.100，Dependabot 会提 `windows` 本身的 PR，到时再看 API 的变化。

**Scorecard 的 5 条漏洞告警**（`37623ab`）
- 4 条 js-yaml 不是 pnpm override 引起的误报，我 10-29 早些时候这么猜，猜错了。真正的来源是 getssh-sysprobe、getssh-unarchive、getssh-vault、sftp-stream 四个目录里的旧 `package-lock.json`，锁着 js-yaml 4.1.1。这几个目录早就在 pnpm 工作区里，依赖由根目录的 `pnpm-lock.yaml` 管。这些 npm 锁文件里的 `@napi-rs/cli` 还是 ^2.18 或 ^3.0，跟现在 package.json 里的 ^3.10.5 对不上，也没有脚本在这些目录里用 npm。`rust-core/` 下这样的 6 份都删了，理由和当初删根目录那份一样（见 `docs/dependency-upgrade-plan.md`）。
- postcss-selector-parser：在 `pnpm-workspace.yaml` 加 override `postcss-selector-parser@^6: ^6.1.5`，修 GHSA-rj75-hqrm-r3gf。改前改后各构建一次，生成的 CSS 逐字节相同，里面有 typography 生成的 514 处 `.prose` 规则。
- 用 OSV（Scorecard 查的就是它）查了剩下两份锁文件：`pnpm-lock.yaml` 的 736 个包、`Cargo.lock` 的 194 个 crate。改前 1 个漏洞，就是 postcss-selector-parser；改后 0 个。`pnpm audit` 也从 1 个中危变成 0 个。Scorecard 要等推送 main 后才会更新。

**`sshKeyFiles.test.ts` 偶发失败**（`418521c`）
- 三条测试原来要求"拒绝要在 1000 毫秒内完成"，以此证明没有先跑密钥派生。整套并行跑、机器负载高时会超时。
- 这个限制其实也抓不到问题：这台机器上 5,000,000 次 PBKDF2 用不了半秒。临时在实现里加一行"先解密、再检查上限"，旧测试 14 条照样全过。
- 现在改成数调用：监视 `crypto.createPrivateKey` 和 ssh2 的 `parseKey`，带密码的调用才会跑 PBKDF2 或 bcrypt。被拒的文件必须是 0 次；接着读一个正常文件，必须正好 1 次，说明监视确实生效。同样的临时改动，新测试有 2 条失败。

**检查**（本机 macOS arm64）：
- Windows 目标（`--target x86_64-pc-windows-msvc -p getssh-keystore --all-targets`）：`cargo check` 和 `cargo clippy -- -D warnings` 通过。getssh-store 要编译 SQLite 的 C 代码，需要 Windows SDK，Mac 上没法交叉检查；它的代码没用到 windows-future。
- macOS：keystore 的 cargo test 70 条通过。
- `pnpm install --frozen-lockfile`、`tsc -b` 通过；整套 vitest 连跑 3 遍，都是 94 个文件、1343 个通过，另 2 个本来就标着 `it.fails`。
- 没重新打包：CSS 逐字节相同，JS 依赖和 macOS 上的原生模块都没变。
- ~~还没在 Windows 上真跑：要等推送后 Security Sandbox 在 windows-2022 上编译，并跑 keystore 和 store 的测试。Windows Hello 验证这条路径 CI 跑不到；这次只改了类型的写法，调用和类型都没变。~~ 已跑（10-29 推送后的 Security Sandbox，运行 40956774940）：windows-2022 上重新编译了 getssh-keystore，keystore 74 条、store 121 条测试通过。Dependabot 推送后自己关掉了 #205。

## 11-01 插件的 renderer.js 能运行了（Claude）

**原因**（见 10-26）：`PluginBridge.bootSandboxedPlugins` 对 `sandbox="allow-scripts"` 的 iframe 调 `doc.open()`。这个 iframe 的源是不透明的，和主窗口不同源，Electron 报 "Can only call open() on same-origin documents"。第一个插件就抛错，后面的插件也不跑。新的冒烟测试对旧代码复现了这条报错。

**改了什么**：
- 主进程（`pluginPageProtocol.ts`、`PluginManager.ts`）：
  - `get-plugin-renderers` 不再把 `renderer.js` 读出来发给窗口，改为返回每个插件的启动页地址 `getssh-plugin://<插件目录>/?renderer=<路径>`。只回答已知窗口，开机的插件扫描完才回答。
  - 协议处理函数为这个地址生成页面：先放 `window.GETSSH` 桥接脚本，再用 `<script src>` 加载插件目录里的 `renderer.js`。响应带插件页面的 CSP（`pluginPageCsp`），和插件的其他页面相同。没有用 srcdoc 或 about:blank，所以不会带上主窗口的 `connect-src`。
  - `renderer` 只接受插件目录里的相对路径，带 `..`、绝对路径、反斜杠或盘符的都拒绝；主进程再用 realpath 确认文件在插件目录里，经符号链接指到外面的也拒绝。有问题的插件只记一条警告，不影响别的插件。
  - 这个页面里 `invokeBackend()` 立刻 reject，原来会一直等下去；`getLocale()` 一开始就返回界面语言（窗口用 `locale` 参数传进来，只接受语言标签）。
  - 删掉了 renderer 内容的缓存 `_rendererContentCache`。它每个插件最多 8 MiB，还会跟着 `get-plugin-list` 发给窗口。
- 窗口（`PluginBridge.ts`）：
  - 每个插件一个隐藏的 `sandbox="allow-scripts"` iframe，`src` 是上面的地址。每个插件单独 try/catch。
  - 安装、卸载改变插件列表时同步：新插件马上启动；卸载的插件，iframe 和侧栏按钮一起移除。多次调用按顺序执行，晚到的旧列表不会把已卸载的插件加回来。
  - 侧栏按钮的点击发回注册它的页面。原来发给文档里第一个同 ID 的 iframe，而打开的面板排在隐藏 iframe 前面，点击会发错地方。
  - `registerPanel` 只接受本插件自己的 `getssh-plugin://<name>/` 页面。`panelId` 必须是不超过 128 个字符的字符串，标题转成字符串、截到 128 个字符。原来不检查类型，标题传一个对象，React 渲染标签页时会出错。
  - 页面加载完时发一次当前主题和语言。
- 侧栏（新增 `PluginSidebarActions.tsx`，放在 `ContextSidebar` 的"新建连接"上方）：
  - 6 月的界面改版（`d16721f`）删掉了渲染 `sidebarActions` 的代码，此后注册的按钮只进了 store，界面上看不到。现在重新显示。
  - 插件的 SVG 不插进主窗口的 DOM，只当 CSS mask 的图片，用文字颜色填充。`svgSanitizer` 是黑名单，挡不住 `<a href="javascript:…">`；主窗口的 CSP 又允许内联脚本，用 innerHTML 插入的话，点一下按钮就能在拿得到 `window.electronAPI` 的主窗口里执行代码。
  - 这是 `src/**` 下的界面改动，样式照现有侧栏写，Codex 可以再调。
- store：侧栏按钮记下所属插件；同一个 ID 再注册时原地替换，不再挪到最后。
- SDK 文档两种语言：去掉"目前不运行"的说明，写清 `renderer.js` 在哪里运行、受什么限制、出错时怎么查，以及 `renderUrl` 的新限制和侧栏按钮的位置。

**测试**：
- vitest 新增 20 条：`pluginPageProtocol.test.ts` 6 条、`PluginBridge.spec.ts` 9 条、`PluginSidebarActions.spec.tsx` 4 条、`PluginManager.renderers.test.ts` 1 条。
- 逐一撤掉 15 处修复，每次都有对应的测试失败。
- `npm run test:plugin-renderer`（新加，`scripts/security/plugin-renderer-smoke.mjs` 和 `.cjs`），用真实 Electron 跑：
  - HOME 和 USERPROFILE 指向临时目录，Electron 带 `--use-mock-keychain`。
  - 从源码打包真实的 PluginBridge、pluginStore、sessionStore 和协议处理函数，只替换 appStore 和 workspaceStore；测试窗口用 `index.html` 的 CSP。
  - 9 个测试插件。排在最前的 3 个：一直不返回、有语法错误、注册一个按钮后抛异常。接着是 alpha（SDK 文档的示例）、beta（脚本在子目录里，文件名带空格）、leaky（从 `renderer.js` 往本机的测试服务器外连）。最后 3 个不会启动：renderer 文件不存在、路径跑出插件目录、没有 renderer。
  - 结果：6 个 iframe 启动，注册了 6 个侧栏按钮和 2 个面板；点 alpha 和 beta 的侧栏按钮，会话 store 里开了两个面板标签页。alpha 把 beta 的页面注册成自己的面板，被拒绝。
  - 13 种外连（fetch、XHR、WebSocket、EventSource、sendBeacon、图片、外部脚本和样式、动态 import、Worker、嵌套 iframe、srcdoc、blob 页面）一个也没到测试服务器；去掉 CSP 再跑一遍，13 个都到了。
  - 对旧的 `PluginBridge.ts` 跑，失败在 "Can only call open() on same-origin documents"。
  - 已加进 `security-sandbox.yml`，macOS 和 Windows 都会跑。~~还没在 CI 上跑过。~~ 11-01 推送后已跑（运行 41349027821），两边都通过。
- 整套 vitest：96 个文件，1363 个通过，另 2 个本来就标着 `it.fails`。这个 worktree 原来没有编译原生模块，`OceanSentinel.test.ts` 和 `LlmGateway.metrics.test.ts` 要用真实的 ocean-sentinel，先用 `scripts/build-native.js` 编了 9 个模块（照例还原了两个 `index.d.ts`）再跑。
- `tsc -b` 通过；`test:plugin-page`（21 种外连被拦下，对照组 27 个请求都到了）、`test:plugin-isolation` 通过。三个冒烟测试都在临时 HOME 和 USERPROFILE 下跑。

**还没做的**：
- README 两种语言对比的是已发布的两个标签，里面没有 `renderer.js` 不运行的说法。对比表"插件页面"一行等下次发布时再补。官网 SDK 指南、`docs/release-notes/v3.0.0-preview.2.md` 和两份更新日志写的是 3.0.0-preview.2 的情况，也等下次发布时改。
- 一直不返回的 `renderer.js`：每个插件的沙盒 iframe 在单独的进程里（实验里主窗口和两个插件各一个 PID），主窗口照常响应，别的插件照常注册。但这个 iframe 一直算"加载中"，`webContents.isLoading()` 会一直是 true，`did-stop-loading` 不会再触发。主进程现在只用 `ready-to-show`，不受影响；以后有代码要等页面加载完，要考虑这一点。冒烟测试也因此在页面加载完以后才启动插件，和应用一样：加载完以前加进来的 iframe，页面的 load 要等它们。
- ~~同名重装（更新插件）时，主进程 `installedPlugins` 里还是旧的 Manifest，重启才更新，这是原有问题。新版本如果换了 `renderer` 路径，按钮会消失到下次启动。~~ 已改（Claude，11-01），见下面"11-01 更新插件后马上换成新版本"。
- 侧栏收起时不显示插件按钮。
- ~~Windows 上的冒烟测试要等推送后的 CI。~~ 已跑（11-01，运行 41349027821），通过。

## 11-01 更新插件后马上换成新版本（Claude）

**原来的问题**：安装同名的新包（更新插件）时，`commit-plugin-install` 只在列表里没有这个插件时才把它加进去，`installedPlugins` 留着旧的 Manifest，要重启才更新：
- 设置里的插件列表一直显示旧版本号；
- `get-plugin-renderers` 用旧的 `renderer` 路径，新版本换了路径的话，侧栏按钮会消失到下次启动；
- 旧版本的后端被停掉，新版本的后端要重启才运行，这期间插件页面调 `invokeBackend()` 都失败。

**改了什么**：
- `commit-plugin-install` 在原位置换上新的 Manifest，列表顺序不变。
- 主进程记下每个插件在这次运行里装了几次，放进 renderer.js 启动页的地址（`&install=<次数>`）。窗口发现某个插件的地址变了，就移除旧的 iframe 和它注册的侧栏按钮，用新地址重新打开，新的 `renderer.js` 马上运行。其他插件的 iframe 不动。
- 旧版本的后端如果正在运行，换完文件以后调 `reloadPlugin()`，按当前的插件运行模式用新文件启动（安全模式下照旧不启动）。新装的插件不变，后端要到下次启动 GETSSH 才运行。
- SDK 文档两种语言：第 4 节和第 10 节写明更新以后会怎样。

**测试**：
- vitest 新增 3 条：`PluginManager.renderers.test.ts`（列表原位替换、地址带上安装次数、在运行的后端重启、没在运行的不启动）、`PluginBridge.spec.ts`、`pluginPageProtocol.test.ts` 各 1 条；已有的启动页测试里另加了一段。
- 冒烟测试加了一步：改写磁盘上 alpha 的 `renderer.js`，用新的安装次数重新同步。新 iframe 跑的是新脚本，没有用缓存里的旧脚本；alpha 旧的侧栏按钮被移除，其他 5 个插件的 iframe 还是原来那个。
- 逐一撤掉这次的 5 处改动，每次都有对应的测试失败；撤掉窗口那处时，冒烟测试也失败。
- 整套 vitest：96 个文件，1366 个通过，另 2 个本来就标着 `it.fails`。`tsc -b` 通过；`test:plugin-renderer`、`test:plugin-page`、`test:plugin-isolation` 在临时 HOME 和 USERPROFILE 下通过。

**还没做的**：
- 已经打开的旧版本面板标签页不会自动刷新，关掉重开才是新页面。
- `reload-plugins`（切换插件运行模式时调用）先清空 `installedPlugins` 再重新扫描，扫描期间读到的列表不全。现在没有代码在这时读它，以后加的话要注意。

## 11-01 复查并合并 renderer.js 的两个提交，给插件通知加限制（Claude）

`2455843`、`3cbee01` 复查后合进 v3-next，后面接着 `aea0dad`（通知限制）。

**复查看过的地方**：
- 启动页：`renderer` 路径在列表阶段用 realpath 确认在插件目录里，协议处理函数再按原有规则查一遍；`locale` 只接受语言标签；`<script src>` 逐段编码；响应带插件页面的 CSP。
- `get-plugin-renderers` 只回答已知窗口。插件目录只来自扫描 `userData/plugins` 和安装时的 `getSecurePluginPath()`，按文件夹名拼出的地址指向的就是这个插件。
- 窗口：插件身份取自发消息的 iframe，嵌套子页面发来的消息不认；面板只接受本插件的页面；侧栏图标只当 CSS mask，SVG 不进主窗口的 DOM。
- `PluginPane` 只认自己那个 iframe，插件页面的桥接脚本只认 `window.parent`：隐藏 iframe 调不到后端，也伪造不了发给别的插件页面的消息。
- `3cbee01`：安装次数按 `name` 记、按文件夹名查，`getSecurePluginPath()` 直接用 `name` 当文件夹名，是同一个值；`reloadPlugin()` 从磁盘读新的清单，照启动时的规则检查 `lifecycle` 和安全模式。
- 安全模式在界面上写的是"不执行后端插件"。`renderer.js` 是前端代码，和插件页面一样在安全模式下也运行，跟这个说法一致。
- 在 renderer 会话的 worktree 里，对 `2455843` 重跑了它报告的检查：整套 vitest 96 个文件、1363 个通过；`tsc -b`；三个冒烟测试，`test:plugin-renderer` 输出 `{"started":6,"sidebarActions":6,"panelsOpened":2,"blocked":13,"controlReached":13}`。

**插件通知加了限制**（`aea0dad`）：
- 原来页面的 `showNotification` 不限频率和长度，后端经 RPC 的 `notification.show`、`host.notify` 也只查长度。`renderer.js` 从启动起就在后台运行以后，插件不用等用户打开任何东西，就能以 GETSSH 的名义随意弹通知。
- 现在一个插件 30 秒内最多 3 条，标题前加 `[插件 name]`，标题最多 256 个字符、正文最多 4096 个字符。页面（`PluginBridge.ts`）和隔离运行的后端（`PluginManager.ts`）各自计数：页面多出的丢掉并在控制台警告，超长的截掉；后端多出的调用 reject，超长的照旧 reject。
- 不受限的：开发者模式的插件（在主进程里运行，本来就能直接弹通知），以及插件读剪贴板时 GETSSH 自己弹的提醒。
- SDK 文档两种语言写明了规则（6.1 和页面那一节）。
- 新增 4 条测试：`PluginBridge.spec.ts`、`PluginManager.test.ts` 各 2 条。分别撤掉页面的限频、页面的标题前缀、后端 `host.notify` 的限制，每次都有测试失败。

**检查**（本机 macOS arm64，三个提交合在一起）：
- 整套 vitest：96 个文件，1370 个通过，另 2 个本来就标着 `it.fails`。
- `tsc -b` 通过；`test:plugin-renderer`、`test:plugin-page`（21 种外连被拦下）、`test:plugin-isolation` 通过。

**还没做的**：
- ~~Windows：推送后看 Security Sandbox，新的 `test:plugin-renderer` 会第一次在 CI 上跑。~~ 已跑（11-01 推送 `94e77b3` 后的 Security Sandbox，运行 41349027821）：macos-15 和 windows-2022 上 `test:plugin-renderer` 都输出 `{"started":6,"sidebarActions":6,"panelsOpened":2,"blocked":13,"controlReached":13}`，和本机一样；`test:plugin-page`、`test:plugin-isolation` 也通过，windows-2022 上打包后的启动检查通过。Dependency Audit（运行 41349027781）通过。
- 官网 SDK 指南里的通知规则，和 README、发布说明一起等下次发布时改。
- ~~已知的 WebRTC 外连现在启动时就能触发：每个插件的 `renderer.js` 一启动就在隐藏 iframe 里运行，不用用户打开面板。这个 iframe 里拿不到用户数据（`invokeBackend()` 直接 reject，也碰不到主窗口），只能拿来"报到"。见 10-26 和 WebRTC 那个会话。~~ 已改（Claude，11-02），见下面"11-02 插件页面不能再用 WebRTC"。
- 卸载插件时，它注册的面板和已经打开的面板标签页不会清掉（原有问题）。
- 侧栏收起时不显示插件按钮（见上面 renderer.js 一节）。

## 11-02 插件页面不能再用 WebRTC（Claude）

负责人 11-02 定了三步，这一节是第 1 步：
1. 插件页面加防护：响应头、页首脚本、SVG 的 sandbox、关掉 WebRTC 的 UDP（这一节）；
2. renderer.js 的隐藏 iframe 挪进主进程建的独立 WebContents，每个插件一个 session；
3. 可见的插件页面也挪出去。界面部分归 Codex。

**实测的现状**（Electron 44.10.0，Chromium 152）：插件页面能用 WebRTC 连到 STUN 和 TURN 服务器（UDP、TCP、TLS），能让远端候选（`addIceCandidate()` 加的，或直接写进 SDP 的）收到 ICE 连通性检查，检查里带着页面自己定的用户名；候选和 TURN 服务器写主机名时还会查 DNS。插件页面本身、它的 srcdoc 子页面、它目录里的 SVG 文档都一样。

**改了什么**（`pluginPageProtocol.ts`、`index.ts`）：
- 插件的 HTML 页面和 renderer.js 启动页，成功的响应加 `Connection-Allowlist: (response-origin);webrtc=block`（Chrome 152 起支持）。Chromium 去掉页面给的 ICE 服务器，`addIceCandidate()` 不生效，srcdoc 子页面继承这个头。`(response-origin)` 放行插件自己的 `getssh-plugin://<插件目录>`；空列表 `()` 会把插件嵌套自己的页面也挡住。
- **这个头只加在页面上**。实测：插件页面用 iframe 打开插件目录里一个 `.bin`（按 `application/octet-stream` 返回，变成下载），只要下载响应带了这个头，Electron 44 主进程就 SIGSEGV 崩溃，6 次运行 6 次都崩；下载响应不带就不崩。脚本、样式、图片、下载和出错的回复都不加。没给 Electron 报这个崩溃（负责人还没同意）。
- 每个 HTML 页面和启动页的最前面（doctype 后面）加一段脚本，删掉 `RTCPeerConnection` 和 `webkitRTCPeerConnection`，比插件自己的任何脚本都先运行。原因：Chromium 152 对带这个头的页面只去掉 ICE 服务器，直接写进 SDP 的远端候选照样收到连通性检查，候选里的主机名照样查 DNS。
- SVG 响应的 CSP 后面加 `sandbox`。SVG 当图片用不受影响；在 iframe 里当文档打开时不运行脚本，页首脚本管不到它。
- `index.ts`：`disableWebRtcUdp(app)`，此后创建的每个 WebContents 都用 `disable_non_proxied_udp`，WebRTC 不走 UDP。GETSSH 自己不用 WebRTC。第 2、3 步新建的 WebContents 也会自动带上。
- srcdoc 子页面能拿到新的 `RTCPeerConnection`，但它继承了这个头。Chromium 152 里它一新建，浏览器就拒绝给它 mDNS 接口，结束这个插件的渲染进程，一个包也没发出去。插件页面和主窗口不在同一个进程，主窗口照常。
- Chromium 主干 10-08 合入的 change 8485457（M157 起）改成给这种页面接空的 P2P 和 mDNS 实现：不建 socket、不查 DNS，也不再结束进程。Electron 45（Chromium 156）不含，Electron 46（Chromium 160）应该包含，到时只靠这个头就够，升级时重跑冒烟测试。

**影响**：
- 插件页面和 renderer.js 里用不了 WebRTC。SDK 文档两种语言"页面能加载什么"一节写明了。示例插件 system-monitor 不用 WebRTC。
- 桥接（`invokeBackend()`、`onBackendMessage()`）、主题和语言同步都走 postMessage，不受影响；PluginPane 布局、renderer.js 的启动和更新后重建都不变。
- 被结束进程的插件 iframe 会一直算"加载中"，和 11-01 记的"一直不返回的 renderer.js"一样；主进程没有等页面加载完的代码。

**测试**（本机 macOS arm64；HOME、USERPROFILE 指向临时目录，Electron 带 `--use-mock-keychain`）：
- `pluginPageProtocol.test.ts`：新增 4 条，改了 6 条，共 20 条。查页面和启动页带头、页首脚本在 doctype 后面（有 BOM、注释、没有 doctype 时位置也对）、脚本和样式和下载和出错的回复不带头、SVG 带 `sandbox`、`disableWebRtcUdp`。
- 新增 `scripts/security/webrtc-probe.cjs`，两个冒烟测试共用：11 种 WebRTC 探测，每种一个本机端口：STUN；TURN 的 UDP、TCP、TLS；用主机名写的 TURN；`addIceCandidate()` 加的 UDP、TCP 候选；SDP 里写的 UDP、TCP 候选和主机名候选。主机名用 `--host-resolver-rules` 指到 127.0.0.1。
- `test:plugin-page`：在插件页面、插件的 SVG 文档、另一个插件的 srcdoc 子页面里各跑一遍。有防护时 33 个探测一个都没到，插件页面里 `RTCPeerConnection` 不存在；对照组去掉 CSP、这个头、页首脚本和 SVG 的 `sandbox`，窗口改回能用 UDP，33 个都到了。另外新加了几项：主题和语言能收到；打开 `.bin` 下载的 iframe 不崩、也不当网页运行；新窗口带着 WebRTC 策略。原有 21 种外连照样被挡。输出 `{"blocked":21,"controlReached":27,"webrtcBlocked":33,"webrtcControlReached":33}`。
- `test:plugin-renderer`：leaky 的 renderer.js 加了同样的 11 种探测。输出 `{"started":6,"sidebarActions":6,"panelsOpened":2,"blocked":13,"controlReached":13,"webrtcBlocked":11,"webrtcControlReached":11}`。
- 逐一撤掉改动：
  - 撤掉这个头：vitest 3 条失败；`test:plugin-page` 失败，srcdoc 子页面的 6 个 TCP 探测到了。`test:plugin-renderer` 照样通过，它只测启动页本身，由页首脚本管。
  - 撤掉页首脚本：vitest 6 条失败；两个冒烟测试都失败，SDP 里的 TCP 候选和主机名候选到了。
  - 撤掉 SVG 的 `sandbox`：vitest 1 条失败；`test:plugin-page` 失败，SVG 文档新建 `RTCPeerConnection` 时 Chromium 结束了插件进程，探测页没能报告。
  - 撤掉 UDP 策略：vitest 1 条失败；`test:plugin-page` 失败（新窗口的策略检查）。
  - "下载响应不带这个头"只有单元测试管，没在冒烟测试里撤：撤掉会让 Electron 主进程崩溃，macOS 下次启动 Electron（包括负责人的开发版）可能弹"是否重新打开窗口"。
- 整套 vitest：98 个文件，1391 个通过，另 2 个本来就标着 `it.fails`。`tsc -b`、`vite build` 通过；`test:plugin-isolation`、`test:plugin-network`、`test:plugin-sandbox`、`test:local-memory`、`test:sentinel`、`test:mcp-sandbox` 通过。原生模块用 `scripts/build-native.js` 编的，两个 `index.d.ts` 已还原。

**复查后修的**（11-02，在 `183d924` 后面的第二个提交）：
- 页首脚本插的位置。原来的规则一直找到下一个 `-->` 才算注释结束，和 HTML 解析器不一样：`<!-->`、`<!--->` 本身就是完整的空注释，`--!>` 也能结束注释。页面开头用这三种写法，规则就把插件自己的 `<script>` 当成注释的一部分，页首脚本插到它后面，插件的脚本先运行，`RTCPeerConnection` 还在。复查时发现，本机复现了。
- 现在照 HTML 的规则认：空白只认 HTML 的五个字符；注释按解析器的规则结束；`<?xml ...?>`、`<!x>`、`</ x>` 这类 bogus comment 到第一个 `>` 结束，也跳过。doctype 前面有 `<?xml ...?>` 的页面，页首脚本插在 doctype 后面，不再把页面变成怪异模式。
- vitest 新增 4 条，这个文件共 24 条：
  - 三种注释写法各接一个 `<script>`，页首脚本在它前面；
  - bogus comment 和 HTML 的空白；
  - 用 jsdom（底层是照 HTML 标准解析的 parse5）读 400 个由各种怪写法拼成、结尾是插件脚本的页面：解析结果里页首脚本必须是第一个脚本、是 `<head>` 的第一个元素，页面的标准或怪异模式不变，插件的脚本一个不少。
  - 把旧规则放回去，这 4 条都失败。
- `test:plugin-page` 新加两个插件：
  - 页面以 `<!-->` 开头，接着是它自己的 WebRTC 探测脚本，`<head>` 在后面（桥接脚本插在那里）。有防护时这个脚本里没有 `RTCPeerConnection`，11 个探测一个都没到；对照组都到了。放回旧规则，SDP 里的 TCP 候选和主机名候选到了，测试失败。
  - 页面嵌一个没有 src 的子 iframe（about:blank），用 `frame.contentWindow.RTCPeerConnection` 新建。两轮都是 SecurityError：这个子页面和建它的沙盒插件页面不同源，页面拿不到它的构造函数，对照组也一样。输出里照实记下。
  - 输出：`{"blocked":21,"controlReached":27,"webrtcBlocked":44,"webrtcControlReached":44,"aboutBlank":{"policy":"error: SecurityError","control":"error: SecurityError"}}`。
- 给第 2 步记下（复查的提示）：独立的 WebContents 有自己的 preload，可以在页面脚本运行之前，在页面的主环境里删掉 `RTCPeerConnection`，不靠解析 HTML；HTML 里的页首脚本留着当第二道。
- 整套 vitest：98 个文件，1395 个通过，另 2 个本来就标着 `it.fails`。`tsc -b`、`vite build`、`test:plugin-page`、`test:plugin-renderer`、`test:plugin-isolation` 通过。

**还没做的**：
- Windows：`security-sandbox.yml` 在 macOS 和 Windows 上跑这两个冒烟测试，要推送后看 CI。不确定的一点：Windows 上 WebRTC 从网卡地址发往 127.0.0.1 的 UDP 能不能到，对照组要收到。到不了的话，UDP 测试端口改成听本机网卡地址。
- ~~第 2 步~~ 已做（Claude，11-04），见下面"11-04 renderer.js 挪进主进程建的 WebContents"。第 3 步还没做。
- WebRTC 以外的 DNS 查询（比如 `<link rel="dns-prefetch">`）没测。
- 给 Electron 报下载崩溃，等负责人决定。
- README 两种语言对比表"插件页面"一行、官网 SDK 指南、发布说明，等下次发布时一起改。

## 11-04 renderer.js 挪进主进程建的 WebContents（Claude）

11-02 定的三步里的第 2 步。第 1 步见上面"11-02 插件页面不能再用 WebRTC"。

**改了什么**：
- 新文件 `electron/main/services/plugin/pluginRendererHost.ts`。每个有 renderer.js 的插件，主进程给它建一个 `WebContentsView`，不放进任何窗口。打开 `sandbox` 和 `contextIsolation`，关掉 `nodeIntegration`，不能用 `<webview>`，`alert()` 之类的对话框不弹。页面还是第 1 步的 renderer.js 启动页，CSP（带 `sandbox allow-scripts`）、`Connection-Allowlist` 和页首脚本都在。
- 每个插件一个只在内存里的 session（分区名 `getssh-plugin-renderer:<插件>`，不带 `persist:`）：
  - 代理设成 `http://127.0.0.1:1`，`proxyBypassRules` 是 `<-loopback>`，连本机也要走这个代理；
  - `webRequest` 只放行 `getssh-plugin:`，别的请求都取消；
  - 权限请求、权限检查、设备权限都拒绝；
  - 下载都取消；
  - 这个 session 的 `getssh-plugin://` 只给这个插件目录里的文件，别的插件的文件返回 404。
- WebContents 上：`window.open` 都拒绝；主框架的导航在 `will-frame-navigate` 里拦下（Electron 44 对不在窗口里的 WebContentsView 不发 `will-navigate`）。页面要是还是离开了（第二次 `did-navigate`），或者主框架加载失败，主进程就结束这个插件的 renderer.js。第 1 步在 `web-contents-created` 里设的 UDP 策略，这些 WebContents 也带上了，冒烟测试查了。
- 新的 preload `electron/preload/pluginRenderer.ts`，打包到 `dist-electron/plugin-preload/pluginRenderer.js`（`check-package.cjs` 查它在不在）。页面的脚本运行之前，它就在页面的主环境里删掉 `RTCPeerConnection` 和 `webkitRTCPeerConnection`（`contextBridge.executeInMainWorld`），再给页面一个和原来一样的 `window.GETSSH`。HTML 里的页首脚本留着当第二道。
- 消息：
  - 页面只能发 `plugin-renderer:action`。主进程按发消息的 WebContents 认插件，消息里写的插件名不管。
  - 注册侧边栏按钮、注册面板、打开面板、通知，照主窗口原来的限制先查一遍；面板只能是这个插件自己的页面。
  - 查过的调用只发给主窗口，主窗口照原来的样子显示。
  - 点 renderer.js 注册的侧边栏按钮时，主窗口发给主进程，主进程转给这个插件的 WebContents。只认主窗口发来的点击，也只认这个插件注册过的按钮。
  - 主题和语言由主窗口发给主进程，再转给各个页面。主窗口晚加载时，主进程把各页面已经注册的东西重新给它一遍。
- `index.ts` 的 IPC 包装：renderer.js 的 WebContents 只能用 `plugin-renderer:action`，别的 `ipcMain.on`、`ipcMain.handle` 通道都拒绝它。
- 生命周期（`PluginManager.ts`）：
  - 启动时扫完插件再建；重新加载、装好、卸载插件后对一遍：页面地址变了的（更新后地址里的安装次数变了）换新的，session 先清空；卸载的销毁，侧边栏按钮跟着去掉。
  - 渲染进程退出（`render-process-gone`）、页面离开或加载失败时，去掉这个插件的按钮，不自动重启。更新这个插件或重启 GETSSH 后才再运行。
  - 退出 GETSSH 时全部销毁。安全模式只是不加载 Node 插件，renderer.js 照旧运行。
- 通知：页面和 renderer.js 共用主窗口里的同一个计数，每个插件 30 秒最多 3 条，和原来一样。主进程对 renderer.js 也按这个数先查一遍。
- 去掉了主窗口里跑 renderer.js 的隐藏 iframe（`bootSandboxedPlugins` 等）和 `get-plugin-renderers` 这个 IPC。界面只换了数据来源，样式没动。
- renderer.js 的报错，每个页面前 20 条写进主进程日志，开头是 `[PluginRenderer] <插件>:`。

**对插件的影响**（SDK 文档两种语言的 renderer.js 一节写了）：
- `window.GETSSH` 用法不变，指南里的例子不用改；`invokeBackend()` 照旧直接 reject。
- renderer.js 在自己的隐藏页面里：`window.parent`、`window.top` 就是它自己，不能给主窗口发 postMessage；不能导航、开窗口、弹对话框；下载会被取消。页面离开或进程退出后，它的侧边栏按钮被去掉。
- 每个有 renderer.js 的插件多一个渲染进程。示例插件 system-monitor 没有 renderer.js。

**测试**（本机 macOS arm64；HOME、USERPROFILE 指向临时目录，Electron 带 `--use-mock-keychain`）：
- vitest：
  - 新增 `pluginRendererHost.test.ts`，15 条：WebContents 的设置、session 的设置、导航和新窗口、页面更新和卸载、进程退出后不重启、离开或加载失败就结束、日志条数、主题和语言、按 WebContents 认插件、各项限制、只认主窗口的点击、IPC 的注册和撤销。
  - `PluginBridge.spec.ts`：去掉 9 条隐藏 iframe 的，新增 6 条（重放、点击转发、按钮和面板一起计数、通知一起计数、renderer.js 停了以后清掉、不认的调用），共 14 条。
  - `PluginManager.renderers.test.ts`：改成测加载完、装好或更新后怎么调用宿主，一次只调一个，上一次出错后照样继续，共 4 条。
  - `pluginPageProtocol.test.ts`：启动页不再带桥接脚本；新增一条"renderer.js 的 session 只给自己插件的文件"，共 25 条。
- `test:plugin-renderer` 重写，跑三轮：
  - policy：全部防护打开。
  - session：去掉页面自己的防护（CSP 和它的 sandbox、`Connection-Allowlist`、页首脚本），只靠 session、WebContents 和 preload。
  - control：session 的防护也去掉（不设代理、不过滤请求、WebRTC 能走 UDP、文件处理器给所有插件的文件）。leaky 的探测在这一轮都要到，加载别的插件的脚本也要成功，否则前两轮什么也没证明。
  - 前两轮查：13 种外连、11 种 WebRTC 探测一个都没到；renderer.js 里没有 `RTCPeerConnection`（session 轮页首脚本去掉了，只靠 preload）；消息里冒充 alpha 注册的按钮算 leaky 的；加载不了别的插件的文件；`window.open` 返回 null，也没多出 WebContents；下载被取消，没存下文件；页面导航后还在原地；`window.parent` 是它自己；每个插件的进程号和主窗口、主进程都不一样；没多出窗口。
  - wanderer 先导航到自己的文件，再导航到外面。policy 轮 Chromium 把去外面的导航变成错误页，主进程结束它的 renderer.js，按钮去掉；另两轮页面留在原地。
  - 输出 `{"started":6,"sidebarActions":7,"panelsOpened":2,"blocked":13,"controlReached":13,"webrtcBlocked":11,"webrtcControlReached":11,"sessionOnly":{"requests":0,"webrtc":0,"downloadsCancelled":1}}`。
- 逐一撤掉防护，12 项，每项都有测试失败：
  - 启动页 CSP 里的 `sandbox allow-scripts`：vitest 1 条失败；冒烟测试失败，leaky 拿到 about:blank 子页面的 `RTCPeerConnection`，一新建 Chromium 就结束了它的渲染进程，没能报告。
  - preload 删 `RTCPeerConnection`：vitest 照样通过（preload 没有单元测试）；冒烟测试失败，session 轮 renderer.js 有自己的 `RTCPeerConnection`。
  - 代理：vitest 1 条失败；冒烟测试失败，session 轮 6 个走 TCP 的 WebRTC 探测到了。
  - `webRequest` 过滤：vitest 1 条失败；冒烟测试照样通过，代理也挡住了这些请求。
  - 拒绝权限：vitest 1 条失败；冒烟测试不申请权限，测不到（要测得申请摄像头之类，macOS 会弹授权框）。
  - 取消下载：vitest 1 条失败；冒烟测试失败，session 轮下载没被取消。
  - 只给本插件的文件：vitest 1 条失败；冒烟测试失败，session 轮 leaky 加载到了 alpha 的脚本。第一次撤的时候冒烟测试照样通过：当时用 `fetch()` 读，跨插件的 `fetch()` 本来就被 CORS 挡住，session 轮也没用宿主装的处理器。改成用 `<script>` 加载、用宿主的处理器以后，撤掉就失败，对照组能加载到。
  - `will-frame-navigate` 拦导航：vitest 1 条失败；冒烟测试照样通过，页面导航到自己的文件以后被下一道"离开就结束"结束了，结果一样。
  - 离开或加载失败就结束：vitest 1 条失败；冒烟测试失败，policy 轮 wanderer 停在错误页上没被结束，按钮还在。
  - 拒绝 `window.open`、不弹对话框、只认主窗口的点击：各 vitest 1 条失败。没在冒烟测试里撤，前两项撤了会在负责人的桌面上开出窗口或对话框，第三项冒烟测试里只有主窗口会点。
- 整套 vitest：99 个文件，1410 个通过，另 2 个本来就标着 `it.fails`。`tsc -b`、`vite build`、`test:plugin-isolation` 通过；`test:plugin-page` 通过，输出和第 1 步复查后一样。

**复查后修的**（11-04，在 `5023713` 后面的第二个提交）：
- 名字带大写字母的插件，renderer.js 在自己的 session 里加载不到自己的文件。复查时发现。插件名可以有大写字母（`assertSafeIdentifier`），文件夹名就是插件名；`getssh-plugin` 是标准 scheme，Chromium 把地址里的主机名转成小写，实测处理器收到的是 `getssh-plugin://mytool/?renderer=renderer.js`。这个 session 的处理器按区分大小写的插件名比对，所以对 `MyTool` 自己的启动页和文件都回 404。第 2 步之前主窗口的处理器不做这个比对，在不区分大小写的磁盘上碰巧能用。
  - 冒烟测试新加插件 `MyTool`，注册一个面板和一个侧栏按钮。修之前 `test:plugin-renderer` 失败，`MyTool` 的按钮没注册上；修之后通过。
  - 修法：主机名和插件名比对不分大小写；这个 session 读文件用插件的文件夹名，不用小写的主机名，区分大小写的磁盘上也对。处理器建的时候先查文件夹名合不合规。和 `isOwnPluginPage` 一样不分大小写。
  - vitest 新增一条：`MyTool` 的处理器对 `mytool`、`MyTool`、`MYTOOL` 三种主机名都给出启动页和脚本，读的是 `MyTool` 文件夹（查了 `fs.promises.stat` 收到的路径）；别的主机照样 404。
- `index.ts` 里拦 IPC 的包装抽成 `electron/main/security/ipcSenderGuard.ts`，行为不变，`index.ts` 只调 `installIpcSenderGuard()`。新增 `ipcSenderGuard.test.ts`，10 条：
  - renderer.js 的页面发的消息，`on`、`once`、`addListener`、`prependListener`、`prependOnceListener` 都只在 `plugin-renderer:action` 上收得到；被拦的消息不会用掉 once 监听；
  - `handle`、`handleOnce` 对它一律抛错，它自己的通道也一样（Electron 的 `handleOnce` 内部走 `this.handle`，实测确认，所以被拒的调用也不会用掉它）；
  - 主窗口照常；子框架照旧被拦；主进程自己发的事件照常；按原来的函数能移除监听；
  - `index.ts` 在注册任何 IPC 之前装上了它。`index.ts` 在测试里加载不了，这一条是读源码查的。
- 三处小改：
  - 隐藏的 WebContents 静音（`setAudioMuted(true)`）。
  - 写进主进程日志的页面报错和脚本地址，换行、其他控制字符、Unicode 的行分隔符和双向文字控制符都换成空格，页面伪造不了日志行。
  - 主窗口只接受主进程会转来的四种调用（`registerSidebarAction`、`registerPanel`、`openPanel`、`showNotification`），别的丢掉并在控制台警告，不再只排除 `getActiveSessionId`。
  - SDK 文档两种语言补了"页面没有声音"和"日志每条一行"。
- 逐一撤掉这次加的防护，8 项，每项都有测试失败：
  - 主机名比对改回区分大小写：vitest 1 条失败；冒烟测试失败，`MyTool` 的按钮没注册上。
  - 读文件改回用小写的主机名：vitest 1 条失败；冒烟测试照样通过，本机磁盘不区分大小写。
  - 拦截里去掉 renderer.js 页面发消息那条：vitest 5 条失败；去掉调用那条：vitest 1 条失败；`index.ts` 里去掉 `installIpcSenderGuard()`：vitest 1 条失败。
  - 去掉静音、去掉日志的字符替换、主窗口改回只排除 `getActiveSessionId`：各 vitest 1 条失败。
- 整套 vitest：100 个文件，1422 个通过，另 2 个本来就标着 `it.fails`。`tsc -b`、`vite build`、`test:plugin-page`、`test:plugin-isolation` 通过；`test:plugin-renderer` 通过，输出 `{"started":7,"sidebarActions":8,"panelsOpened":2,"blocked":13,"controlReached":13,"webrtcBlocked":11,"webrtcControlReached":11,"sessionOnly":{"requests":0,"webrtc":0,"downloadsCancelled":1}}`，比上次多了 `MyTool` 和它的按钮。

**还没做的**：
- Windows：`security-sandbox.yml` 在 macOS 和 Windows 上跑 `test:plugin-renderer`，要推送后看 CI。
- ~~测试没覆盖的：`index.ts` 里拒绝 renderer.js 用别的 IPC 通道的包装，只测了判断函数 `isPluginRendererSender`。~~ 已补（复查后），见上面。
- 主窗口的处理器（可见的插件页面）读文件还是用小写的主机名。GETSSH 只支持 macOS 和 Windows，默认的磁盘不区分大小写，一般没事；用户数据放在区分大小写的 APFS 卷上时，名字带大写字母的插件，它的页面会 404。第 3 步把可见页面挪进各插件自己的 session 时一起改。
- `contextBridge.executeInMainWorld` 在 Electron 44 还标着实验性。升级 Electron 时重跑 `test:plugin-renderer`，session 轮会查 preload 是不是还删得掉 `RTCPeerConnection`。
- 第 3 步：可见的插件页面也挪出去，界面部分归 Codex。

## 12-24 Windows 上 test:plugin-renderer 的对照组收不到 UDP

- 从 `5023713` 起，windows-2022 上 control 轮只收到 6 个 TCP 的 WebRTC 探测，5 个 UDP 一个没到；macOS 正常，同一台机器上的 `test:plugin-page` 也正常。
- 原因：control 轮的 session 没设权限检查，Electron 默认全部允许。页面有了媒体权限，Chromium 就把 UDP 绑到每块网卡的地址上，Windows 不把这些 socket 的包送到 127.0.0.1。权限被拒时（真实 session、以前的沙盒 iframe）只用一个绑在 0.0.0.0 上的 socket，能送到。
- 修法：control 轮也拒绝权限检查，和真实 session 一样。这不是网络防护，对照组照样能走 UDP；policy、session 两轮没改。临时分支上的 Windows 运行 51608267654 输出 `webrtcControlReached: 11`。
