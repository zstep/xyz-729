import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { describe, expect, it, vi } from 'vitest'

const page = readFileSync(new URL('../build/pengbao-account.html', import.meta.url), 'utf8')
const script = page.match(/<script>([\s\S]*?)<\/script>/)?.[1]
if (script === undefined) throw new Error('Account page script is missing')

function loadAccountPage(getState) {
  const dom = new JSDOM(page, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true })
  Object.defineProperty(dom.window.navigator, 'language', { value: 'zh-CN', configurable: true })
  dom.window.pengbaoAccount = {
    getState,
    signIn: vi.fn(),
    verifyMfa: vi.fn(),
    signOut: vi.fn(),
    openEnrollment: vi.fn()
  }
  dom.window.eval(script)
  return dom
}

const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))

describe('Pengbao account page state refresh', () => {
  it('leaves the busy restore state as soon as the controller settles', async () => {
    let current = { phase: 'busy' }
    const getState = vi.fn(async () => current)
    const dom = loadAccountPage(getState)
    try {
      const document = dom.window.document
      await sleep(30)
      expect(document.getElementById('email')?.disabled).toBe(true)
      expect(document.getElementById('submit')?.textContent).toBe('正在安全处理…')
      expect(document.getElementById('status')?.textContent).toBe('正在安全处理…')

      current = { phase: 'signed-out' }
      await sleep(650)
      expect(document.getElementById('email')?.disabled).toBe(false)
      expect(document.getElementById('submit')?.textContent).toBe('继续')
      expect(document.getElementById('status')?.textContent).toBe('')
      expect(getState.mock.calls.length).toBeGreaterThan(1)
    } finally {
      dom.window.close()
    }
  })

  it('shows the restore failure after a busy state instead of staying busy forever', async () => {
    let current = { phase: 'busy' }
    const dom = loadAccountPage(vi.fn(async () => current))
    try {
      const document = dom.window.document
      await sleep(30)
      expect(document.getElementById('status')?.textContent).toBe('正在安全处理…')

      current = { phase: 'error', reason: 'network' }
      await sleep(650)
      expect(document.getElementById('email')?.disabled).toBe(false)
      expect(document.getElementById('submit')?.textContent).toBe('继续')
      expect(document.getElementById('status')?.textContent).toBe('鹏宝暂时不可用。')
    } finally {
      dom.window.close()
    }
  })
})
