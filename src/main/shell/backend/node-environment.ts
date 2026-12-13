import { delimiter } from 'node:path'

/**
 * Put a directory first on the variable the OS actually keeps. Windows
 * environment blocks are case-insensitive but a plain object is not: writing
 * `PATH` beside an existing `Path` leaves two entries whose winner depends on
 * the consumer.
 */
export function prependEnvironmentPath(
  environment: NodeJS.ProcessEnv,
  directory: string
): NodeJS.ProcessEnv {
  const key = Object.keys(environment).find(name => name.toLowerCase() === 'path') ?? 'PATH'
  const current = environment[key] ?? ''
  return { ...environment, [key]: current === '' ? directory : `${directory}${delimiter}${current}` }
}

/**
 * Electron's Node mode for the Host, plus the shell launcher directory used by package scripts.
 * `dshHome` is always set so the child does not fall through to `~/.dsh`.
 */
export function desktopNodeEnvironment(
  executable: string,
  bin: string | undefined,
  environment: NodeJS.ProcessEnv,
  dshHome: string
): NodeJS.ProcessEnv {
  return {
    ...environment,
    DSH_HOME: dshHome,
    ELECTRON_RUN_AS_NODE: '1',
    ...(bin === undefined ? {} : {
      DSH_DESKTOP_NODE_EXECUTABLE: executable,
      PATH: `${bin}${delimiter}${environment.PATH ?? ''}`
    })
  }
}
