# OSS-only Release Workflow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Formal desktop releases publish only to Aliyun OSS via `pengbao.ecombus.net`, with no ModelScope, Feishu, Copilot or UKey requirements.

**Architecture:** Trim `.github/workflows/release.yml` to `development`/`download`/`signed`/`publish` modes. `signed` builds signed macOS + unsigned Windows artifacts; `publish` validates artifacts and mirrors them to OSS. Windows runtime sidecar is produced by `windows-x64` directly. Update client feed defaults to the ecombus URL.

**Tech Stack:** GitHub Actions YAML, Node 22, Vitest, Python 3 tests, electron-builder/electron-updater.

**Spec:** `docs/superpowers/specs/2026-12-24-oss-only-release-workflow-design.md`

## Global Constraints

- Client update base URL: `https://pengbao.ecombus.net/api/desktop/downloads/`.
- No new secrets; formal release uses existing Apple 6 + OSS 2 secrets only.
- OSS upload is the only publication target; missing OSS credentials must fail the publish job.
- Keep macOS signing/notarization unchanged.
- Do not touch historical `backfill-archive.yml` or delete unused helper scripts in this change.

## Review Focus

- `mode=publish` recovery must still reject non-tag source runs and download the `windows-x64` artifact directly (no UKey job).
- `mode=signed` must not publish externally but still uploads artifacts for manual testing.
- `download` mode behavior and OSS mirroring must remain unchanged.
- `publish` must fail when OSS secrets are absent instead of silently skipping.
- Windows release build must include `pengbao-desktop-windows-x64.runtime.json` so `verify-release-assets.mjs` passes.

---

### Task 1: Point update defaults at pengbao.ecombus.net

**Files:**
- Modify: `scripts/release/app-update-config.cjs:4`
- Modify: `src/main/update/update-config.ts:9-13`
- Modify: `scripts/release/build-version-index.mjs:49-63`
- Test: `test/pengbao-feed-version.test.ts`, `test/version-catalog.test.ts`, `test/update-config.test.ts`, `test/build-version-index.test.ts`, `test/update-rollout.test.ts`

- [ ] **Step 1: Update failing expectations**

Change expected defaults to:
- `DEFAULT_UPDATE_FEED === 'https://pengbao.ecombus.net/api/desktop/downloads/'`
- `DEFAULT_UPDATE_CONFIG`: `updatesBaseUrl: 'https://pengbao.ecombus.net/api/desktop/downloads/'`, `strategy: 'feed'`, `feedUrl: 'https://pengbao.ecombus.net/api/desktop/downloads/'`
- `STABLE_FEED_URL === 'https://pengbao.ecombus.net/api/desktop/downloads/'`
- `VERSION_INDEX_URL === 'https://pengbao.ecombus.net/api/desktop/downloads/versions.json'`
- `archiveFeedUrl('1.2.3') === 'https://pengbao.ecombus.net/api/desktop/downloads/archive/1.2.3/'`
- build-version-index derived archive URL uses the same ecombus archive URL.

- [ ] **Step 2: Run tests to confirm failure**

Run: `npx vitest run test/pengbao-feed-version.test.ts test/version-catalog.test.ts test/update-config.test.ts test/build-version-index.test.ts test/update-rollout.test.ts`

- [ ] **Step 3: Implement defaults**

In `update-config.ts`, make absent `strategy` inherit `DEFAULT_UPDATE_CONFIG.strategy` instead of hard-coded `'policy'`; keep explicit metadata validation. Update comments referencing dshdesktop.com.

- [ ] **Step 4: Run tests to confirm pass**

Run the Step 2 command again.

- [ ] **Step 5: Commit** (`fix(update): point client update defaults at pengbao.ecombus.net`)

### Task 2: Remove Windows UKey signing and simplify modes in release.yml

