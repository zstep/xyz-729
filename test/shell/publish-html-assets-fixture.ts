/** Share bundling is a main-process concern; the preload navigation fixture only needs the bridge shape. */
export interface ShareWorkspaceRead {
  (path: string, options?: { baseFile?: string }): Promise<{ absolutePath: string; data: number[]; offset: number; eof: boolean }>
}

export async function collectHtmlShareBundle(
  _path: string,
  _read: ShareWorkspaceRead
): Promise<{ files: { path: string; data: number[] }[]; root: string }> {
  return { files: [], root: '' }
}