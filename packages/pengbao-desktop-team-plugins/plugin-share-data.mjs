import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { isMap, isSeq, parseDocument } from 'yaml'
import { workbenchProfileDirectory } from '../pengbao-desktop-workbenches/runtime-profile.mjs'

/**
 * Opt-in plugin data sharing for the team plugin market.
 *
 * Plugin runtime data is not part of the installed npm package. Only plugins
 * with a reviewed, side-effect-free allowlist below are exported, and only
 * their user-authored definitions (never arbitrary secrets or preferences).
 */
export const PLUGIN_SHARE_DATA_VERSION = 1
const MAX_SHARE_DATA_BYTES = 256 * 1024
const MAX_CUSTOM_EXPERTS = 200
const MAX_CUSTOM_TEAMS = 100
const CUSTOM_EXPERT_SLUG = /^custom-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu
const TEAM_CUSTOM_ID = /^team-custom-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu
const COORDINATOR_MODES = new Set(['template', 'custom'])
const COORDINATOR_TEMPLATE_IDS = new Set(['general', 'product', 'technical', 'content', 'data', 'research'])

const SHARE_ADAPTERS = new Map([
  ['@michengai/dsh-agency-agents', {
    settingsNamespace: 'agency-agents',
    fields: ['customTeams', 'customExperts', 'enabled', 'enabledTeams']
  }]
])

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const text = (value, max) => typeof value === 'string' && value.trim() !== '' && Array.from(value).length <= max
const normalizeName = value => String(value ?? '').trim().toLowerCase()
const clone = value => JSON.parse(JSON.stringify(value))

function optionalString(value, max) {
  if (value === undefined) return undefined
  return typeof value === 'string' && Array.from(value).length <= max ? value : undefined
}

function sanitizeExpert(value) {
  if (!isObject(value) || value.deleted === true) return undefined
  if (typeof value.slug !== 'string' || !CUSTOM_EXPERT_SLUG.test(value.slug)) return undefined
  if (!text(value.name, 40) || !text(value.description, 160)) return undefined
  if (typeof value.division !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(value.division)) return undefined
  if (!text(value.prompt, 20_000)) return undefined
  const expert = {
    slug: value.slug,
    name: value.name.trim(),
    description: value.description.trim(),
    division: value.division,
    emoji: typeof value.emoji === 'string' && value.emoji.length <= 32 ? value.emoji : '🧩',
    avatar: Number.isInteger(value.avatar) && value.avatar >= 0 && value.avatar <= 35 ? value.avatar : 0,
    prompt: value.prompt.trim()
  }
  return expert
}

function sanitizeTeamMember(value) {
  if (!isObject(value) || !text(value.expertSlug, 128) || !text(value.duty, 100) || typeof value.instructions !== 'string'
    || Array.from(value.instructions).length > 2_000) return undefined
  return { expertSlug: value.expertSlug.trim(), duty: value.duty.trim(), instructions: value.instructions }
}

function sanitizeTeam(value) {
  if (!isObject(value) || value.builtin === true) return undefined
  if (typeof value.id !== 'string' || !TEAM_CUSTOM_ID.test(value.id)) return undefined
  if (!text(value.name, 40) || /[@\r\n\u0000-\u001f]/u.test(value.name)) return undefined
  if (!text(value.description, 160) || !text(value.goal, 2_000)) return undefined
  if (!Array.isArray(value.tags) || value.tags.length > 3 || value.tags.some(tag => !text(tag, 16))) return undefined
  if (typeof value.constraints !== 'string' || Array.from(value.constraints.trim()).length > 2_000) return undefined
  if (!text(value.deliveryRequirements, 2_000)) return undefined
  if (!Array.isArray(value.members) || value.members.length < 2 || value.members.length > 8) return undefined
  const members = value.members.map(sanitizeTeamMember)
  if (members.some(member => member === undefined)) return undefined
  if (new Set(members.map(member => member.expertSlug)).size !== members.length) return undefined
  if (!Array.isArray(value.examples) || value.examples.length < 1 || value.examples.length > 3 || value.examples.some(example => !text(example, 1_000))) return undefined
  if (!COORDINATOR_MODES.has(value.coordinatorMode) || !COORDINATOR_TEMPLATE_IDS.has(value.coordinatorTemplateId)) return undefined
  if (value.coordinatorTemplateVersion !== 1 || typeof value.coordinatorPrompt !== 'string'
    || Array.from(value.coordinatorPrompt).length > 12_000) return undefined
  if (value.coordinatorMode === 'custom' && value.coordinatorPrompt.trim() === '') return undefined
  return {
    id: value.id,
    builtin: false,
    name: value.name.trim(),
    description: value.description.trim(),
    tags: [...value.tags],
    goal: value.goal.trim(),
    constraints: value.constraints.trim(),
    deliveryRequirements: value.deliveryRequirements.trim(),
    members,
    examples: [...value.examples],
    coordinatorMode: value.coordinatorMode,
    coordinatorTemplateId: value.coordinatorTemplateId,
    coordinatorTemplateVersion: 1,
    coordinatorPrompt: value.coordinatorPrompt
  }
}

