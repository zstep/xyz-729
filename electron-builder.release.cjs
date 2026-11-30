// Signed production packages expose the public four-part client version.
// npm stores the client revision in SemVer build metadata for reproducible installs.
const { build, version } = require('./package.json')
const publicVersion = version.replace(/\+pengbao\.([1-9]\d*)$/, '.$1')

module.exports = {
  ...build,
  buildVersion: publicVersion,
  extraMetadata: {
    ...build.extraMetadata,
    version: publicVersion,
    shortVersion: publicVersion,
    shortVersionWindows: publicVersion
  },
  mac: { ...build.mac, bundleShortVersion: publicVersion }
}
