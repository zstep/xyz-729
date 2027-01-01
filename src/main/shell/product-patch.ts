import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Scalar, stringify } from 'yaml'
import { parseDeclaredHostPlugins } from '../../shared/host-plugin-name'

/** Product metadata is authoritative; never discover a product through a parent checkout. */

interface DesktopInsertRow {
  id: string
  name: string
  config?: Record<string, unknown>
}

type DesktopPatchEntry =
  | { id: string, disabled: true }
  | { id: string, config: Record<string, unknown> }
  | { insert: readonly DesktopInsertRow[] }

function jsExpr(expression: string): Scalar<string> {
  const node = new Scalar(expression)
  node.tag = '!!js'
  return node
}

function declaredHostPluginRows(metadata: unknown): DesktopInsertRow[] {
  // Pengbao's built-ins and the desktop bots host have their own composition
  // and disable rules. The Studio wrapper is installation-resolved but is
  // mounted by the Profile.
  const managed = new Set(['pengbao-desktop-model-service', 'dsh-image-generation', 'pengbao-desktop-imagegen', 'pengbao-desktop-bots', 'pengbao-desktop-bot-host', 'pengbao-desktop-knowledge', 'pengbao-desktop-ecombus', 'pengbao-desktop-knox-mail', 'pengbao-desktop-knox-mail-ui'])
  return (parseDeclaredHostPlugins(metadata) ?? [])
    .filter(name => !managed.has(name))
    .map(name => ({ id: name, name }))
}

/**
 * Desktop profile overlay. Analytics and the official account page stay off.
 * The official sidebar brand is replaced by the product client UI.
 * The normal profile also mounts workbenches,
 * Office, and PPT. Safe Mode keeps the account and brand overlay only.
 */
const DESKTOP_PRODUCT_PATCH_BASE_ENTRIES: readonly DesktopPatchEntry[] = [
  // Desktop authenticates only through the credential handed to its owned Host.
  // Official remote connection is a second owner login path; the phone bridge stays separate.
  { id: 'authentication-token', disabled: true },
  { id: 'remote-connection', disabled: true },
  { id: 'desktop-product-telemetry', disabled: true },
  { id: 'product-analytics', disabled: true },
  { id: 'ui-settings-account', disabled: true },
  { id: 'ui-account-notifications', disabled: true },
  { id: 'ui-brand-official', disabled: true },
  // Disable the credential owner itself, including persisted sign-in and callback routes.
  { id: 'deepseek-account', disabled: true },
  { id: 'llm-deepseek-account', disabled: true },
  { id: 'deepseek-chat-import', disabled: true },
  // These entries apply only when the optional voice bundles are present.
  { id: 'speech-to-text-deepseek', disabled: true },
  { id: 'speech-to-text-sensevoice', disabled: true },
  { id: 'speech-to-text', config: { defaultProvider: 'pengbao', autoOrder: ['pengbao'] } },
  { id: 'text-to-speech-deepseek', disabled: true },
  { id: 'text-to-speech', config: { defaultProvider: 'pengbao' } },
  { id: 'ui-plugin-market', disabled: true },
  // The bundled DS-Bot runtime is mounted by the desktop-owned host wrapper,
  // which injects the work-team bridges and the managed runtime config.
  { id: 'bot', disabled: true }
]

const DESKTOP_CLIENT_UI_ROW: DesktopInsertRow = {
  id: 'pengbao-desktop-client-ui',
  name: 'pengbao-desktop-client-ui'
}

const PENGBAO_MODEL_SERVICE_ROW: DesktopInsertRow = {
  id: 'pengbao-desktop-model-service',
  name: 'pengbao-desktop-model-service'
}

