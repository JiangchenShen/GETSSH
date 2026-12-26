# Security Policy / 安全策略

## Supported Versions / 受支持版本

| Version | Supported | Notes |
| --- | --- | --- |
| `3.0.x` (FUSION & LITE) | Yes | Active security updates on `main` |
| `< 3.0.0` | No | Legacy `2.x` releases; please upgrade to `3.0.x` |

## Reporting a Vulnerability / 漏洞报告方式

Please **do not** open a public GitHub Issue or Discussion for undisclosed security vulnerabilities.

Report suspected vulnerabilities privately through GitHub Security Advisories:

- Private report form: https://github.com/JiangchenShen/GETSSH/security/advisories/new

请勿在公开的 Issue 或 Discussion 中披露尚未修复的安全问题。请通过 GitHub 私密安全公告通道提交报告：

- 私密提交入口：https://github.com/JiangchenShen/GETSSH/security/advisories/new

### What to Include / 报告建议包含的信息

- Affected GETSSH version, edition (`FUSION` or `LITE`), and OS (`macOS` or `Windows`).
- Minimal reproduction steps, proof-of-concept payload, or configuration required to trigger the issue.
- Which security boundary is affected:
  - Encrypted database and keystore (`SQLCipher`, `Argon2id`, `getssh-keystore`, `getssh-store`)
  - Backend plugin or stdio MCP OS confinement (`Seatbelt` on macOS, `AppContainer` + Job Object on Windows)
  - Cloud egress sanitization and Bash AST rehydration (`Ocean Sentinel`)
  - SSH / SFTP protocol streams, host key verification, or renderer-to-main IPC capabilities

### Response Timeline / 响应流程

- **Acknowledgement**: Within 72 hours of receiving a report.
- **Triage & reproduction**: Within 7 days, confirming impact, affected versions, and remediation plan.
- **Fix & coordinated disclosure**: A patch release is published and verified across macOS and Windows installers before public advisory disclosure.

收到报告后，我们会在 72 小时内确认接收，并在 7 天内完成复现、影响范围评估与修复排期；补丁随新版安装包发布后再公开披露细节，感谢您的协助。
