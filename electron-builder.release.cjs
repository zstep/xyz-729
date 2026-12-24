// Signed production packages expose the public four-part client version.
// npm stores the client revision in SemVer build metadata for reproducible installs.
const { build, version } = require('./package.json')
const publicVersion = version.replace(/\+pengbao\.([1-9]\d*)$/, '.$1')

module.exports = {
  ...build,
  buildVersion: publicVersion,
  // Signed release assets keep the workflow/verifier `pengbao-desktop` names;
  // public unsigned download packages keep the `pengbao-ai` names.
  artifactName: 'pengbao-desktop-${os}-${arch}.${ext}',
  extraMetadata: {
    ...build.extraMetadata,
    version: publicVersion,
    shortVersion: publicVersion,
    shortVersionWindows: publicVersion
  },
  nsis: {
    ...build.nsis,
    artifactName: 'pengbao-desktop-windows-${arch}-setup.${ext}'
  },
  mac: { ...build.mac, bundleShortVersion: publicVersion }
}
