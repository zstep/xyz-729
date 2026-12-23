import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { build } from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

const ENTRY = 'packages/pengbao-desktop-bots/src/index.jsx'
const OUTPUT = 'packages/pengbao-desktop-bots/client.js'
const FOOTER = [
  'if (typeof module.exports.apply !== "function") {',
  '  throw new Error("pengbao-desktop-bots client bundle is missing apply");',
  '}',
  'if (exports !== module.exports) { exports.apply = module.exports.apply; exports.inject = module.exports.inject; }'
].join('\n')

function requiredModules(bundle) {
  return [...bundle.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/g)].map(match => match[1])
}

export async function buildBotsUi({ rootDir = root } = {}) {
  const entryPath = join(rootDir, ENTRY)
  const outputPath = join(rootDir, OUTPUT)
  const temporaryPath = `${outputPath}.tmp-${process.pid}`
  try {
    const result = await build({
      absWorkingDir: rootDir,
      entryPoints: [ENTRY],
      bundle: true,
      format: 'cjs',
      platform: 'browser',
      jsx: 'transform',
      external: ['react'],
      minify: true,
      write: false,
      legalComments: 'none',
      logLevel: 'warning',
      footer: { js: FOOTER }
    })
    const output = result.outputFiles.find(file => file.path.endsWith('.js') || file.path === '<stdout>') ?? result.outputFiles[0]
    if (!output) throw new Error(`esbuild produced no output for ${entryPath}`)
    const bundle = `window.__ModuleLoader__.load({
  id: 'pengbao-desktop-bots',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
${output.text}
    return module.exports;
  }
})
`
    if (!/[,\s]apply\s*:\s*\(\)\s*=>/.test(output.text)) {
      throw new Error('Bot client bundle export table is missing apply')
    }
    if (!bundle.includes('exports.apply')) {
      throw new Error('Bot client bundle is missing the apply export')
    }
    const requires = requiredModules(output.text)
    if (requires.length === 0 || requires.some(id => id !== 'react')) {
      throw new Error(`Bot client bundle must only require react, found: ${[...new Set(requires)].join(', ') || '(none)'}`)
    }
    let definition
    vm.runInNewContext(bundle, {
      window: {
        __ModuleLoader__: {
          load(value) {
            definition = value
          }
        }
      },
      console,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      queueMicrotask
    })
    if (!definition || definition.id !== 'pengbao-desktop-bots' || typeof definition.factory !== 'function') {
      throw new Error('Bot client bundle did not register a module-loader definition')
    }
    const client = definition.factory(name => {
      if (name === 'react') return {}
      throw new Error(`Unexpected require in Bot client bundle: ${name}`)
    })
    if (!client || typeof client.apply !== 'function' || !Array.isArray(client.inject)) {
      throw new Error('Bot client bundle does not export apply and inject')
    }
    await mkdir(dirname(outputPath), { recursive: true })
    await writeFile(temporaryPath, bundle, 'utf8')
    await rename(temporaryPath, outputPath)
    return { path: outputPath, bytes: Buffer.byteLength(bundle), requires }
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => {})
    await rm(outputPath, { force: true }).catch(() => {})
    throw error
  }
}

const invokedPath = process.argv[1] === undefined ? undefined : resolve(process.argv[1])
if (invokedPath !== undefined && invokedPath === fileURLToPath(import.meta.url)) {
  const result = await buildBotsUi()
  console.log(`Built ${OUTPUT} (${(result.bytes / 1024).toFixed(1)} KiB)`)
}