// Only the URL-bearing AST shapes used by the share collector.
declare module 'css-tree' {
  export interface CssNode {
    type: string
    name?: string
    value?: string
    loc?: { start: { offset: number }; end: { offset: number } } | null
    prelude?: { children?: { first?: CssNode } } | null
    children?: { forEach(fn: (node: CssNode) => void): void }
  }
  export function parse(text: string, options: {
    positions: boolean; parseCustomProperty: boolean; context: 'stylesheet' | 'declarationList'
  }): CssNode
  export function walk(ast: CssNode, visit: (node: CssNode) => void): void
}
