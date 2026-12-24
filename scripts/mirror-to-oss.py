#!/usr/bin/env python3
"""Mirror the download-page desktop installers to Aliyun OSS and publish the catalog.

Reads the desktop release assets produced by the `publish`/`publish-downloads`
jobs and uploads the three user-facing installers (macOS Apple Silicon, macOS
Intel, Windows x64) to the Open WebUI OSS bucket under a versioned flat key,
then writes the ``catalog.json`` that the /download page consumes. It also
writes the Windows generic update feed (``latest.yml``) and an empty legacy
version index so Windows clients update without opening the download page.
With ``--mac-update-feed`` it also uploads the two signed macOS ZIP update
payloads and writes ``latest-mac.yml`` so signed macOS installs use the same
generic feed; the feed version carries the Pengbao revision as
``X.Y.Z-pengbao.N`` just like ``latest.yml``. The object layout matches
open-webui's ``routers/desktop_downloads.py`` contract:

    pengbao/desktop/catalog.json
    pengbao/desktop/latest.yml
    pengbao/desktop/latest-mac.yml                 (with --mac-update-feed)
    pengbao/desktop/versions.json
    pengbao/desktop/pengbao-ai-<version>-mac-arm64.dmg
    pengbao/desktop/pengbao-ai-<version>-mac-x64.dmg
    pengbao/desktop/pengbao-ai-<version>-windows-x64-setup.exe
    pengbao/desktop/pengbao-ai-<version>-mac-arm64.zip    (with --mac-update-feed)
    pengbao/desktop/pengbao-ai-<version>-mac-x64.zip      (with --mac-update-feed)

Versioned filenames keep a stable download URL from ever re-serving old bytes
through a CDN/browser cache. Windows clients read latest.yml and install the
verified installer directly; signed macOS clients read latest-mac.yml and
select the matching arch ZIP (Squirrel.Mac verifies the code signature).

Credentials reuse the same S3 environment as open-webui's STORAGE_PROVIDER=s3:
    S3_ENDPOINT_URL, S3_REGION_NAME, S3_BUCKET_NAME, S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY, and optional S3_ADDRESSING_STYLE.

boto3 must be <1.36: Aliyun OSS rejects the flexible-checksum aws-chunked
trailer (STREAMING-UNSIGNED-PAYLOAD-TRAILER) that newer botocore emits for
multipart PutObject/UploadPart, and a 300 MB+ DMG always uploads multipart.
"""

import argparse
import base64
import hashlib
import json
import os
import sys
import re
import time
from datetime import datetime, timezone
from pathlib import Path

import boto3
from botocore.config import Config

DEFAULT_ARTIFACT_PREFIX = "pengbao-ai"
OSS_ARTIFACT_PREFIX = "pengbao-ai"
INSTALLER_SUFFIXES = {
    "mac-arm64": "mac-arm64.dmg",
    "mac-x64": "mac-x64.dmg",
    "windows-x64": "windows-x64-setup.exe",
}
# Default public download build names (matching build.artifactName/nsis).
INSTALLERS = {
    pid: f"{DEFAULT_ARTIFACT_PREFIX}-{suffix}"
    for pid, suffix in INSTALLER_SUFFIXES.items()
}
MAC_ZIP_SUFFIXES = {
    "mac-arm64": "mac-arm64.zip",
    "mac-x64": "mac-x64.zip",
}

_CONTENT_TYPES = {
    ".dmg": "application/x-apple-diskimage",
    ".zip": "application/zip",
    ".exe": "application/x-msdownload",
    ".yml": "text/yaml; charset=utf-8",
}


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def sha512_base64(path: Path) -> str:
    digest = hashlib.sha512()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return base64.b64encode(digest.digest()).decode("ascii")


def versioned_name(version: str, filename: str, source_prefix: str = DEFAULT_ARTIFACT_PREFIX) -> str:
    """Map a source installer/ZIP to the public pengbao-ai-<version>-... flat key."""
    prefix = f"{source_prefix}-"
    suffix = filename[len(prefix):] if filename.startswith(prefix) else filename
    return f"{OSS_ARTIFACT_PREFIX}-{version}-{suffix}"


def content_type(filename: str) -> str:
    lowered = filename.lower()
    for ext, media in _CONTENT_TYPES.items():
        if lowered.endswith(ext):
            return media
    return "application/octet-stream"


