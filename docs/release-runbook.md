# Desktop release runbook

## Runtime and update qualification gates

After-pack writes and verifies an `assembled` inventory from the actual ASAR/unpacked resources before signing. After the last signature/notarization/staple operation, CI creates an external `.runtime.json` sidecar from final resource bytes and verifies it without changing the signed application. The unsigned Windows build creates and verifies its `.runtime.json` sidecar directly in the Windows build job. The sidecar travels with its matching installers. Missing production dependencies, unlocked versions, wrong dependency resolution, absent native payloads or required execution bits fail qualification. See [the source/build contract](source-build-contract.md).

Windows installers are unsigned; publication retains final artifact hash checks and the runtime sidecar verification. Native update transport checks are available as optional manual diagnostics; publication and recovery do not require a separate qualification job, artifact or proof record. See [manual update verification commands and materials](../scripts/verify/update-qualification.md).

These repository gates do not themselves publish anything. Publication is handled solely by the OSS `publish` job.

## Manual workflow dispatch

The `Release desktop installers` Run workflow form has five inputs:

| Input | Use |
| --- | --- |
| `mode` | `development` (default), `download`, `signed`, `release`, or `publish` |
| `target` | `all` (default), `macos`, or `windows`; recovery publication requires `all` |
| `version` | Leave empty for development/download. Use non-`v` semver for signed; public revisions use `X.Y.Z.N` (for example `0.13.3.1`) and map to npm `X.Y.Z+pengbao.N`; use the existing `vX.Y.Z[.N]` tag for publish |
| `source_run_id` | Original workflow run ID, required only for publish |
| `checks` | `standard` (default) or `extended` (adds Windows full tests, three-scale recovery UI, packaged desktop smoke and development archive verification) |

- `development`: unsigned Dev packages, no signing or publication; uses the checked-out package version. Leave version and source empty.
- `download`: unsigned public download-page packages; publishes the three installers, catalog and Windows `latest.yml` to OSS via `publish-downloads`. Leave version and source empty.
- `signed`: production-identity signed macOS packages and unsigned Windows packages, e.g. `version=0.13.0-test.4` or `version=0.13.3.1`. Artifacts remain in GitHub Actions for manual testing; nothing is uploaded to ModelScope, GitHub Releases, Feishu or OSS. These builds use the production app id/update feed, so installed copies may later see the live `latest` channel.
- `release`: build the same signed macOS + unsigned Windows packages from the selected branch and publish them to OSS as a formal version, e.g. `target=all`, `version=0.16.0.13`. No tag or `source_run_id` is required; the release version is normalized like a tag release. Windows packages remain unsigned.
- `publish`: recover official OSS publication after all native builds succeed on a tag run. For example, from reviewed tooling on `main`:

  ```bash
  gh workflow run release.yml --ref main -f mode=publish -f target=all \
    -f version=v0.13.3.1 -f source_run_id=40618960397
  ```

  The workflow validates repository, unchanged tag SHA, original workflow, successful native jobs and unexpired artifacts; reuses the three artifacts; repeats asset checks. It never moves tags or changes installers. Do not use it to bypass failed packaging or recover expired artifacts.

Signed release packages (tag pushes, `signed` and `publish`) use `electron-builder.release.cjs` and produce `pengbao-desktop-*` artifacts (`pengbao-desktop-mac-arm64.dmg`/`.zip`, `pengbao-desktop-mac-x64.dmg`/`.zip` and `pengbao-desktop-windows-x64-setup.exe`). The `publish` job merges `latest-mac-arm64.yml`/`latest-mac-x64.yml` into `latest-mac.yml` and mirrors the signed macOS installers, the macOS ZIPs and both generic update feeds (`latest.yml` and an encoded-version `latest-mac.yml`) to OSS under `pengbao/desktop/`; macOS clients then self-update through Squirrel.Mac and Windows clients through the OSS `latest.yml` feed. The unsigned `download` mode keeps `pengbao-ai-*` names and its macOS builds stay on the website download-page flow (`dshDesktopChannel=download`). Development packages remain unsigned and never use the update feed.

Official releases still start by pushing a `v*` tag. The form is not an alternative to creating the official tag. `target` is honored: macOS-only runs do not build Windows and Windows-only runs do not build macOS.

