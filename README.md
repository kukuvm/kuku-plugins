# `kuku-plugins` (`Apache-2.0`)

Single-source repository for **KuKu Remote**'s **17 official plugins (`v1.1.0`, ABI v1.6.0)** and build-time distribution profiles.

## Profiles (`profiles/`)

| Profile | Description | Bundled Plugins |
|---|---|---|
| `profiles/minimal.json` | Website clean-core agile build (`X.Y.Z.BBB`) | `[]` (`0` pre-installed, install on demand) |
| `profiles/store.json` | App Store stable compliant build (`X.Y.Z`) | **12** audited compliant plugins statically compiled as local assets |
| `profiles/offline-full.json` | Enterprise air-gapped build | All **17** official plugins statically compiled |

## Official Plugins (17, all `v1.1.0`, 10 locales, ABI v1.6.0)

| Plugin ID | Tier | Topology | Store Bundled |
|---|---|---|---|
| `kuku.app-launcher` | 2 | `dual_peer` | Yes |
| `kuku.codec-qos` | 2 | `controller_only` | Yes |
| `kuku.file-tools` | 2 | `dual_peer` | Yes |
| `kuku.folder-mapping` | 2 | `dual_peer` | Yes |
| `kuku.gamepad-vigem` | 3 | `dual_peer` | No |
| `kuku.host-totp` | 2 | `host_only` | Yes |
| `kuku.hotkeys` | 2 | `controller_only` | Yes |
| `kuku.labs-gfx` | 2 | `dual_peer` | No |
| `kuku.mcp-gateway` | 3 | `host_only` | No |
| `kuku.mic-uplink` | 2 | `dual_peer` | Yes |
| `kuku.piv-security` | 3 | `controller_only` | No |
| `kuku.port-mapping` | 3 | `dual_peer` | No |
| `kuku.power-control` | 2 | `dual_peer` | Yes |
| `kuku.screen-wall` | 2 | `controller_only` | Yes |
| `kuku.terminal` | 2 | `dual_peer` | Yes |
| `kuku.touch-keymap` | 2 | `controller_only` | Yes |
| `kuku.vm-kukuvm` | 2 | `controller_only` | Yes |

## Developer SDK & Documentation

Full ABI v1.6.0 SDK, TypeScript/Rust libraries, CLI (`init`, `keygen`, `dev`, `lint`, `verify`, `pack`, `i18n-extract`, `i18n-check`, `publish`), 5 reference examples, and 8 developer guides live in [`kuku-plugin-sdk/`](../kuku-plugin-sdk/README.md).

## Developer Mode (Local `.kpk` Testing)

Local `.kpk` installation is hidden by default for security and absent from App Store builds. On non-Store builds, open **Plugin Center (`插件中心`)** and **click/tap the title text 7 times** to toggle Developer Mode and reveal the local `.kpk` install button.

## Official Plugin Packaging

```bash
python3 scripts/pack-official-plugins.py \
  --plugins-dir kuku-plugins/plugins \
  --out-dir /tmp/kuku-official-kpk
```
