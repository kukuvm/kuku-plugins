# Changelog

All notable bug fixes, enhancements, and release notes are documented in this file.

## [v0.1.9.056] - 2026-12-30

> **Upgrade official kuku.folder-mapping plugin to 1.1.1 with headless transferOnly auto-connect from devices.listInventory without opening remote desktop** · 官方文件夹映射插件 kuku.folder-mapping 升级至 1.1.1：支持直接选择未连接在线/局域网/书签设备静默建连同步，无需打开远程桌面

### Bug Fixes & Changes (English)
- Upgrade official kuku.folder-mapping plugin to 1.1.1 with headless transferOnly auto-connect from devices.listInventory without opening remote desktop

### 更新与修复内容 (中文)
- 官方文件夹映射插件 kuku.folder-mapping 升级至 1.1.1：支持直接选择未连接在线/局域网/书签设备静默建连同步，无需打开远程桌面

### 🙏 Community Contributors & Acknowledgements / 社区贡献致谢

- **[@CyrilPeng](https://github.com/CyrilPeng)** ([#129](https://github.com/kukuvm/kuku-remote/pull/129)): Decouple file transfer from remote desktop sessions, enabling direct file transfer without desktop connection and preserving active transfers on desktop close · 解耦文件传输与远程桌面会话管理，支持直接发起文件传输并在关闭远程桌面时保留传输任务

## [v0.1.9.053] - 2026-12-29

> **Bump kuku.port-mapping 1.1.1 (auto_start + rule_id fixes) and kuku.screen-wall 1.1.1 (preserve scroll across auto-refresh) and sync registry.json** · 更新 kuku.port-mapping 1.1.1（修复 auto_start 与 rule_id）与 kuku.screen-wall 1.1.1（自动刷新保留滚动位置）并同步 registry.json

### Bug Fixes & Changes (English)
- Bump kuku.port-mapping 1.1.1 (auto_start + rule_id fixes) and kuku.screen-wall 1.1.1 (preserve scroll across auto-refresh) and sync registry.json

### 更新与修复内容 (中文)
- 更新 kuku.port-mapping 1.1.1（修复 auto_start 与 rule_id）与 kuku.screen-wall 1.1.1（自动刷新保留滚动位置）并同步 registry.json

### 🙏 Community Contributors & Acknowledgements / 社区贡献致谢

- **[@Azincc](https://github.com/Azincc)** ([#123](https://github.com/kukuvm/kuku-remote/pull/123)): Optimize single-subscriber drag encode backlog draining and UDP-only feedback regression test · 优化单订阅者拖拽窗口编码积压排空与纯 UDP 反馈回归测试
- **[@taogl88](https://github.com/taogl88)** ([#124](https://github.com/kukuvm/kuku-remote/pull/124)): Refine Windows lockscreen auto-unlock tri-state status and pairing race handling (#111) · 完善 Windows 锁屏自动解锁三态响应与配对竞态修复（#111）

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