The former `signed_version`, `prerelease_tag` and `release_tag` fields are now `version`; `unsigned_run_id` is now `source_run_id`. Update saved CLI/API dispatch commands accordingly. The four `windows_*` diagnostic booleans are replaced by `checks=extended`; individual diagnostic toggles are no longer exposed. The `prerelease` and `resign` modes were removed with the OSS-only workflow.

## Release history

Formal publication no longer writes ModelScope. The `publish` job mirrors the verified artifacts to OSS under `pengbao/desktop/` (`catalog.json`, `latest.yml`, `latest-mac.yml`, `versions.json` and installers). The historical `backfill-archive.yml` workflow remains for ModelScope archive maintenance and is not part of OSS publication.

## Build layout and timing

Windows packages are unsigned and uploaded directly by the Windows build job; there is no separate signing job or runner. Native builds start after dispatch validation; there is no separate preparation or validation job. The existing `npm run build` prepares Office/PPT assets and compiles the application. Cache-backed generation avoids paying another runner's checkout/install/transfer overhead for a PPT build measured at about eleven seconds.

Common tests and typecheck run once on a platform already being built: Apple Silicon for `target=all`, release tags and macOS-only dispatch; Windows for Windows-only dispatch and PRs. Intel does not repeat common tests. When macOS owns the common suite, Windows uses `vitest.windows.config.ts` for platform regressions. `checks=extended` explicitly permits a second full suite on Windows during all-platform diagnosis. The existing full-suite exclusions for expensive document/PPT fidelity tests and the separate PPT font workflow are unchanged.

The complete Windows suite runs as two concurrent jobs, one per `--mode` phase (`windows-parallel` and `windows-serial`), each capped at 30 minutes; both perform their own cached install and build. The Windows packaging job depends on both phases and fails through an explicit gate step when either phase failed, so a skipped packaging job cannot hide a test failure. The previous single step ran the two phases back to back under a 15-minute cap, which is shorter than the suite's measured wall time and serializes all file execution behind the `CI=true` configuration path.

Both macOS architectures and Windows retain native packaging, `verify-target` and afterPack gates. Generated Office templates/PPT assets use a cross-OS cache keyed by source/lockfile inputs; only generated portable assets are shared, never node_modules or a target Python/Office runtime. A cold or stale generated cache is rebuilt by the native build; the existing fingerprints remain authoritative. Parallel cold jobs may each generate assets before the first cache is saved. This is preferable to a permanently serialized extra preparation stage for every build.

The redundant source Harness startup probe is removed. Each package still runs the mandatory afterPack gates for Harness/bootstrap, dependency closure, terminal/speech natives, PPT and Office. The additional Windows desktop launch/workspace/session smoke and three-scale recovery UI checks are distinct from those gates; both are enabled by `checks=extended`. Standard validation is the default; extended checks apply only to manual dispatch. These extra checks are not scheduled for PRs or release tags; choose extended validation when qualifying startup/recovery/runtime changes. These gates do not establish model-request or real user UI acceptance.

Office runtime downloads remain cached per native target, separately from generated template/PPT content. Windows checkout disables automatic CRLF conversion before checkout: the Office/PPT fingerprint hashes input bytes, so line-ending conversion would otherwise invalidate shared assets and regenerate previews. Native build jobs restore Electron downloads before `npm ci`; Electron 43's `electron_config_cache` and the builder's `ELECTRON_CACHE` point to the same restored directory. Windows additionally caches electron-builder downloads. Dependency installs keep postinstall enabled, use `--prefer-offline --no-audit --no-fund --timing`, and upload only structured npm timing JSON. The install-time advisory report was informational, not a failing security gate; audit findings should be handled separately from repeated build installs. npm's download cache avoids refetching packages but does not preserve `node_modules` or skip extraction, integrity verification or patch replay. Cache visibility remains scoped by GitHub to the current/default/base branch and platform; an identically named cache on an unrelated feature branch is not reusable. Local `npm test` and `package:*` commands still prepare their own inputs. Already compressed installer artifacts use `compression-level: 0` during upload.