function desktopNormalRows(): DesktopInsertRow[] {
  return [
    { id: 'dsh-image-generation', name: 'dsh-image-generation' },
    { id: 'pengbao-desktop-openui', name: 'pengbao-desktop-openui' },
    { id: 'pengbao-desktop-package-services', name: 'pengbao-desktop-package-services' },
    {
      id: 'pengbao-desktop-market-installer',
      name: 'pengbao-desktop-market-installer'
    },
    {
      id: 'pengbao-desktop-web-search',
      name: 'pengbao-desktop-web-search'
    },
    {
      id: 'pengbao-desktop-workbenches',
      name: 'pengbao-desktop-workbenches',
      config: {
        // The Pengbao workbench market overlay adds the authenticated catalog
        // URL and loopback capability after account activation.
        root: jsExpr("dshHomePath('desktop-workbenches')")
      }
    },
    {
      id: 'pengbao-desktop-team-plugins',
      name: 'pengbao-desktop-team-plugins',
      config: {
        // The team plugin market overlay adds the authenticated catalog URL
        // and loopback capability after account activation.
        root: jsExpr("dshHomePath('desktop-team-plugins')")
      }
    },
    {
      id: 'pengbao-desktop-bots',
      name: 'pengbao-desktop-bots',
      config: {
        // The bot market overlay adds the authenticated catalog URL and
        // loopback capability after account activation.
        root: jsExpr("dshHomePath('desktop-bots')"),
        botRoot: jsExpr("dshHomePath('bot')")
      }
    },
    {
      id: 'pengbao-desktop-bot-host',
      name: 'pengbao-desktop-bot-host',
      config: {
        codeMode: { enabled: false },
        pengbao: {
          enabled: true,
          connectors: true,
          browser: false,
          browserPlugin: 'bot-browser',
          ownOfficeSkills: false,
          dataApprovalUrl: 'https://data.ecombus.net/report-approvals'
        }
      }
    },
    // Vendored DS-Bot UI client plugin. Normal profile only: Safe Mode never
    // loads the Bot UI bundle.
    { id: 'pengbao-desktop-bot-ui', name: 'pengbao-desktop-bot-ui' },
    // Knowledge library panel and conversation citation views. The host half
    // only exposes the client manifest; data requests go through main IPC.
    { id: 'pengbao-desktop-knowledge', name: 'pengbao-desktop-knowledge' },
    // ecombus connector binding UI for the Connectors tab. The host half only
    // exposes the client manifest; binding requests go through main IPC.
    { id: 'pengbao-desktop-ecombus', name: 'pengbao-desktop-ecombus' },
    // Knox Mail host tools. This row is toggled through desktop-host-plugins.json.
    { id: 'pengbao-desktop-knox-mail', name: 'pengbao-desktop-knox-mail' },
    // Knox Mail settings section stays mounted when the host tools row above is
    // switched off, so the page can show the switch and re-enable it.
    { id: 'pengbao-desktop-knox-mail-ui', name: 'pengbao-desktop-knox-mail-ui' },
    // Official WeKnora retrieval plugin pointed at the Pengbao read-only
    // adapter. The per-account read-only plugin key is injected by main through
    // WEKNORA_API_KEY; no agentId is configured because custom agents bypass
    // platform space ACLs.
    {
      id: 'weknora',
      name: '@wxg-prc-cpg/dsh-weknora',
      config: {
        baseUrl: 'https://data.ecombus.net/weknora',
        apiKey: jsExpr('process.env.WEKNORA_API_KEY'),
        knowledgeBaseIds: [],
        maxResults: 8,
        maxChunkChars: 1200,
        requestTimeoutMs: 30000,
        chatTimeoutMs: 300000,
        resourceUrls: 'handle',
        toolPrefix: 'weknora',
        tools: {
          listKnowledgeBases: true,
          search: true,
          readDocument: true,
          ask: true
        }
      }
    },
    {
      id: 'pengbao-desktop-office',
      name: 'pengbao-desktop-office',
      config: {
        resources: jsExpr('process.env.DSH_DESKTOP_OFFICE_RESOURCES'),
        cli: jsExpr('process.env.DSH_DESKTOP_OFFICE_CLI')
      }
    },
    // Keep the existing kimi-ppt directory so projects created by the previous shell still open.
    {
      id: 'dsh-ppt-composer',
      name: 'dsh-ppt-composer',
      config: { root: jsExpr("dshHomePath('kimi-ppt')") }
    }
  ]
}

// Windows development only. The packaged overlay never includes this row.
// @deepseek-ai/dsh-hmr waits forever for a watcher ready event on Windows.
const WINDOWS_DEV_HMR_DISABLE_ENTRY: DesktopPatchEntry = {
  id: 'hmr',
  disabled: true
}

function desktopPatchEntries(
  mode: DesktopProductPatchMode,
  metadata?: unknown,
  options?: { skipBlockingHmr?: boolean }
): DesktopPatchEntry[] {
  // Safe Mode composes only installation-anchored core packages; the Pengbao
  // model service needs the application's installation-plugin anchor.
  const insertRows: DesktopInsertRow[] = mode === 'safe'
    ? [DESKTOP_CLIENT_UI_ROW]
    : [DESKTOP_CLIENT_UI_ROW, PENGBAO_MODEL_SERVICE_ROW, ...declaredHostPluginRows(metadata), ...desktopNormalRows()]
  return [
    ...DESKTOP_PRODUCT_PATCH_BASE_ENTRIES,
    { insert: insertRows },
    ...(options?.skipBlockingHmr === true ? [WINDOWS_DEV_HMR_DISABLE_ENTRY] : [])
  ]
}

export const DESKTOP_SAFE_PRODUCT_PATCH = stringify(desktopPatchEntries('safe'), { lineWidth: 0 })

export function buildDesktopProductPatch(metadata?: unknown): string {
  return stringify(desktopPatchEntries('desktop', metadata), { lineWidth: 0 })
}

export const DESKTOP_PRODUCT_PATCH = buildDesktopProductPatch()

export type DesktopProductPatchMode = 'desktop' | 'safe'

export async function writeDesktopProductPatch(
  dshHome: string,
  mode: DesktopProductPatchMode = 'desktop',
  metadata?: unknown,
  options?: { skipBlockingHmr?: boolean }
): Promise<string> {
  await mkdir(dshHome, { recursive: true })
  const path = join(dshHome, 'desktop-product.patch.yml')
  const text = stringify(desktopPatchEntries(mode, metadata, options), { lineWidth: 0 })
  await writeFile(path, text)
  return path
}