**Files:**
- Modify: `.github/workflows/release.yml`
- Modify: `.github/scripts/validate_publish_source.py`
- Test: `test/release.test.ts`, `test/release-ci-scheduling.test.mjs`, `test/release-publish-recovery.test.mjs`, `test/signed-test-build.test.ts`, `test/append-version-index.test.ts`

- [ ] **Step 1: Update workflow inputs and validation**

`mode` options become `development`, `download`, `signed`, `publish`. Remove `prerelease`/`resign` branches. `source_run_id` only for `publish`; `signed` requires version and forbids source_run_id.

- [ ] **Step 2: Remove `sign-windows` job and `windows-x64-unsigned` handoff**

In `windows-x64`, for tag/signed builds: after the release build, create and verify `dist/pengbao-desktop-windows-x64.runtime.json` from `dist/win-unpacked/resources` with `final-runtime-manifest.cjs`; upload artifact `windows-x64` containing exe, blockmap, `latest.yml` and runtime json. Remove archive-windows-release handoff step if no longer used by any consumer.

- [ ] **Step 3: Remove `publish-signed-test` and `publish-prerelease`**

Delete both jobs. Remove prerelease options from all step conditions in `macos` and `windows-x64`, and remove prerelease version normalization.

- [ ] **Step 4: Update `validate_publish_source.py`**

`JOBS` drops `'Sign Windows package locally with UKey'`; `ARTIFACTS` remains macos-apple-silicon, macos-intel, windows-x64.

- [ ] **Step 5: Update tests for new scheduling/mode behavior and run**

Run: `npx vitest run test/release.test.ts test/release-ci-scheduling.test.mjs test/release-publish-recovery.test.mjs test/signed-test-build.test.ts test/append-version-index.test.ts` plus `python3 test/release-publish-source.py`.

- [ ] **Step 6: Commit** (`ci(release): drop Windows UKey signing and unused modes`)

### Task 3: Make `publish` OSS-only

**Files:**
- Modify: `.github/workflows/release.yml` (`publish` job)
- Test: `test/release-publish-recovery.test.mjs`, `test/update-popup-release.test.ts`, `test/feishu-release-notes.test.ts`, `test/release.test.ts`

- [ ] **Step 1: Trim publish steps**

Keep: checkout, validate original tag source (mode publish), bind release identity, setup-node/npm ci, artifact downloads, merge mac metadata, verify release assets, OSS mirror (`--artifact-prefix pengbao-desktop --mac-update-feed`). Delete: GitHub release notes/Copilot steps, Feishu gate/injection/review evidence, Create or update release step, ModelScope mirror, crash rollout, Feishu notes/notifications. Change OSS mirror to fail when `S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY` are empty instead of skipping. Publish job `needs` = `[validate-dispatch, macos, windows-x64]`; concurrency group renamed (e.g. `pengbao-desktop-oss-publish`).

- [ ] **Step 2: Update tests**

Rewrite publication recovery and popup/Feishu/append workflow assertions to match removal; keep script-level unit tests only if scripts remain. Run affected suites.

- [ ] **Step 3: Commit** (`ci(release): publish desktop releases to OSS only`)

### Task 4: Update runbook and run full verification

**Files:**
- Modify: `docs/release-runbook.md`

- [ ] **Step 1: Update runbook** for 4 modes, unsigned Windows, OSS-only publication, no ModelScope/Feishu/UKey.
- [ ] **Step 2: Run targeted + typecheck**

Run: `npx vitest run test/release.test.ts test/release-ci-scheduling.test.mjs test/release-publish-recovery.test.mjs test/download-release.test.ts test/pengbao-feed-version.test.ts test/update-config.test.ts test/version-catalog.test.ts test/build-version-index.test.ts test/update-rollout.test.ts test/signed-test-build.test.ts test/update-popup-release.test.ts test/feishu-release-notes.test.ts test/append-version-index.test.ts` and `npm run typecheck`, `python3 test/release-publish-source.py`, `python3 -I test/mirror-to-oss.test.py`.

- [ ] **Step 3: Commit** (`docs(release): update runbook for OSS-only flow`)