GitHub Actions keeps new development installers for 3 days and other new workflow artifacts and logs for 7 days. Run `publish` recovery while the source tag run artifacts are available. `windows_smoke` checks the current build; there is no separate `smoke` dispatch mode. OSS remains the durable distribution copy.

Concurrency is grouped by ref and target: a Windows-only retry can run while an all-platform run finishes macOS notarization. Runs for the same ref and target remain serialized; publication still requires `target=all` (or a release tag) and is serialized in the `pengbao-desktop-oss-publish` group.

The self-hosted signer downloads artifacts in six concurrent 32 MiB ranges through `gh`, retries bounded requests, and checks the complete archive against GitHub's SHA-256 digest before extraction. A real 668,014,109-byte signing artifact downloaded and verified in 149 seconds on the signing host; the previous single stream was still incomplete after ten minutes. Throughput depends on the network. A short response, failed transfer or digest mismatch leaves an existing verified output untouched and removes temporary parts.

PPT packages are generated under `.build/ppt-runtime/packages/` and overlaid into the Electron package. The `afterPack` gate (`scripts/release/after-pack.cjs`) loads `dsh-ppt` and `dsh-ppt-composer` through `app.asar` on the packaged Electron runtime, including native imports and template previews, and fails when any Mach-O, ELF or PE file is packed inside `app.asar` instead of being matched by `asarUnpack`. A successful source build alone does not verify the packaged paths. The Office afterPack gate also executes the packaged Python and skills, generates/reopens DOCX/PPTX/XLSX, checks OPC slash paths, and converts all three with the packaged LibreOffice CLI. Signed Windows installation smokes repeat this check from both installation directories. Python is carried in `resources/office-runtime`, outside ASAR; the fixed runtime and wheel provenance is documented in [Office runtime](office-runtime.md).

The build rejects external main/preload imports absent from the packaged dependency contract. Before signing, afterPack verifies unpacked resource sizes/hashes, production dependency manifests and required Harness peers, then runs a temporary Safe Mode Harness, authenticated HTML/bootstrap registration, node-pty and speech native loading with the packaged Electron runtime. The signed Windows smoke repeats the runtime probe using installed paths and does not require checkout dependencies. This probe does not establish browser UI activation or a successful model request; perform native UI acceptance separately. The unpacked hashes belong to the pre-sign payload and must not be compared against binaries changed by signing. `node scripts/verify/verify-desktop-navigation.mjs` is an additional interactive-desktop check of splash rendering and window navigation cancellation.

## Windows packaging archive

Formal signed, `signed` and tag Windows builds create the final runtime sidecar (`pengbao-desktop-windows-x64.runtime.json`) from `dist/win-unpacked/resources` inside the Windows build job and upload it with the installer, blockmap and `latest.yml` as the `windows-x64` artifact. No UKey handoff archive is produced. `scripts/release/archive-windows-release.mjs` remains available for local diagnostics.

## Microphone permissions and voice-input qualification

