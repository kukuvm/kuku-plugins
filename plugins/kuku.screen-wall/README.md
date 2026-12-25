# `kuku.screen-wall` — Multi-Screen Wall (Official Reference Plugin)

Standalone Apache-2.0 **Tier-2 sandboxed UI plugin** (`ABI v1.6.0`) demonstrating how to build a full-featured workspace plugin for **KuKu Remote** without depending on internal host client source code.

## Highlights

- **Zero External Dependencies**: Pure ES5/ES6 browser JS + CSS variables + UMD pure logic engine (`ui/engine.js`).
- **Strict Sandbox & CSP Compliance**: Runs inside `sandbox="allow-scripts"` with zero `innerHTML`, zero `eval`, zero `new Function`, and zero external network egress.
- **Full Feature Parity**:
  - Dynamic grid presets (`auto`, `2x2`, `3x3`, `4x4`) and aspect fit (`contain`, `cover`)
  - Custom folders (create, rename, delete preserving pinned devices, per-folder pin/filter/clear)
  - Bounded-concurrency (4) dHash incremental live thumbnail polling with visibility pause/resume
  - Auto-connect online pass, one-click Connect All Ready, batch AMOLED blackout/wake
  - Quick session actions (Desktop Control, View Only, Terminal, File Transfer, VM Boot/Stop)
  - Host window fullscreen toggle (`ui.setWindowFullscreen`)
  - Placeholder target ID reconciliation on connect with folder key deduplication
  - 10 canonical locales under `locales/*.json`

## Local Development, Verification & Packaging

```bash
# 1. Run standalone engine unit tests
node --test tests/engine.test.mjs

# 2. Validate manifest, permissions, and security gates
node ../../../kuku-plugin-sdk/cli/kuku-plugin.mjs lint .

# 3. Verify 10-locale translation parity
node ../../../kuku-plugin-sdk/cli/kuku-plugin.mjs i18n-check . --strict-locales

# 4. Pack deterministic .kpk archive (optional Ed25519 signing)
node ../../../kuku-plugin-sdk/cli/kuku-plugin.mjs pack . -o ./kuku.screen-wall-1.1.0.kpk
```