function stringList(value) {
  return Array.isArray(value) ? value.filter(item => typeof item === 'string' && item !== '') : []
}

/** Normalize a share payload from disk or a market catalog. */
export function normalizePluginShareData(value, pluginName) {
  if (!isObject(value) || value.version !== PLUGIN_SHARE_DATA_VERSION) return undefined
  const expected = pluginName ?? value.plugin
  if (typeof expected !== 'string' || value.plugin !== expected) return undefined
  const adapter = SHARE_ADAPTERS.get(expected)
  if (adapter === undefined || value.settingsNamespace !== adapter.settingsNamespace || !isObject(value.settings)) return undefined
  const serialized = JSON.stringify(value)
  if (Buffer.byteLength(serialized) > MAX_SHARE_DATA_BYTES) return undefined
  const experts = (Array.isArray(value.settings.customExperts) ? value.settings.customExperts : [])
    .map(sanitizeExpert).filter(Boolean).slice(0, MAX_CUSTOM_EXPERTS)
  const teams = (Array.isArray(value.settings.customTeams) ? value.settings.customTeams : [])
    .map(sanitizeTeam).filter(Boolean).slice(0, MAX_CUSTOM_TEAMS)
  if (experts.length === 0 && teams.length === 0) return undefined
  const teamIds = new Set(teams.map(team => team.id))
  const enabledTeams = [...new Set(stringList(value.settings.enabledTeams).filter(id => teamIds.has(id)))]
  const expertSlugs = new Set(experts.map(expert => expert.slug))
  const enabledTeamMembers = new Set(teams.filter(team => enabledTeams.includes(team.id)).flatMap(team => team.members.map(member => member.expertSlug)))
  const enabled = [...new Set([
    ...stringList(value.settings.enabled).filter(slug => expertSlugs.has(slug) || enabledTeamMembers.has(slug)),
    ...enabledTeamMembers
  ])]
  return {
    version: PLUGIN_SHARE_DATA_VERSION,
    plugin: expected,
    settingsNamespace: adapter.settingsNamespace,
    settings: { customExperts: experts, customTeams: teams, enabled, enabledTeams }
  }
}

function patchFiles(home) {
  const profile = workbenchProfileDirectory(home)
  return {
    profile: join(profile, 'cordis.patch.yml'),
    home: join(home, 'cordis.patch.yml')
  }
}

function configFromPatchText(text, entryId) {
  if (typeof text !== 'string' || text.trim() === '') return undefined
  const document = parseDocument(text, { logLevel: 'silent' })
  if (document.errors.length > 0 || !isSeq(document.contents)) return undefined
  let config
  for (const row of document.contents.items) {
    if (!isMap(row) || row.has('insert') || row.get('id') !== entryId || !row.has('config')) continue
    const value = row.get('config')
    if (isMap(value) || isObject(value)) config = typeof value.toJSON === 'function' ? value.toJSON() : value
  }
  return isObject(config) ? config : undefined
}

