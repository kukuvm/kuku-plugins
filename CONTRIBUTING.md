# Contributing to `kuku-plugins`

Welcome! This repository hosts the **17 official plugins (`v1.1.0`, ABI v1.6.0)** (`kuku.*`) and reviewed community plugins (`dev.<handle>.*`) for **KuKu Remote** under `Apache-2.0`.

## Quick Workflow (`init -> keygen -> dev -> lint -> pack --sign-key -> verify -> publish`)

```bash
# 1. Scaffold a new ABI v1.6.0 plugin (declarative / ui-sandbox / wasm / sidecar)
node kuku-plugin-sdk/cli/kuku-plugin.mjs init ui-sandbox ./my-plugin --id dev.acme.mytool --name "My Tool"

# 2. Generate your Ed25519 signing keypair (keep .pem secret!)
node kuku-plugin-sdk/cli/kuku-plugin.mjs keygen ./dev-key

# 3. Preview locally in the ABI v1.6.0 dev harness
node kuku-plugin-sdk/cli/kuku-plugin.mjs dev ./my-plugin --port 4173

# 4. Pass all 6 static security gates & locale checks
node kuku-plugin-sdk/cli/kuku-plugin.mjs lint ./my-plugin
node kuku-plugin-sdk/cli/kuku-plugin.mjs i18n-check ./my-plugin

# 5. Pack & Ed25519-sign a deterministic .kpk archive
node kuku-plugin-sdk/cli/kuku-plugin.mjs pack ./my-plugin -o ./dev.acme.mytool-1.0.0.kpk --sign-key ./dev-key.pem

# 6. Verify checksums, security gates, and Ed25519 signature
node kuku-plugin-sdk/cli/kuku-plugin.mjs verify ./dev.acme.mytool-1.0.0.kpk --pubkey ./dev-key.pub.hex

# 7. Test locally in KuKu Remote (non-Store builds)
#    Open Plugin Center -> click the title text 7 times to toggle Developer Mode -> Install Local .kpk
```

For full documentation, see [`kuku-plugin-sdk/docs/`](../kuku-plugin-sdk/README.md).

## Mandatory Pull Request Checklist

1. Plugin directory matches `manifest.json` `id` (`kuku.<slug>` for official, `dev.<handle>.<slug>` for community).
2. `manifest.json` conforms to `kuku-plugin-sdk/abi/manifest.schema.json` (`schema_version: 1`, `host_plugin_api: 1`, `guide`, `changelog` matching `version`).
3. Passes `kuku-plugin lint` with **0 findings** (archive bounds & 40× zip-bomb check, no Bidi/zero-width chars, no `eval`/`new Function`/`innerHTML`/`outerHTML`/`document.write`, `declared_domains <-> net.https:*` parity & SSRF blocking, no forbidden core permissions, no native binaries inside Tier 1/2 packages, valid `CHECKSUMS.sha256`).
4. Requests **least-privilege permissions** only.
5. Provides at least `"en"` (official plugins require all 10 canonical locales passing `--strict-locales`).
6. Official plugins targeting App Store builds must include `"store_bundled"` in `supported_platforms`.
7. Regenerate and verify `registry.json` via `python3 scripts/generate-plugin-registry-index.py --check`.
