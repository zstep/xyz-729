/**
 * Host half placeholder for the Knox Mail settings client plugin.
 *
 * This row stays mounted even when `pengbao-desktop-knox-mail` is switched off
 * (host-disabled omits only the tool plugin row), so the settings page remains
 * visible and can re-enable the host tools after a restart. Status, login and
 * plugin-switch actions travel through the desktop main-process bridge.
 */
export const name = 'pengbao-desktop-knox-mail-ui'
export const inject = []
export function apply() {}