def updater_version(release_version: str) -> str:
    """Encode the public four-part release version into SemVer-precedence form.

    electron-updater ignores build metadata, so ``X.Y.Z.N`` becomes
    ``X.Y.Z-pengbao.N`` to keep revisions ordered.
    """
    match = re.fullmatch(r"(\d+\.\d+\.\d+)(?:\.([1-9]\d*))?", release_version)
    if match is None:
        raise ValueError("download feed version must be X.Y.Z or X.Y.Z.N")
    return f"{match.group(1)}-pengbao.{match.group(2) or 0}"


def latest_metadata(version: str, filename: str, size: int, digest: str, released_at: str) -> bytes:
    content = "\n".join([
        f"version: {json.dumps(version)}",
        "files:",
        f"  - url: {json.dumps(filename)}",
        f"    sha512: {json.dumps(digest)}",
        f"    size: {size}",
        f"path: {json.dumps(filename)}",
        f"sha512: {json.dumps(digest)}",
        f"releaseDate: {json.dumps(released_at)}",
        "",
    ])
    return content.encode("utf-8")


def mac_latest_metadata(version: str, arm64: dict, x64: dict, released_at: str) -> bytes:
    """Build the generic macOS feed with both arch ZIPs (arm64 first)."""
    lines = [f"version: {json.dumps(version)}", "files:"]
    for entry in (arm64, x64):
        lines.extend([
            f"  - url: {json.dumps(entry['filename'])}",
            f"    sha512: {json.dumps(entry['sha512'])}",
            f"    size: {entry['size']}",
        ])
    lines.extend([
        f"path: {json.dumps(arm64['filename'])}",
        f"sha512: {json.dumps(arm64['sha512'])}",
        f"releaseDate: {json.dumps(released_at)}",
        "",
    ])
    return "\n".join(lines).encode("utf-8")


def artifact_prefix(value: str) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", value):
        raise argparse.ArgumentTypeError("artifact prefix must be lowercase letters, digits and single hyphens")
    return value


