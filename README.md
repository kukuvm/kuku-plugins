# `kuku-plugins` (`Apache-2.0`)

Single-source repository for KuKu Remote official plugins (`kuku.*`) and build-time distribution profiles.

## Profiles (`profiles/`)

| Profile | Description | Bundled plugins |
|---|---|---|
| `profiles/minimal.json` | Website clean-core agile build (`X.Y.Z.BBB`) | `[]` (0 pre-installed, install on demand) |
| `profiles/store.json` | App Store stable compliant build (`X.Y.Z`) | Explicit allowlist statically compiled as local Lazy Chunks (no dynamic code downloader) |
| `profiles/offline-full.json` | Enterprise air-gapped build | All 16 official plugins statically compiled |

## Reference Plugin: `kuku.folder-mapping`

`kuku-plugins/plugins/kuku.folder-mapping/` implements a standalone ABI v1.1 sandboxed UI plugin (passes `kuku-plugin lint` and `kuku-plugin pack --sign-key`) mirroring the built-in Folder Mapping workspace (`bidirectional` / `local_to_remote` / `remote_to_local` / `readonly_mirror`).

## Developer Mode (Local `.kpk` Testing)

Local `.kpk` installation is hidden by default for security. On non-Store builds, open **Plugin Center (`插件中心`)** and **click/tap the title text 7 times** to toggle Developer Mode and reveal the local `.kpk` install button.

## Emulator Provider Ecosystem

`kuku.vm-kukuvm` is the first official provider implementing the extensible `EmulatorProvider` contract (`kuku-remote/src/plugins/emulatorProviders.ts`), enabling future emulator plugins (`kuku.vm-mumu`, `kuku.vm-ldplayer`, `kuku.vm-bluestacks`, `kuku.vm-avd`, `kuku.vm-waydroid`, or third-party `dev.*` providers) to plug into the same device grouping, filtering, and lifecycle hooks.

## Official Plugin Packaging

```bash
python3 scripts/pack-official-plugins.py \
  --plugins-dir kuku-plugins/plugins \
  --out-dir /tmp/kuku-official-kpk
```

## App Store Build & Static Compliance Verification

```bash
bash scripts/build-store-release.sh --version 0.1.9 --platform macos --check-rust
```

All bundled store plugins MUST declare `"store_bundled"` in `manifest.json` (`supported_platforms`), and are verified automatically by `scripts/check-store-compliance.py`.
