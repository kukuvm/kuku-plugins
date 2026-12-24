# Contributing to `kuku-plugins`

Welcome! This repository hosts official (`kuku.*`) and reviewed community plugins for **KuKu Remote** under `Apache-2.0`.

## Quick Workflow (`init -> keygen -> dev -> lint -> pack --sign-key -> publish`)

```bash
# 1. Scaffold a new plugin (declarative / ui-sandbox / wasm / sidecar)
node kuku-plugin-sdk/cli/kuku-plugin.mjs init ui-sandbox ./my-plugin --id dev.acme.mytool --name "My Tool"

# 2. Generate your Ed25519 signing keypair (keep .pem secret!)
node kuku-plugin-sdk/cli/kuku-plugin.mjs keygen ./dev-key

# 3. Develop locally in the ABI v1.2.0 mock host
node kuku-plugin-sdk/cli/kuku-plugin.mjs dev ./my-plugin --port 4173

# 4. Pass all 6 static security gates
node kuku-plugin-sdk/cli/kuku-plugin.mjs lint ./my-plugin

# 5. Pack & Ed25519-sign a deterministic .kpk archive
node kuku-plugin-sdk/cli/kuku-plugin.mjs pack ./my-plugin -o ./dev.acme.mytool-1.0.0.kpk --sign-key ./dev-key.pem

# 6. Test locally in KuKu Remote (non-Store builds)
#    Open Plugin Center -> click the title text 7 times to toggle Developer Mode -> Install Local .kpk
```

## Mandatory Pull Request Checklist

1. Plugin directory matches `manifest.json` `id` (`kuku.<slug>` or `dev.<publisher>.<slug>`).
2. `manifest.json` conforms to `kuku-plugin-sdk/abi/manifest.schema.json` (`schema_version: 1`, `host_plugin_api: 1`).
3. Passes `kuku-plugin lint` with **0 findings** (no Bidi/zero-width chars, no `eval`/`new Function`, no undeclared egress domains, no forbidden core permissions, no native binaries inside Tier 1/2 packages, valid `CHECKSUMS.sha256`).
4. Requests **least-privilege permissions** only (never request scopes your UI doesn't actually call).
5. Provides both `zh-CN` and `en` entries in `display_name` and `description`.
6. Official plugins targeting App Store builds MUST include `"store_bundled"` in `supported_platforms`.
7. Regenerate and verify `registry.json` via `python3 scripts/generate-plugin-registry-index.py --check`.
