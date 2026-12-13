import { delimiter } from 'node:path'
import { describe, expect, it } from 'vitest'
import { prependEnvironmentPath } from '../../src/main/shell/backend/node-environment'

describe('the Host environment', () => {
  it('prepends to the PATH spelling the environment already has', () => {
    // Windows keeps `Path`; writing a second `PATH` beside it leaves the
    // winner to the child process and would silently keep the global pnpm.
    expect(prependEnvironmentPath({ Path: 'C:\\Windows' }, 'C:\\shim').Path).toBe(`C:\\shim${delimiter}C:\\Windows`)
    expect(prependEnvironmentPath({ Path: 'C:\\Windows' }, 'C:\\shim').PATH).toBeUndefined()
    expect(prependEnvironmentPath({ PATH: '/usr/bin' }, '/shim').PATH).toBe(`/shim${delimiter}/usr/bin`)
  })

  it('sets PATH when there is none and does not leave a trailing separator', () => {
    expect(prependEnvironmentPath({}, '/shim').PATH).toBe('/shim')
    expect(prependEnvironmentPath({ PATH: '' }, '/shim').PATH).toBe('/shim')
  })
})