The permission baseline follows the official Desktop at [f3803c9](https://github.com/deepseek-ai/deepseek-harness/tree/f3803c96974ad4a94195fb97e5c637e9c2a3afe3/apps/desktop): its [microphone handlers](https://github.com/deepseek-ai/deepseek-harness/blob/f3803c96974ad4a94195fb97e5c637e9c2a3afe3/apps/desktop/src/microphone-permissions.ts), [entitlements](https://github.com/deepseek-ai/deepseek-harness/blob/f3803c96974ad4a94195fb97e5c637e9c2a3afe3/apps/desktop/scripts/macos-entitlements.plist), and [builder configuration](https://github.com/deepseek-ai/deepseek-harness/blob/f3803c96974ad4a94195fb97e5c637e9c2a3afe3/apps/desktop/scripts/electron-builder-config.mjs). Desktop grants only audio-only media requests from the secured window's trusted main frame. The legacy loopback renderer must match that window's current origin, including its runtime port. macOS permission checks also require system authorization; requests call `systemPreferences.askForMediaAccess('microphone')` and return false on denial or failure. Other permissions retain our explicit clipboard-write/notifications whitelist rather than upstream's permissive non-media fallback. Camera, screen capture, external pages, subframes, and other session contents are not authorized. The custom shell protocol already has secure-context support and needs no extra privileges.

macOS requires all three layers: Electron permission handlers, a nonempty `NSMicrophoneUsageDescription`, and `com.apple.security.device.audio-input` in the Hardened Runtime signature. Both main-app and helper signing use `build/entitlements.mac.plist`, preserving the pre-existing JIT/native-module flags without adding other device entitlements. The signed notarization path checks the final main and Electron helper signatures plus the generated usage description before submission; missing permissions fail the build. This check does not record audio or prove speech recognition works.

Qualify a newly signed build using an isolated development profile or test machine, without resetting the production profile or system privacy database:

1. On macOS, start with microphone permission not yet decided, click voice input and confirm the OS prompt appears. Allow access, speak, stop, and verify text appears in the draft. Separately deny access and verify the UI reports permission failure; re-enable access in System Settings and retry after restarting if required by macOS.
2. On Windows, verify audio capture with the OS microphone privacy setting allowed and denied. No macOS authorization API is called there. Native Windows validation cannot be replaced by the policy unit tests.
3. Confirm camera/mixed requests, external origins, subframes and another window sharing the session remain denied. Changing the loopback port must not grant the previous origin access.
4. If recording works but no text appears, check input-device selection and speech-provider/model preparation separately. A native permission grant, a successful recording, and a successful transcript are distinct acceptance stages.

## macOS signing intermediate certificate

The signing keychain preparation downloads the Apple Developer ID G2 intermediate with a 15-second deadline per attempt, including response-body consumption. Network failures/timeouts and HTTP 408, 429 or 5xx responses get at most three attempts with 1-second and 2-second backoff. Permanent HTTP errors such as 403/404 and checksum mismatches immediately try the checked-in [public certificate](../scripts/release/certificates/developer-id-g2.pem). The fallback is resolved relative to the helper module, independently of the runner working directory.

Both remote DER bytes and the local PEM converted to DER must match the existing fixed SHA-256 `f16cd3c54c7f83cea4bf1a3e6a0819c8aaa8e4a1528fd144715f350643d2df3a`. No intermediate import file is written until verification succeeds. If neither source verifies, signing fails and the existing temporary-keychain cleanup runs. Certificate provenance and rotation instructions are in the [certificate notes](../scripts/release/certificates/README.md). This fallback contains only a public intermediate; the signing identity and private key still come from the existing secrets.

## macOS app notarization retries

App notarization runs in `scripts/release/notarize-macos.mjs`, an `afterSign` hook that finishes before DMG/ZIP creation. The built-in electron-builder notarization is disabled to avoid duplicate submissions. The hook uses the existing `@electron/notarize` API for submission and acceptance, then recovers stapling failures and validation failures 65/68/69 with up to 6 fresh calls, waiting 10/20/30/40/50/60 seconds and limiting each call to 60 seconds. Retry subprocess timeouts are also retried. Rejected notarization and permanent errors fail immediately; successful stapling must pass `stapler validate`. The later DMG stapling and validation in the release workflow use progressive backoff (up to 6 attempts with 15s/10s increments) across both Apple Silicon and Intel to accommodate Apple CloudKit global replication delays. A network error talking to Apple CloudKit during stapling therefore no longer fails the release job prematurely.

## Windows code signing

Windows installers are deliberately unsigned. Windows clients still auto-update through the OSS `latest.yml` feed because the packaged `app-update.yml` contains no `publisherName`, so electron-updater does not require Authenticode. First manual installs may show a Windows SmartScreen warning. `DESKTOP_WINDOWS_SIGNING_PIN` and the self-hosted UKey runner are no longer used by the release workflow.

### App notarization network recovery

If Apple accepts the upload but the SDK fails with a transient network timeout while querying `/submissions/<id>`, the app hook resumes `notarytool wait` for that exact submission. It retries up to six times with 10–60 second backoff and a bounded wait per command, then staples and validates the ticket before packaging continues. It never resubmits an upload with an unknown outcome. Missing submission IDs, authentication errors, malformed responses and rejected notarization fail immediately. The separate DMG submit command is unchanged.

### Signed test artifacts

Signed test builds upload macOS and Windows artifacts to the workflow run only. They do not send notifications, upload to ModelScope, create GitHub Releases or publish to OSS. The signed test build uses the production app id/update feed, so installed copies may later see the live `latest` channel.
