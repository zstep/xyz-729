import { execFileSync } from 'node:child_process'

const input = process.env.RELEASE_TAG ?? process.argv[2]
if (typeof input !== 'string' || !/^v?\d+\.\d+\.\d+(?:\.\d+)?(?:[-+][0-9A-Za-z.-]+)?$/.test(input)) {
  throw new Error('Usage: node normalize-release-version.mjs vX.Y.Z[.N] or X.Y.Z[.N]')
}

const publicVersion = input.replace(/^v/, '')
const match = /^(\d+\.\d+\.\d+)\.([1-9]\d*)$/.exec(publicVersion)
const npmVersion = match === null ? publicVersion : `${match[1]}+pengbao.${match[2]}`
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
execFileSync(npm, ['version', '--no-git-tag-version', '--allow-same-version', npmVersion], { stdio: 'inherit' })