async function readPatchConfig(path, entryId) {
  try {
    return configFromPatchText(await readFile(path, 'utf8'), entryId)
  } catch {
    return undefined
  }
}

/** Collect allowlisted user-authored definitions for a publishable plugin. */
export async function collectPluginShareData(pluginName, home = process.env.DSH_HOME) {
  const adapter = SHARE_ADAPTERS.get(pluginName)
  if (adapter === undefined || typeof home !== 'string' || home === '') return undefined
  const files = patchFiles(home)
  let config = await readPatchConfig(files.profile, adapter.settingsNamespace)
  const homeConfig = await readPatchConfig(files.home, adapter.settingsNamespace)
  if (homeConfig !== undefined) config = homeConfig
  if (config === undefined) return undefined

  const experts = (Array.isArray(config.customExperts) ? config.customExperts : [])
    .map(sanitizeExpert).filter(Boolean).slice(0, MAX_CUSTOM_EXPERTS)
  const teams = (Array.isArray(config.customTeams) ? config.customTeams : [])
    .map(sanitizeTeam).filter(Boolean).slice(0, MAX_CUSTOM_TEAMS)
  if (experts.length === 0 && teams.length === 0) return undefined
  const teamIds = new Set(teams.map(team => team.id))
  const enabledTeams = [...new Set(stringList(config.enabledTeams).filter(id => teamIds.has(id)))]
  const expertSlugs = new Set(experts.map(expert => expert.slug))
  const enabledTeamMembers = new Set(teams.filter(team => enabledTeams.includes(team.id)).flatMap(team => team.members.map(member => member.expertSlug)))
  const enabled = [...new Set([
    ...stringList(config.enabled).filter(slug => expertSlugs.has(slug) || enabledTeamMembers.has(slug)),
    ...enabledTeamMembers
  ])]
  const normalized = normalizePluginShareData({
    version: PLUGIN_SHARE_DATA_VERSION,
    plugin: pluginName,
    settingsNamespace: adapter.settingsNamespace,
    settings: { customExperts: experts, customTeams: teams, enabled, enabledTeams }
  }, pluginName)
  if (normalized === undefined) throw new Error('插件的共享自定义专家/团队数据过大或格式无效。')
  return normalized
}

function mergedExpertsIndex(existingExperts) {
  const index = new Map()
  existingExperts.forEach((expert, position) => {
    if (typeof expert.slug === 'string' && !index.has(expert.slug)) index.set(expert.slug, position)
  })
  return index
}

function mergeArrays(existing, incoming, keyOf, limit) {
  const result = Array.isArray(existing) ? existing.map(clone) : []
  const seen = new Set(result.map(keyOf).filter(Boolean))
  let added = 0
  let skipped = 0
  for (const item of incoming) {
    const key = keyOf(item)
    if (!key || seen.has(key)) { skipped += 1; continue }
    if (result.length >= limit) { skipped += 1; continue }
    result.push(clone(item))
    seen.add(key)
    added += 1
  }
  return { result, added, skipped }
}

