import React from 'react'

/**
 * Single occupant for `desktop.mode.content`. Renders the native main/rightbar
 * work and the rightbar resize handle exactly once, without altering the
 * layout columns; `display: contents` keeps the grid children transparent.
 */
export function ModeContent({ work, resizeHandle }) {
  return (
    <div data-pengbao-mode-content="" className="pbModeContent" style={{ display: 'contents' }}>
      {work}
      {resizeHandle}
    </div>
  )
}

export default ModeContent
