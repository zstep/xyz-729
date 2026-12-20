import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(root, 'package.json'))
const pkgDir = join(root, 'packages/pengbao-desktop-openui')

const EXPECTED = {
  '@openuidev/react-lang': '1.3.1',
  '@openuidev/react-ui': '0.20.6',
}

for (const [name, expected] of Object.entries(EXPECTED)) {
  const manifest = JSON.parse(await readFile(join(root, 'node_modules', name, 'package.json'), 'utf8'))
  if (manifest.version !== expected) {
    throw new Error(`Unexpected ${name} version ${manifest.version}; expected ${expected}`)
  }
}

const styles = await readFile(require.resolve('@openuidev/react-ui/index.css'), 'utf8')
const themeCss = await readFile(join(pkgDir, 'src/theme.css'), 'utf8')

const patchOpenUIValidation = {
  name: 'patch-openui-validation',
  setup(build) {
    build.onLoad({ filter: /@openuidev[\\/].*[\\/]dist[\\/].*\.mjs$/ }, async (args) => {
      let contents = await readFile(args.path, 'utf8')
      if (!contents.includes('This field is required')) return
      const needle = 'if (typeof value === "object" && value !== null && !Array.isArray(value) && Object.keys(value).length === 0) return true;'
      if (!contents.includes(needle)) {
        throw new Error('OpenUI validator patch target changed in ' + args.path)
      }
      contents = contents.replace(
        needle,
        'if (typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof Date) && Object.keys(value).length === 0) return true;',
      )
      return { contents, loader: 'js' }
    })
  },
}

const result = await build({
  entryPoints: [join(pkgDir, 'src/client.jsx')],
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'browser',
  target: ['chrome120'],
  minify: true,
  jsx: 'automatic',
  legalComments: 'none',
  external: [
    'react',
    'react-dom',
    'react-dom/client',
    'react-dom/server',
    'react/jsx-runtime',
    'react/jsx-dev-runtime',
    'react-native',
    '@modelcontextprotocol/sdk',
    'ai',
  ],
  define: {
    __OPENUI_STYLES__: JSON.stringify(styles),
    __OPENUI_THEME_CSS__: JSON.stringify(themeCss),
  },
  plugins: [patchOpenUIValidation],
  logLevel: 'warning',
})

const output = result.outputFiles.find(file => file.path.endsWith('.js') || file.path === '<stdout>')
if (!output) throw new Error('OpenUI client bundle produced no JavaScript output')

const bundle = `window.__ModuleLoader__.load({
  id: 'pengbao-desktop-openui',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
${output.text}
    return module.exports;
  }
})
`

if (!bundle.includes('render_openui') || !bundle.includes('conversation.chat.node')) {
  throw new Error('OpenUI client bundle is missing expected exports')
}

await writeFile(join(pkgDir, 'client.js'), bundle)
console.log(`Prepared OpenUI Desktop client (${(Buffer.byteLength(bundle) / 1024 / 1024).toFixed(2)} MiB)`)