/** Merge shared definitions into a plugin's existing config without overwriting local definitions. */
export function mergePluginShareData(existingConfig, shareData) {
  const normalized = normalizePluginShareData(shareData)
  if (normalized === undefined) {
    return { config: isObject(existingConfig) ? clone(existingConfig) : {}, changed: false, summary: { expertsAdded: 0, expertsUpdated: 0, teamsAdded: 0, teamsUpdated: 0, teamsSkipped: 0, skippedNames: [] } }
  }
  const config = isObject(existingConfig) ? clone(existingConfig) : {}
  const existingExperts = Array.isArray(config.customExperts) ? config.customExperts.filter(isObject) : []
  const existingTeams = Array.isArray(config.customTeams) ? config.customTeams.filter(isObject) : []
  const localExpertIndex = new Map(mergedExpertsIndex(existingExperts))
  const localExpertNames = new Set(existingExperts.filter(expert => expert.deleted !== true).map(expert => normalizeName(expert.name)).filter(Boolean))
  const mergedExperts = existingExperts.map(clone)
  let expertsAdded = 0
  let expertsUpdated = 0
  const skippedCustomExpertSlugs = new Set()
  for (const expert of normalized.settings.customExperts) {
    const existingIndex = localExpertIndex.get(expert.slug)
    const incomingName = normalizeName(expert.name)
    if (existingIndex !== undefined) {
      const otherNames = new Set(mergedExperts
        .filter((item, index) => index !== existingIndex && item.deleted !== true)
        .map(item => normalizeName(item.name)).filter(Boolean))
      if (otherNames.has(incomingName)) continue
      const current = mergedExperts[existingIndex]
      if (JSON.stringify(current) !== JSON.stringify(expert)) {
        const oldName = normalizeName(current.name)
        if (oldName && oldName !== incomingName) localExpertNames.delete(oldName)
        mergedExperts[existingIndex] = clone(expert)
        localExpertNames.add(incomingName)
        expertsUpdated += 1
      }
      continue
    }
    if (localExpertNames.has(incomingName) || mergedExperts.length >= MAX_CUSTOM_EXPERTS) {
      skippedCustomExpertSlugs.add(expert.slug)
      continue
    }
    localExpertIndex.set(expert.slug, mergedExperts.length)
    mergedExperts.push(clone(expert))
    localExpertNames.add(incomingName)
    expertsAdded += 1
  }
  const availableCustomSlugs = new Set(mergedExperts.map(expert => expert.slug).filter(slug => typeof slug === 'string'))
  const mergedTeams = existingTeams.map(clone)
  const localTeamIndex = new Map(mergedTeams.map((team, index) => [team.id, index]).filter(([id]) => typeof id === 'string'))
  const localTeamNames = new Set(mergedTeams.map(team => normalizeName(team.name)).filter(Boolean))
  const acceptedSharedTeamIds = new Set()
  const skippedNames = []
  let teamsAdded = 0
  let teamsUpdated = 0
  let teamsSkipped = 0
  for (const team of normalized.settings.customTeams) {
    const missingCustomMember = team.members.some(member => member.expertSlug.startsWith('custom-')
      && (!availableCustomSlugs.has(member.expertSlug) || skippedCustomExpertSlugs.has(member.expertSlug)))
    if (missingCustomMember) { teamsSkipped += 1; skippedNames.push(team.name); continue }
    const existingIndex = localTeamIndex.get(team.id)
    if (existingIndex !== undefined) {
      const otherNames = new Set(mergedTeams.filter((_, index) => index !== existingIndex).map(item => normalizeName(item.name)).filter(Boolean))
      if (otherNames.has(normalizeName(team.name))) { teamsSkipped += 1; skippedNames.push(team.name); continue }
      const current = mergedTeams[existingIndex]
      if (JSON.stringify(current) !== JSON.stringify(team)) {
        mergedTeams[existingIndex] = clone(team)
        teamsUpdated += 1
      }
      acceptedSharedTeamIds.add(team.id)
      continue
    }
    if (localTeamNames.has(normalizeName(team.name)) || mergedTeams.length >= MAX_CUSTOM_TEAMS) {
      teamsSkipped += 1
      skippedNames.push(team.name)
      continue
    }
    mergedTeams.push(clone(team))
    localTeamIndex.set(team.id, mergedTeams.length - 1)
    localTeamNames.add(normalizeName(team.name))
    acceptedSharedTeamIds.add(team.id)
    teamsAdded += 1
  }
  const finalTeamIds = new Set(mergedTeams.map(team => team.id))
  const enabledTeams = [...new Set([
    ...stringList(config.enabledTeams),
    ...normalized.settings.enabledTeams.filter(id => acceptedSharedTeamIds.has(id) && finalTeamIds.has(id))
  ])]
  const shareableExpertSlugs = new Set(normalized.settings.customExperts
    .map(expert => expert.slug)
    .filter(slug => availableCustomSlugs.has(slug) && !skippedCustomExpertSlugs.has(slug)))
  const acceptedEnabledTeamMembers = new Set(mergedTeams
    .filter(team => acceptedSharedTeamIds.has(team.id) && normalized.settings.enabledTeams.includes(team.id))
    .flatMap(team => team.members.map(member => member.expertSlug)))
  const enabled = [...new Set([
    ...stringList(config.enabled),
    ...normalized.settings.enabled.filter(slug => shareableExpertSlugs.has(slug) || acceptedEnabledTeamMembers.has(slug)),
    ...acceptedEnabledTeamMembers
  ])]
  const next = { ...config, customExperts: mergedExperts, customTeams: mergedTeams, enabled, enabledTeams }
  const changed = fieldsDiffer(config, next)
  return {
    config: next,
    changed,
    summary: { expertsAdded, expertsUpdated, teamsAdded, teamsUpdated, teamsSkipped, skippedNames: [...new Set(skippedNames)] }
  }
}

