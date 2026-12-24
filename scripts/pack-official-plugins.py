#!/usr/bin/env python3
"""Packs all official `kuku-plugins/plugins/*/manifest.json` packages into
deterministic `.kpk` archives with `CHECKSUMS.sha256`, optional real Ed25519
`SIGNATURE.ed25519` (via Node.js `node:crypto` zero-dep signer), and a
`catalog-index.json` ready for `publish-official-plugins.py`."""

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path

SEMVER3_RE = re.compile(r"^[0-9]+\.[0-9]+\.[0-9]+$")
HEX64_RE = re.compile(r"^[0-9a-fA-F]{64}$")
FORBIDDEN_PREFIXES = (
    "account.",
    "e2ee.",
    "pin.",
    "totp.",
    "antifraud.",
    "ota.",
    "service.",
    "keyhook.",
)
REQUIRED_FIELDS = (
    "schema_version",
    "id",
    "version",
    "trust_tier",
    "runtime_tier",
    "host_plugin_api",
)


def validate_manifest(manifest: dict, src: Path) -> list[str]:
    errs: list[str] = []
    for k in REQUIRED_FIELDS:
        if k not in manifest:
            errs.append(f"{src}: missing required field '{k}'")
    pid = str(manifest.get("id", ""))
    if not pid.startswith("kuku."):
        errs.append(f"{src}: official plugin id '{pid}' must start with 'kuku.'")
    ver = str(manifest.get("version", ""))
    if not SEMVER3_RE.match(ver):
        errs.append(f"{src}: version '{ver}' must be strict 3-segment SemVer X.Y.Z")
    if manifest.get("schema_version") != 1:
        errs.append(f"{src}: unsupported schema_version {manifest.get('schema_version')}")
    if manifest.get("host_plugin_api") != 1:
        errs.append(f"{src}: expected host_plugin_api == 1")
    for perm in manifest.get("permissions", []) or []:
        lower = str(perm).strip().lower()
        if any(lower.startswith(pref) for pref in FORBIDDEN_PREFIXES):
            errs.append(f"{src}: forbidden core permission '{perm}'")
    guide = manifest.get("guide")
    if not isinstance(guide, dict) or not isinstance(guide.get("summary"), dict) or not str(guide["summary"].get("en", "")).strip():
        errs.append(f"{src}: guide.summary.en is required")
    if not isinstance(guide, dict) or not isinstance(guide.get("sections"), list) or not guide["sections"]:
        errs.append(f"{src}: guide.sections must be a non-empty array")
    changelog = manifest.get("changelog")
    if not isinstance(changelog, list) or not changelog:
        errs.append(f"{src}: changelog must be a non-empty array")
    elif not any(isinstance(e, dict) and e.get("version") == ver for e in changelog):
        errs.append(f"{src}: changelog must include an entry for version '{ver}'")
    return errs


def ed25519_sign_bytes_with_node(seed_hex: str, payload: bytes) -> tuple[str, str]:
    """Signs `payload` using a 32-byte Ed25519 seed (64 hex chars) via stdlib `node:crypto`.
    Returns `(signature_hex_128, pubkey_hex_64)`."""
    script = (
        "const c=require('node:crypto');"
        "const seed=Buffer.from(process.env.KUKU_SIGN_SEED_HEX,'hex');"
        "const pkcs8Prefix=Buffer.from('302e020100300506032b657004220420','hex');"
        "const priv=c.createPrivateKey({key:Buffer.concat([pkcs8Prefix,seed]),format:'der',type:'pkcs8'});"
        "const pub=c.createPublicKey(priv).export({format:'der',type:'spki'}).subarray(-32);"
        "const msg=Buffer.from(process.env.KUKU_SIGN_MSG_HEX,'hex');"
        "const sig=c.sign(null,msg,priv);"
        "process.stdout.write(JSON.stringify({sig:sig.toString('hex'),pub:pub.toString('hex')}));"
    )
    env = os.environ.copy()
    env["KUKU_SIGN_SEED_HEX"] = seed_hex.strip().lower()
    env["KUKU_SIGN_MSG_HEX"] = payload.hex()
    proc = subprocess.run(
        ["node", "-e", script],
        env=env,
        capture_output=True,
        text=True,
        check=True,
    )
    out = json.loads(proc.stdout)
    return out["sig"], out["pub"]


