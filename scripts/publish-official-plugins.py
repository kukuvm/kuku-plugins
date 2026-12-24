#!/usr/bin/env python3
"""Publishes signed official `.kpk` archives from `catalog-index.json` to R2/CDN
(optional) and registers them in `kuku-cloud` via `POST /api/admin/plugins/official`."""

import argparse
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

HEX128_RE = re.compile(r"^[0-9a-fA-F]{128}$")
HEX64_RE = re.compile(r"^[0-9a-fA-F]{64}$")


def upload_artifacts_if_configured(
    base_dir: Path,
    rel_file: str,
    r2_bucket: str,
    server94_ssh: str,
    server94_dir: str,
    dry_run: bool,
) -> None:
    local_file = base_dir / rel_file
    if not local_file.is_file():
        raise FileNotFoundError(f"artifact missing: {local_file}")
    if r2_bucket:
        cmd = ["rclone", "copyto", str(local_file), f"{r2_bucket}/{rel_file}"]
        if dry_run:
            print(f"[DRY-RUN] upload R2: {' '.join(cmd)}")
        else:
            subprocess.run(cmd, check=True)
    if server94_ssh:
        remote_target = f"{server94_dir.rstrip('/')}/{rel_file}"
        remote_parent = os.path.dirname(remote_target)
        if dry_run:
            print(f"[DRY-RUN] upload Server 94: {local_file} -> {server94_ssh}:{remote_target}")
        else:
            subprocess.run(["ssh", server94_ssh, f"mkdir -p '{remote_parent}'"], check=True)
            subprocess.run(["scp", str(local_file), f"{server94_ssh}:{remote_target}"], check=True)


def post_official_release(cloud_url: str, admin_token: str, payload: dict) -> dict:
    url = f"{cloud_url.rstrip('/')}/api/admin/plugins/official"
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {admin_token}",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", errors="ignore")
        raise RuntimeError(f"HTTP {e.code} registering {payload['pluginId']}: {detail}") from e


def main() -> int:
    parser = argparse.ArgumentParser(description="Publish signed official KuKu plugins")
    parser.add_argument("--index", type=Path, required=True)
    parser.add_argument(
        "--cloud-url",
        default=os.environ.get("KUKU_CLOUD_URL", "https://api.kukuvm.com"),
    )
    parser.add_argument(
        "--admin-token",
        default=os.environ.get("KUKU_ADMIN_TOKEN", ""),
    )
    parser.add_argument(
        "--cdn-base-url",
        default=os.environ.get("KUKU_PLUGINS_CDN_BASE", "https://downloads.kukuvm.com"),
    )
    parser.add_argument("--platform-target", default="any")
    parser.add_argument("--r2-bucket", default=os.environ.get("KUKU_PLUGINS_R2_BUCKET", ""))
    parser.add_argument("--server94-ssh", default=os.environ.get("KUKU_SERVER94_SSH", ""))
    parser.add_argument(
        "--server94-dir",
        default=os.environ.get("KUKU_SERVER94_PLUGINS_DIR", "/var/www/downloads"),
    )
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    if not args.index.is_file():
        print(f"ERROR: catalog index not found: {args.index}", file=sys.stderr)
        return 1

    doc = json.loads(args.index.read_text(encoding="utf-8"))
    items = doc.get("items", [])
    if not items:
        print("ERROR: catalog index has no items", file=sys.stderr)
        return 1

    if not args.dry_run and not args.admin_token.strip():
        print("ERROR: --admin-token (or KUKU_ADMIN_TOKEN) is required unless --dry-run is set", file=sys.stderr)
        return 1

    base_dir = args.index.parent
    cdn_base = args.cdn_base_url.rstrip("/")

    for item in items:
        pid = item["id"]
        ver = item["version"]
        sha = str(item.get("sha256", "")).strip()
        sig = str(item.get("signature_hex", "")).strip()
        rel_file = str(item["file"]).lstrip("/")
        if not HEX64_RE.match(sha):
            print(f"ERROR: {pid} invalid sha256 '{sha}'", file=sys.stderr)
            return 1
        if not HEX128_RE.match(sig):
            print(f"ERROR: {pid} missing or invalid 128-hex Ed25519 signature (sign with pack-official-plugins.py --sign-key-hex)", file=sys.stderr)
            return 1

        upload_artifacts_if_configured(
            base_dir,
            rel_file,
            args.r2_bucket.strip(),
            args.server94_ssh.strip(),
            args.server94_dir,
            args.dry_run,
        )

        changelog = item.get("changelog", [])
        matching_entry = next(
            (e for e in changelog if isinstance(e, dict) and e.get("version") == ver),
            None,
        )
        manifest_i18n = {
            "display_name": item.get("display_name", {}),
            "description": item.get("description", {}),
            "i18n": item.get("i18n", {}),
            "guide": item.get("guide"),
            "changelog": changelog,
        }
        payload = {
            "pluginId": pid,
            "version": ver,
            "platformTarget": args.platform_target,
            "sha256Hex": sha.lower(),
            "signatureHex": sig.lower(),
            "downloadUrl": f"{cdn_base}/{rel_file}",
            "fileSizeBytes": int(item.get("size_bytes", 0)),
            "manifestI18nJson": manifest_i18n,
            "changelogEntry": matching_entry,
        }
        if args.dry_run:
            print(f"[DRY-RUN] POST /api/admin/plugins/official -> {json.dumps(payload)}")
        else:
            res = post_official_release(args.cloud_url, args.admin_token.strip(), payload)
            print(f"OK: registered {pid} v{ver} -> {res.get('code', 'ok')}")

    print(f"OK: {'validated' if args.dry_run else 'published'} {len(items)} signed official plugin(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