def upload_verified(client, bucket: str, source: Path, digest: str, key: str, cache_control: str) -> None:
    size = source.stat().st_size
    last_error = None
    for attempt in range(1, 4):
        try:
            client.upload_file(str(source), bucket, key, ExtraArgs={
                "ContentType": content_type(key),
                "Metadata": {"sha256": digest},
                "CacheControl": cache_control,
            })
            obj = client.get_object(Bucket=bucket, Key=key)
            uploaded_digest = hashlib.sha256()
            uploaded_size = 0
            with obj["Body"] as stream:
                for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                    uploaded_digest.update(chunk)
                    uploaded_size += len(chunk)
            if uploaded_size != size or uploaded_digest.hexdigest() != digest:
                raise RuntimeError(f"OSS verification failed for {key}; catalog unchanged")
            last_error = None
            break
        except Exception as error:
            last_error = error
            if attempt == 3:
                raise
            print(f"upload/verify attempt {attempt} failed for {key}: {error}; retrying", flush=True)
            time.sleep(5 * attempt)
    if last_error is not None:
        raise last_error


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", required=True, help="release-assets directory")
    parser.add_argument("--version", required=True, help="release version without the v prefix")
    parser.add_argument("--build-id", default="", help="immutable build/run identifier in artifact filenames")
    parser.add_argument("--source-sha", default="", help="source revision recorded in the catalog")
    parser.add_argument("--artifact-prefix", type=artifact_prefix, default=DEFAULT_ARTIFACT_PREFIX,
                        help="source installer/ZIP filename prefix (default: pengbao-ai)")
    parser.add_argument("--mac-update-feed", action="store_true",
                        help="require and upload macOS ZIP update payloads and publish latest-mac.yml")
    args = parser.parse_args()
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+(?:\.[1-9][0-9]*)?(?:[-+][A-Za-z0-9.-]+)?", args.version):
        parser.error("version must be a safe non-v semver")
    release_version = re.sub(r"\+pengbao\.([1-9][0-9]*)$", r".\1", args.version)
    try:
        feed_version = updater_version(release_version)
    except ValueError as error:
        parser.error(str(error))
    if args.build_id and not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9.-]*", args.build_id):
        parser.error("build-id must contain only letters, digits, dots and hyphens")

    directory = Path(args.directory)
    prefix = args.artifact_prefix
    installer_sources = {
        pid: directory / f"{prefix}-{suffix}"
        for pid, suffix in INSTALLER_SUFFIXES.items()
    }
    mac_zip_sources = {}
    if args.mac_update_feed:
        mac_zip_sources = {
            arch: directory / f"{prefix}-{suffix}"
            for arch, suffix in MAC_ZIP_SUFFIXES.items()
        }
    missing_installers = [
        source.name
        for source in [*installer_sources.values(), *mac_zip_sources.values()]
        if not source.is_file()
    ]
    if missing_installers:
        print(f"::error::required release artifacts are missing: {', '.join(missing_installers)}")
        return 1

    required = ["S3_ENDPOINT_URL", "S3_REGION_NAME", "S3_BUCKET_NAME", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]
    missing = [name for name in required if not os.environ.get(name)]
    if missing:
        print(f"::error::missing OSS environment: {', '.join(missing)}")
        return 1

    desktop_prefix = "pengbao/desktop"
    bucket = os.environ["S3_BUCKET_NAME"]

    client = boto3.client(
        "s3",
        region_name=os.environ["S3_REGION_NAME"],
        endpoint_url=os.environ["S3_ENDPOINT_URL"],
        aws_access_key_id=os.environ["S3_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["S3_SECRET_ACCESS_KEY"],
        config=Config(
            s3={"addressing_style": os.environ.get("S3_ADDRESSING_STYLE", "virtual")},
            connect_timeout=60,
            read_timeout=300,
            retries={"max_attempts": 5, "mode": "standard"},
        ),
    )

    platforms = []
    windows = None
    object_version = f"{release_version}-{args.build_id}" if args.build_id else release_version
    released_at = datetime.now(timezone.utc).isoformat()
    cache_control = "public, max-age=31536000, immutable" if args.build_id else "no-cache"
    for pid, source in installer_sources.items():
        digest = sha256(source)
        size = source.stat().st_size
        key_name = versioned_name(object_version, source.name, prefix)
        key = f"{desktop_prefix}/{key_name}"
        # Upload and read every byte back before publishing its URL. OSS
        # occasionally drops a long read or multipart upload; retry the whole
        # installer upload and verification instead of leaving a partial object.
        upload_verified(client, bucket, source, digest, key, cache_control)
        platforms.append({
            "id": pid,
            "filename": key_name,
            "size": size,
            "sha256": digest,
        })
        if pid == "windows-x64":
            windows = {
                "filename": key_name,
                "size": size,
                "sha512": sha512_base64(source),
            }
        print(f"uploaded and SHA-256 verified {key} ({size} bytes)", flush=True)

    mac_zips = {}
    if args.mac_update_feed:
        for arch, source in mac_zip_sources.items():
            digest = sha256(source)
            size = source.stat().st_size
            key_name = versioned_name(object_version, source.name, prefix)
            key = f"{desktop_prefix}/{key_name}"
            upload_verified(client, bucket, source, digest, key, cache_control)
            mac_zips[arch] = {
                "filename": key_name,
                "size": size,
                "sha512": sha512_base64(source),
            }
            print(f"uploaded and SHA-256 verified {key} ({size} bytes)", flush=True)

    # Publish the generic feeds only after every payload verified. The API
    # serves any single filename under pengbao/desktop directly.
    latest_key = f"{desktop_prefix}/latest.yml"
    latest = latest_metadata(feed_version, windows["filename"], windows["size"], windows["sha512"], released_at)
    feed_objects = [(latest_key, latest)]
    if args.mac_update_feed:
        latest_mac_key = f"{desktop_prefix}/latest-mac.yml"
        latest_mac = mac_latest_metadata(feed_version, mac_zips["mac-arm64"], mac_zips["mac-x64"], released_at)
        feed_objects.append((latest_mac_key, latest_mac))
    versions_key = f"{desktop_prefix}/versions.json"
    versions = (json.dumps({"versions": []}, indent=2) + "\n").encode("utf-8")
    feed_objects.append((versions_key, versions))
    for key, body in feed_objects:
        client.put_object(
            Bucket=bucket,
            Key=key,
            Body=body,
            ContentType=content_type(key),
            CacheControl="no-store",
        )
        obj = client.get_object(Bucket=bucket, Key=key)
        if obj["Body"].read() != body:
            raise RuntimeError(f"OSS verification failed for {key}; catalog unchanged")
        print(f"uploaded and verified {key}", flush=True)

    catalog = {
        "version": release_version,
        "releasedAt": released_at,
        "sourceSha": args.source_sha,
        "buildId": args.build_id,
        "platforms": platforms,
    }
    catalog_key = f"{desktop_prefix}/catalog.json"
    client.put_object(
        Bucket=bucket,
        Key=catalog_key,
        Body=json.dumps(catalog, indent=2, ensure_ascii=False).encode("utf-8"),
        ContentType="application/json",
        CacheControl="no-store",
    )
    print(f"uploaded {catalog_key}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())