def write_deterministic_kpk(
    plugin_dir: Path,
    out_path: Path,
    sign_seed_hex: str = "",
) -> tuple[str, int, str, str]:
    entries: list[tuple[str, bytes]] = []
    for p in sorted(plugin_dir.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(plugin_dir).as_posix()
        if rel in {"CHECKSUMS.sha256", "SIGNATURE.ed25519"}:
            continue
        entries.append((rel, p.read_bytes()))

    entries.sort(key=lambda item: item[0])
    checksum_lines = [
        f"{hashlib.sha256(data).hexdigest()}  {rel}" for rel, data in entries
    ]
    checksums_bytes = ("\n".join(checksum_lines) + "\n").encode("utf-8")

    extra: list[tuple[str, bytes]] = [("CHECKSUMS.sha256", checksums_bytes)]
    sig_hex = ""
    pub_hex = ""
    if sign_seed_hex:
        sig_hex, pub_hex = ed25519_sign_bytes_with_node(sign_seed_hex, checksums_bytes)
        extra.append(("SIGNATURE.ed25519", (sig_hex + "\n").encode("utf-8")))

    all_entries = sorted(entries + extra, key=lambda item: item[0])

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for rel, data in all_entries:
            info = zipfile.ZipInfo(filename=rel, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            zf.writestr(info, data)

    raw = out_path.read_bytes()
    return hashlib.sha256(raw).hexdigest(), len(raw), sig_hex, pub_hex


def main() -> int:
    parser = argparse.ArgumentParser(description="Pack official KuKu plugins into .kpk archives")
    parser.add_argument("--plugins-dir", type=Path, required=True)
    parser.add_argument("--out-dir", type=Path, required=True)
    parser.add_argument(
        "--sign-key-hex",
        type=str,
        default=os.environ.get("KUKU_OFFICIAL_PLUGIN_SIGN_KEY_HEX", ""),
        help="Optional 64-hex Ed25519 seed (or set KUKU_OFFICIAL_PLUGIN_SIGN_KEY_HEX)",
    )
    args = parser.parse_args()

    plugins_dir: Path = args.plugins_dir
    out_dir: Path = args.out_dir
    sign_seed: str = args.sign_key_hex.strip()

    if not plugins_dir.is_dir():
        print(f"ERROR: plugins directory missing: {plugins_dir}", file=sys.stderr)
        return 1

    if sign_seed and not HEX64_RE.match(sign_seed):
        print("ERROR: --sign-key-hex must be exactly 64 hex characters (32-byte Ed25519 seed)", file=sys.stderr)
        return 1

    manifests = sorted(plugins_dir.glob("*/manifest.json"))
    if not manifests:
        print(f"ERROR: no plugin manifests found under {plugins_dir}", file=sys.stderr)
        return 1

    errors: list[str] = []
    index_items: list[dict] = []
    pubkey_hex_out = ""
    for mp in manifests:
        manifest = json.loads(mp.read_text(encoding="utf-8"))
        errs = validate_manifest(manifest, mp)
        if errs:
            errors.extend(errs)
            continue
        pid = manifest["id"]
        ver = manifest["version"]
        out_path = out_dir / "plugins" / pid / ver / f"{pid}-{ver}.kpk"
        sha_hex, size_bytes, sig_hex, pub_hex = write_deterministic_kpk(
            mp.parent, out_path, sign_seed
        )
        if pub_hex:
            pubkey_hex_out = pub_hex
        index_items.append(
            {
                "id": pid,
                "version": ver,
                "runtime_tier": manifest["runtime_tier"],
                "topology": manifest.get("topology", "controller_only"),
                "file": out_path.relative_to(out_dir).as_posix(),
                "sha256": sha_hex,
                "size_bytes": size_bytes,
                "signed": bool(sig_hex),
                "signature_hex": sig_hex,
                "display_name": manifest.get("display_name", {}),
                "description": manifest.get("description", {}),
                "i18n": manifest.get("i18n", {"default_locale": "en", "locales_dir": "locales", "supported_locales": ["en"]}),
                "guide": manifest.get("guide"),
                "changelog": manifest.get("changelog", []),
            }
        )

    if errors:
        for e in errors:
            print(f"ERROR: {e}", file=sys.stderr)
        return 1

    index_path = out_dir / "catalog-index.json"
    index_path.parent.mkdir(parents=True, exist_ok=True)
    index_doc: dict = {
        "schema_version": 1,
        "signed": bool(pubkey_hex_out),
        "items": index_items,
    }
    if pubkey_hex_out:
        index_doc["authority_pubkey_hex"] = pubkey_hex_out
    index_path.write_text(json.dumps(index_doc, indent=2) + "\n", encoding="utf-8")
    mode_label = f"signed (pubkey={pubkey_hex_out[:12]}...)" if pubkey_hex_out else "unsigned"
    print(f"OK: packed {len(index_items)} {mode_label} official .kpk archive(s) -> {out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
