import React from 'react'

/**
 * Fallback template when the shell does not provide `columns`: the centre owns
 * the full frame width and the right track stays zero-width (the rightbar
 * occupant still anchors to the frame edge and hangs over the centre).
 */
export const MODE_CONTENT_FALLBACK_COLUMNS = 'minmax(0px, 1fr) minmax(0px, 0px)'

/**
 * Single occupant for `desktop.mode.content`. Renders the native main/rightbar
 * work inside a nested grid that uses the shell-provided `columns` template
 * (the native CenterColumn/RightbarColumn use gridColumn 1/2 when nested), and
 * keeps the rightbar resize handle positioned against the outer frame: the
 * wrapper must not create a containing block, so the absolutely positioned
 * handle (whose `left` is in frame/viewport coordinates) resolves against
 * AppFrame's positioned frame.
 */
export function ModeContent({ work, columns, resizeHandle }) {
  const template = typeof columns === 'string' && columns.trim() !== '' ? columns : MODE_CONTENT_FALLBACK_COLUMNS
  return (
    <div
      data-pengbao-mode-content=""
      className="pbModeContent"
      style={{ display: 'grid', gridTemplateColumns: template, gridColumn: '2 / span 2', gridRow: '1', minWidth: 0, minHeight: 0 }}
    >
      {work}
      {resizeHandle}
    </div>
  )
}

export default ModeContent
