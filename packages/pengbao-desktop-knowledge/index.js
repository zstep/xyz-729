/**
 * Host half placeholder for the Pengbao knowledge library client plugin.
 *
 * The library panel and conversation citation views run in the browser and
 * reach the platform through the desktop main-process bridge. This row lets
 * DSH's client module loader pick up `dsh.client` and `client.js`.
 */
export const name = 'pengbao-desktop-knowledge'
export const inject = []
export function apply() {}
