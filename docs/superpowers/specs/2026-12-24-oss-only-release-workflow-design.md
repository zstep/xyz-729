# OSS-only desktop release workflow

Date: 2026-12-24
Status: proposed

## Intent

Formal Pengbao desktop releases should publish only to our Aliyun OSS bucket, consumed by clients through `https://pengbao.ecombus.net/api/desktop/downloads/`. The current workflow also requires ModelScope, Feishu approval/notification, Copilot (`MODELS_TOKEN`) and a self-hosted SafeNet UKey runner for Windows signing. None of those are part of our distribution path.

## Goals

- Formal tag releases publish signed/notarized macOS installers and unsigned Windows installers plus `latest.yml`, `latest-mac.yml`, `catalog.json` and `versions.json` to OSS.
- The only secrets needed for a formal release are the six Apple secrets (already configured) and the two OSS secrets (already configured).
- Client update defaults in the repo point at `https://pengbao.ecombus.net/api/desktop/downloads/`, matching `package.json`.

## Non-goals

- Removing the historical `backfill-archive.yml` ModelScope workflow or deleting unused ModelScope/Feishu helper scripts. They are no longer called by `release.yml` but are left untouched unless a follow-up asks to delete them.
- Restoring Windows Authenticode signing. Formal Windows packages become unsigned like `mode=download`; Windows auto-update still works because `app-update.yml` carries no `publisherName`, but first manual installs may show a SmartScreen warning.
- Changing macOS signing/notarization, which Squirrel.Mac requires.

## Decisions

- **Windows signing removed**: delete the `sign-windows` job, `resign` mode, UKey PIN secret usage and `windows-x64-unsigned` handoff. `windows-x64` creates the final runtime sidecar itself and uploads the `windows-x64` artifact.
- **Distribution target**: delete `publish-prerelease` and `publish-signed-test`, plus the GitHub Release creation and ModelScope/Feishu/Copilot steps in `publish`. `publish` only verifies assets and mirrors them to OSS; missing OSS credentials fail the job instead of skipping.
- **Modes**: keep `development`, `download`, `signed` (build signed macOS + unsigned Windows artifacts for manual testing, no external upload) and `publish` (recover OSS publication from a completed official tag run). Remove `prerelease` and `resign`.
- **Publish source validation**: `validate_publish_source.py` no longer expects the UKey signing job; `windows-x64` is produced directly by the Windows build job.
- **Update address defaults**: change `DEFAULT_UPDATE_FEED` in `scripts/release/app-update-config.cjs`, `DEFAULT_UPDATE_CONFIG` in `src/main/update/update-config.ts`, and archive URLs in `scripts/release/build-version-index.mjs` to `https://pengbao.ecombus.net/api/desktop/downloads/`.
- **Rollout config**: remove the optional crash-service rollout step from `publish` (it targets `dshdesktop.com` and is not part of OSS publication).
- **Tests and docs**: update workflow contract tests to the new behavior, update `docs/release-runbook.md`, and delete assertions tied to removed jobs.

## Approaches considered

1. Make ModelScope/Feishu/UKey optional flags — keeps the extra branches and still requires configuring them for a full release; rejected because the team wants OSS only.
2. Remove only the secret requirements but keep the jobs — leaves dead external calls and confusing recovery paths; rejected.
3. OSS-only publish path with Windows unsigned and modes trimmed — chosen; smallest workflow that matches the actual distribution path.