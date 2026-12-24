/**
 * Host half placeholder for the vendored DS-Bot UI client plugin.
 *
 * The shared capabilities, details and sidebar seats all run in the browser and
 * talk to the existing host-only bot runtime over `/api/bot`; this row exists so
 * DSH's client module loader picks up `dsh.client` and `client.js` from the profile.
 */
export const name = 'pengbao-desktop-bot-ui'
export const inject = []
export function apply() {}
