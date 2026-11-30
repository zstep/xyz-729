import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const VERSION_INPUT = /^v?\d+\.\d+\.\d+(?:\.([1-9]\d*))?(?:[-+][0-9A-Za-z.-]+)?$/
const CLIENT_REVISION = /^(\d+\.\d+\.\d+)\.([1-9]\d*)$/

/**
 * The public four-part client version stays in tags and installers, while npm
 * receives a valid SemVer whose build metadata carries the same revision.
 */
export function normalizeReleaseVersion(input) {
  if (typeof input !== 'string' || !VERSION_INPUT.test(input)) {
    throw new Error('Release version must be vX.Y.Z[.N] or X.Y.Z[.N]')
  }
  const publicVersion = input.replace(/^v/, '')
  const match = CLIENT_REVISION.exec(publicVersion)
  return match === null ? publicVersion : `${match[1]}+pengbao.${match[2]}`
}

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : undefined
}

/**
 * Rewrite the checked-out manifests directly. Invoking npm on Windows spawns
 * `npm.cmd` through `execFileSync`, which Node rejects with EINVAL.
 */
export async function applyReleaseVersion(root, input) {
  const version = normalizeReleaseVersion(input)
  const update = async (file, apply) => {
    const path = join(root, file)
    const manifest = JSON.parse(await readFile(path, 'utf8'))
    apply(manifest)
    await writeFile(path, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  }
  await update('package.json', manifest => { manifest.version = version })
  await update('package-lock.json', manifest => {
    manifest.version = version
    const rootPackage = record(record(manifest.packages)?.[''])
    if (rootPackage !== undefined) rootPackage.version = version
  })
  return version
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const input = process.env.RELEASE_TAG ?? process.argv[2]
  if (typeof input !== 'string') throw new Error('Usage: node normalize-release-version.mjs vX.Y.Z[.N] or X.Y.Z[.N]')
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
  console.log(`Normalized release version to ${await applyReleaseVersion(root, input)}`)
}