function fieldsDiffer(left, right) {
  return JSON.stringify(left) !== JSON.stringify(right)
}

/** Merge a share payload into a profile patch document, preserving all other rows. */
export function mergePluginShareDataIntoPatch(patchText, shareData) {
  const normalized = normalizePluginShareData(shareData)
  if (normalized === undefined) {
    return { text: patchText, changed: false, summary: { expertsAdded: 0, expertsUpdated: 0, teamsAdded: 0, teamsUpdated: 0, teamsSkipped: 0, skippedNames: [] } }
  }
  const document = parseDocument(patchText.trim() === '' ? '[]\n' : patchText)
  if (document.errors.length > 0) throw document.errors[0]
  if (!isSeq(document.contents)) throw new Error('Profile patch must be a YAML sequence')
  let targetIndex = -1
  for (let index = document.contents.items.length - 1; index >= 0; index -= 1) {
    const row = document.contents.items[index]
    if (isMap(row) && !row.has('insert') && row.get('id') === normalized.settingsNamespace) {
      targetIndex = index
      break
    }
  }
  let existingConfig = {}
  if (targetIndex >= 0) {
    const row = document.contents.items[targetIndex]
    const value = isMap(row) ? row.get('config') : undefined
    if (isMap(value)) existingConfig = value.toJSON()
    else if (isObject(value)) existingConfig = value
  }
  const merged = mergePluginShareData(existingConfig, normalized)
  if (!merged.changed) return { text: patchText, changed: false, summary: merged.summary }
  if (targetIndex < 0) {
    document.contents.items.push(document.createNode({
      id: normalized.settingsNamespace,
      name: normalized.plugin,
      config: merged.config
    }))
  } else {
    document.setIn([targetIndex, 'config'], document.createNode(merged.config))
  }
  return { text: String(document), changed: true, summary: merged.summary }
}

/** Merge shared plugin data into the active profile's native settings patch. */
export async function applyPluginShareDataToProfile(shareData, home = process.env.DSH_HOME) {
  const normalized = normalizePluginShareData(shareData)
  if (normalized === undefined) return { changed: false, summary: { expertsAdded: 0, expertsUpdated: 0, teamsAdded: 0, teamsUpdated: 0, teamsSkipped: 0, skippedNames: [] } }
  const files = patchFiles(home)
  const target = configFromPatchText(await readFile(files.home, 'utf8').catch(() => ''), normalized.settingsNamespace) !== undefined
    ? files.home
    : files.profile
  const before = await readFile(target, 'utf8').catch(error => {
    if (error?.code === 'ENOENT') return '[]\n'
    throw error
  })
  const result = mergePluginShareDataIntoPatch(before, normalized)
  if (!result.changed) return { changed: false, summary: result.summary }
  await mkdir(dirname(target), { recursive: true })
  const temporary = `${target}.${randomUUID()}.tmp`
  const mode = await stat(target).then(info => info.mode & 0o777).catch(() => 0o600)
  try {
    await writeFile(temporary, result.text, { mode })
    await rename(temporary, target)
  } catch (error) {
    await (await import('node:fs/promises')).rm(temporary, { force: true }).catch(() => {})
    throw error
  }
  return { changed: true, summary: result.summary }
}
