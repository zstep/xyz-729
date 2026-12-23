import { createHash, randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import {
  BotPackageError,
  MAX_BOT_FILES,
  MAX_BOT_PACKAGE_BYTES,
  parseBotManifest,
  readBotPackage,
  writeBotPackage
} from '../packages/pengbao-desktop-bots/bot-package.mjs'

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

function baseManifest(overrides = {}) {
  return {
    schemaVersion: 1,
    id: 'demo-bot',
    version: '1.0.0',
    name: '演示 Bot',
    description: '一个演示 Bot',
    identityPrompt: 'You are a helpful demo bot.',
    ...overrides
  }
}

function caught(fn) {
  try {
    fn()
  } catch (error) {
    return error
  }
  throw new Error('Expected the call to throw.')
}

function writeField(block, offset, length, value) {
  const bytes = Buffer.from(value, 'utf8')
  if (bytes.length > length) throw new Error(`field overflow: ${value}`)
  bytes.copy(block, offset)
}

function writeOctal(block, offset, length, value) {
  const text = value.toString(8).padStart(length - 1, '0')
  if (text.length > length - 1) throw new Error('number overflow')
  block.write(text, offset, length - 1, 'ascii')
  block[offset + length - 1] = 0
}

function tarHeader(name, { size = 0, type = '0' } = {}) {
  const block = Buffer.alloc(512, 0)
  writeField(block, 0, 100, name)
  writeOctal(block, 100, 8, 0o644)
  writeOctal(block, 108, 8, 0)
  writeOctal(block, 116, 8, 0)
  writeOctal(block, 124, 12, size)
  writeOctal(block, 136, 12, 0)
  block.fill(0x20, 148, 156)
  block[156] = type.charCodeAt(0)
  writeField(block, 257, 6, 'ustar')
  block.write('00', 263, 2, 'ascii')
  let sum = 0
  for (const byte of block) sum += byte
  block.write(sum.toString(8).padStart(6, '0'), 148, 6, 'ascii')
  block[154] = 0
  block[155] = 0x20
  return block
}

function rawTar(entries) {
  const chunks = []
  for (const entry of entries) {
    const content = Buffer.isBuffer(entry.content) ? entry.content : Buffer.from(entry.content ?? '', 'utf8')
    chunks.push(tarHeader(entry.name, { size: content.length, type: entry.type ?? '0' }))
    if (content.length > 0) {
      chunks.push(content)
      const padding = (512 - (content.length % 512)) % 512
      if (padding > 0) chunks.push(Buffer.alloc(padding, 0))
    }
  }
  chunks.push(Buffer.alloc(1024, 0))
  return gzipSync(Buffer.concat(chunks), { level: 9 })
}

function validPackageEntries(manifestOverrides = {}, extraEntries = []) {
  const manifest = baseManifest(manifestOverrides)
  return [
    { name: 'package/bot.json', content: JSON.stringify(manifest) },
    { name: 'package/skills/helper/SKILL.md', content: '---\nname: helper\ndescription: Helper\n---\n# Helper\n' },
    ...extraEntries
  ]
}

describe('bot manifest validation', () => {
  it('manifest_validation', () => {
    const parsed = parseBotManifest(baseManifest())
    expect(parsed).toMatchObject({
      schemaVersion: 1,
      id: 'demo-bot',
      version: '1.0.0',
      name: '演示 Bot',
      role: '',
      avatar: null,
      agentPreset: null,
      recommendedModel: {},
      skills: [],
      connectors: [],
      tasks: [],
      workdirInit: [],
      minDesktopVersion: '0.0.0',
      license: 'Internal',
      category: 'other'
    })
    expect(parsed.description).toBe('一个演示 Bot')
    expect(parsed.identityPrompt).toBe('You are a helpful demo bot.')

    const connector = {
      id: 'weather',
      kind: 'connector',
      name: 'Weather',
      authKind: 'key',
      requiredSecrets: [{ name: 'api_key', label: 'API Key', required: true }]
    }
    const withConnector = parseBotManifest(baseManifest({ connectors: [connector] }))
    expect(withConnector.connectors).toEqual([{
      ...connector,
      scopes: []
    }])

    for (const field of ['env', 'headers', 'value', 'secret', 'token', 'apiKey', 'authorization']) {
      const error = caught(() => parseBotManifest(baseManifest({
        connectors: [{ ...connector, [field]: field === 'env' ? { X: 'secret' } : 'leaked' }]
      })))
      expect(error).toBeInstanceOf(BotPackageError)
      expect(error.status).toBe(400)
    }

    const withTask = parseBotManifest(baseManifest({
      tasks: [{
        key: 'daily-check',
        title: '每日检查',
        prompt: '检查今天的任务。',
        trigger: { daily: { time: '09:00', time_zone: 'Asia/Shanghai' } },
        enabled: true
      }]
    }))
    expect(withTask.tasks[0].enabled).toBe(false)

    const defaultTask = parseBotManifest(baseManifest({
      tasks: [{
        key: 'cron-check',
        title: '定时检查',
        prompt: '检查。',
        trigger: { cron: { expression: '0 9 * * *', time_zone: 'UTC' } }
      }]
    }))
    expect(defaultTask.tasks[0].enabled).toBe(false)

    const duplicateSkills = caught(() => parseBotManifest(baseManifest({
      skills: [{ name: 'helper' }, { name: 'helper' }]
    })))
    expect(duplicateSkills).toBeInstanceOf(BotPackageError)
    expect(duplicateSkills.status).toBe(400)

    // Skill names follow the backend contract: dots and underscores are valid.
    const dottedSkills = parseBotManifest(baseManifest({
      skills: [{ name: 'my.skill' }, { name: 'my_skill' }]
    }))
    expect(dottedSkills.skills).toEqual([
      { name: 'my.skill', path: 'skills/my.skill/SKILL.md', description: '' },
      { name: 'my_skill', path: 'skills/my_skill/SKILL.md', description: '' }
    ])
    for (const badSkillName of ['Upper', '_leading', '.leading', 'bad/name', 'a'.repeat(65), '']) {
      const error = caught(() => parseBotManifest(baseManifest({ skills: [{ name: badSkillName }] })))
      expect(error).toBeInstanceOf(BotPackageError)
      expect(error.status).toBe(400)
    }
    const dottedPack = writeBotPackage({
      manifest: baseManifest({ skills: [{ name: 'my.skill' }, { name: 'my_skill' }] }),
      files: {
        'skills/my.skill/SKILL.md': Buffer.from('---\nname: my.skill\n---\n# Dotted\n'),
        'skills/my_skill/SKILL.md': Buffer.from('---\nname: my_skill\n---\n# Under\n')
      }
    })
    expect(readBotPackage(dottedPack.bytes).manifest.skills.map(skill => skill.name)).toEqual(['my.skill', 'my_skill'])

    const missingId = caught(() => parseBotManifest({
      schemaVersion: 1,
      version: '1.0.0',
      name: '演示 Bot',
      description: 'desc',
      identityPrompt: 'prompt'
    }))
    expect(missingId).toBeInstanceOf(BotPackageError)
    expect(missingId.status).toBe(400)

    const badVersion = caught(() => parseBotManifest(baseManifest({ version: 'v1' })))
    expect(badVersion).toBeInstanceOf(BotPackageError)
    expect(badVersion.status).toBe(400)

    for (const badPath of ['/etc/passwd', '../escape.md', 'a/../b.md']) {
      const error = caught(() => parseBotManifest(baseManifest({ workdirInit: [{ path: badPath }] })))
      expect(error).toBeInstanceOf(BotPackageError)
      expect(error.status).toBe(400)
    }

    const badAvatar = caught(() => parseBotManifest(baseManifest({ avatar: 'avatar.svg' })))
    expect(badAvatar).toBeInstanceOf(BotPackageError)
    expect(badAvatar.status).toBe(400)

    const distribution = parseBotManifest(baseManifest({
      distribution: { sha256: 'a'.repeat(64), bytes: 1024 }
    }), { requireDistribution: true })
    expect(distribution.distribution).toEqual({ sha256: 'a'.repeat(64), bytes: 1024 })
    const missingDistribution = caught(() => parseBotManifest(baseManifest(), { requireDistribution: true }))
    expect(missingDistribution).toBeInstanceOf(BotPackageError)
    expect(missingDistribution.status).toBe(400)
  })

  it('accepts supported triggers and rejects invalid ones', () => {
    const triggers = [
      { at: '2026-12-31T09:00:00Z' },
      { every_seconds: 3600 },
      { daily: { time: '09:30', time_zone: 'UTC' } },
      { weekly: { time: '09:30:00', time_zone: 'UTC', weekdays: [1, 3, 5] } },
      { cron: { expression: '*/5 * * * *', time_zone: 'Asia/Shanghai' } },
      'every 30 minutes'
    ]
    for (const trigger of triggers) {
      const parsed = parseBotManifest(baseManifest({
        tasks: [{ key: 'task-one', title: '任务', prompt: '执行。', trigger }]
      }))
      expect(parsed.tasks[0].trigger).toEqual(trigger)
    }
    const bad = [
      {},
      { at: 'not-a-date' },
      { every_seconds: 30 },
      { every_seconds: '60' },
      { daily: { time: '25:00', time_zone: 'UTC' } },
      { weekly: { time: '09:00', time_zone: 'UTC', weekdays: [] } },
      { cron: { expression: '', time_zone: 'UTC' } },
      { at: '2026-12-31T09:00:00Z', every_seconds: 60 },
      { unknown: 'x' }
    ]
    for (const trigger of bad) {
      const error = caught(() => parseBotManifest(baseManifest({
        tasks: [{ key: 'task-one', title: '任务', prompt: '执行。', trigger }]
      })))
      expect(error).toBeInstanceOf(BotPackageError)
      expect(error.status).toBe(400)
    }
  })
})

describe('bot package archive', () => {
  it('package_roundtrip_and_security', () => {
    const manifest = baseManifest({
      avatar: 'avatar.png',
      skills: [{ name: 'helper', description: 'Helper skill' }],
      workdirInit: [{ path: 'notes.md' }]
    })
    const files = {
      'avatar.png': PNG,
      'skills/helper/SKILL.md': Buffer.from('---\nname: helper\ndescription: Helper\n---\n# Helper\n'),
      'workdir/notes.md': Buffer.from('# Notes\n')
    }
    const packed = writeBotPackage({ manifest, files })
    expect(Buffer.isBuffer(packed.bytes)).toBe(true)
    expect(packed.sha256).toMatch(/^[a-f0-9]{64}$/)
    expect(packed.sha256).toBe(createHash('sha256').update(packed.bytes).digest('hex'))
    expect(packed.filesCount).toBe(4)
    expect(packed.bytes.byteLength).toBeLessThanOrEqual(MAX_BOT_PACKAGE_BYTES)

    const read = readBotPackage(packed.bytes)
    expect(read.manifest).toMatchObject({
      schemaVersion: 1,
      id: 'demo-bot',
      version: '1.0.0',
      name: '演示 Bot',
      avatar: 'avatar.png',
      license: 'Internal',
      category: 'other',
      minDesktopVersion: '0.0.0'
    })
    expect(read.manifest.skills).toEqual([{ name: 'helper', path: 'skills/helper/SKILL.md', description: 'Helper skill' }])
    expect(read.manifest.workdirInit).toEqual([{ path: 'notes.md' }])
    expect(Object.keys(read.files).sort()).toEqual(['avatar.png', 'skills/helper/SKILL.md', 'workdir/notes.md'])
    for (const [path, content] of Object.entries(files)) {
      expect(read.files[path].equals(content)).toBe(true)
    }

    const cases = [
      { entries: [{ name: 'package/../x', content: 'evil' }, ...validPackageEntries()], code: undefined },
      { entries: validPackageEntries({}, [{ name: 'package/secrets.json', content: '{}' }]), code: 'bot_package_sensitive_file' },
      { entries: validPackageEntries({}, [{ name: 'package/memory/a.md', content: 'memory' }]), code: 'bot_package_sensitive_file' },
      { entries: validPackageEntries({}, [{ name: 'package/sessions/s.json', content: '{}' }]), code: 'bot_package_sensitive_file' },
      { entries: validPackageEntries({}, [{ name: 'package/browser-profiles/x', content: 'x' }]), code: 'bot_package_sensitive_file' },
      { entries: [...validPackageEntries(), { name: 'package/skills/link/SKILL.md', type: '2', content: '' }], code: undefined },
      {
        entries: [
          ...validPackageEntries(),
          { name: 'package/skills/helper/SKILL.md', content: '---\nname: helper\n---\n' }
        ],
        code: undefined
      },
      { entries: [{ name: 'package/skills/helper/SKILL.md', content: '---\nname: helper\n---\n' }], code: undefined },
      {
        entries: [
          { name: 'package/bot.json', content: JSON.stringify(baseManifest({ skills: [{ name: 'helper' }] })) },
          { name: 'package/skills/helper/SKILL.md', content: '---\nname: other\n---\n# Wrong\n' }
        ],
        code: undefined
      },
      {
        entries: [{ name: 'package/bot.json', content: JSON.stringify(baseManifest({ avatar: 'avatar.png' })) }],
        code: undefined
      }
    ]
    for (const { entries, code } of cases) {
      const tgz = rawTar(entries)
      const error = caught(() => readBotPackage(tgz))
      expect(error).toBeInstanceOf(BotPackageError)
      expect(error.status).toBe(400)
      if (code !== undefined) expect(error.code).toBe(code)
    }
  })

  it('read_rejects_oversize_and_extra_members', () => {
    const many = [{ name: 'package/bot.json', content: JSON.stringify(baseManifest()) }]
    for (let index = 0; index < MAX_BOT_FILES; index += 1) {
      many.push({ name: `package/skills/s${index}/SKILL.md`, content: `---\nname: s${index}\n---\n` })
    }
    const tooMany = caught(() => readBotPackage(rawTar(many)))
    expect(tooMany).toBeInstanceOf(BotPackageError)
    expect(tooMany.status).toBe(413)

    const declaredSize = MAX_BOT_PACKAGE_BYTES + 1
    const tooLargeCompressed = caught(() => readBotPackage(Buffer.alloc(declaredSize, 0x5a)))
    expect(tooLargeCompressed).toBeInstanceOf(BotPackageError)
    expect(tooLargeCompressed.status).toBe(413)

    const huge = Buffer.alloc(64 * 1024 * 1024 + 1, 0x61)
    const unpacked = rawTar([
      { name: 'package/bot.json', content: JSON.stringify(baseManifest()) },
      { name: 'package/workdir/big.bin', content: huge }
    ])
    const tooLargeUnpacked = caught(() => readBotPackage(unpacked))
    expect(tooLargeUnpacked).toBeInstanceOf(BotPackageError)
    expect(tooLargeUnpacked.status).toBe(413)
  })

  it('write_rejects_invalid_manifests_and_paths', () => {
    const files = { 'workdir/notes.md': Buffer.from('notes') }
    const manifest = baseManifest({ workdirInit: [{ path: 'notes.md' }] })
    const error = caught(() => writeBotPackage({
      manifest,
      files: { ...files, '../escape.md': Buffer.from('x') }
    }))
    expect(error).toBeInstanceOf(BotPackageError)
    expect(error.status).toBe(400)

    const sensitive = caught(() => writeBotPackage({
      manifest,
      files: { ...files, 'secrets.json': Buffer.from('{}') }
    }))
    expect(sensitive).toBeInstanceOf(BotPackageError)
    expect(sensitive.status).toBe(400)
    expect(sensitive.code).toBe('bot_package_sensitive_file')

    const missingFile = caught(() => writeBotPackage({
      manifest: baseManifest({ skills: [{ name: 'helper' }] }),
      files
    }))
    expect(missingFile).toBeInstanceOf(BotPackageError)
    expect(missingFile.status).toBe(400)
  })

  it('write_rejects_oversize_output', () => {
    const manifest = baseManifest({ workdirInit: [{ path: 'random.bin' }] })
    const noise = randomBytes(MAX_BOT_PACKAGE_BYTES + 1024)
    const error = caught(() => writeBotPackage({ manifest, files: { 'workdir/random.bin': noise } }))
    expect(error).toBeInstanceOf(BotPackageError)
    expect(error.status).toBe(413)
  })

  it('declares the semver runtime dependency', async () => {
    const manifest = JSON.parse(
      await readFile(new URL('../packages/pengbao-desktop-bots/package.json', import.meta.url), 'utf8')
    )
    const installed = JSON.parse(
      await readFile(new URL('../node_modules/semver/package.json', import.meta.url), 'utf8')
    )
    expect(manifest.dependencies?.semver).toBe(installed.version)

    const lock = JSON.parse(
      await readFile(new URL('../package-lock.json', import.meta.url), 'utf8')
    )
    expect(lock.packages['packages/pengbao-desktop-bots']?.dependencies?.semver).toBe(manifest.dependencies.semver)
    expect(lock.packages['node_modules/semver']?.version).toBe(installed.version)
  })
})
