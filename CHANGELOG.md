# Changelog

All notable bug fixes, enhancements, and release notes are documented in this file.

## [v0.1.9.051] - 2026-12-28

> **Respect paused state (refreshIntervalMs=0) in kuku.screen-wall across inventory updates, visibility changes, and startup** · 电视墙插件 kuku.screen-wall 在设为暂停（refreshIntervalMs=0）及切回可见/收到设备变更时严格禁止自动抓图刷新

### Bug Fixes & Changes (English)
- Respect paused state (refreshIntervalMs=0) in kuku.screen-wall across inventory updates, visibility changes, and startup

### 更新与修复内容 (中文)
- 电视墙插件 kuku.screen-wall 在设为暂停（refreshIntervalMs=0）及切回可见/收到设备变更时严格禁止自动抓图刷新

### 🙏 Community Contributors & Acknowledgements / 社区贡献致谢

- **[@r0n9](https://github.com/r0n9)** ([#119](https://github.com/kukuvm/kuku-remote/pull/119)): Serialize macOS VideoToolbox bitrate/quality updates onto encode queue to avoid flush race and worker stalls (PR #119 Commit 1) · 修复 macOS VideoToolbox 码率/画质更新序列化防死锁与阻塞（PR #119 Commit 1）
- **[@Ryan119911](https://github.com/Ryan119911)** ([#121](https://github.com/kukuvm/kuku-remote/pull/121)): Guard Linux root helper wake_screen Shift taps and isolate Windows Shift IME toggles (#120 / #121) · 修复 Linux root helper 静置唤醒误发 Shift 及 Windows 远控 Shift 输入法双端同切（#120 / #121）

## [v0.1.9.046] - 2026-12-27

> **Remove 9 repatriated baseline plugins and streamline the official plugin catalog and bundle profiles from 17 to 8 specialized extensions (#110)** · 移除 9 个已回归主程序标配的基础远控插件，将官方插件目录与预置集合从 17 个收敛为 8 个进阶与垂类扩展 (#110)

### Bug Fixes & Changes (English)
- Remove 9 repatriated baseline plugins and streamline the official plugin catalog and bundle profiles from 17 to 8 specialized extensions (#110)

### 更新与修复内容 (中文)
- 移除 9 个已回归主程序标配的基础远控插件，将官方插件目录与预置集合从 17 个收敛为 8 个进阶与垂类扩展 (#110)
