const DROP = Symbol('drop')

function safeString(value) {
  try {
    const text = String(value)
    return typeof text === 'string' ? text : null
  } catch {
    return null
  }
}

function defineValue(target, key, value) {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true
  })
}

function binaryToBase64(value) {
  try {
    if (typeof Buffer !== 'undefined') {
      if (typeof value === 'object' && value !== null && 'byteOffset' in value && 'byteLength' in value) {
        return Buffer.from(value.buffer, value.byteOffset, value.byteLength).toString('base64')
      }
      return Buffer.from(value).toString('base64')
    }
  } catch {
    // Fall through to a plain string below.
  }
  return safeString(value)
}

/**
 * Recursively normalize a host tool result to strict lossless JSON:
 * object keys with undefined/function/symbol values are dropped, array holes and
 * those values become null, NaN/±Infinity/-0 are replaced, bigint becomes a
 * string, and non-plain objects become plain records, arrays, or strings.
 * Cycles become "[Circular]" so the DSH tool output boundary never throws.
 */
export function toLosslessJson(value) {
  const ancestors = new WeakSet()

  function walk(input, depth) {
    if (depth > 100) return '[MaxDepth]'
    if (input === undefined || typeof input === 'function' || typeof input === 'symbol') return DROP
    if (input === null) return null
    const type = typeof input
    if (type === 'string' || type === 'boolean') return input
    if (type === 'number') {
      if (!Number.isFinite(input)) return null
      return Object.is(input, -0) ? 0 : input
    }
    if (type === 'bigint') return input.toString()
    if (type !== 'object') return safeString(input)

    if (Array.isArray(input)) {
      if (ancestors.has(input)) return '[Circular]'
      ancestors.add(input)
      try {
        const length = Number.isInteger(input.length) && input.length >= 0 ? input.length : 0
        const out = new Array(length)
        for (let index = 0; index < length; index++) {
          let item
          try {
            item = input[index]
          } catch {
            item = undefined
          }
          const sanitized = walk(item, depth + 1)
          out[index] = sanitized === DROP ? null : sanitized
        }
        return out
      } finally {
        ancestors.delete(input)
      }
    }

    if (input instanceof Date) {
      const time = input.getTime()
      return Number.isFinite(time) ? input.toISOString() : null
    }
    if (typeof ArrayBuffer !== 'undefined' && input instanceof ArrayBuffer) {
      return binaryToBase64(new Uint8Array(input))
    }
    if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView(input)) {
      const view = input
      if (view instanceof DataView) {
        return binaryToBase64(new Uint8Array(view.buffer, view.byteOffset, view.byteLength))
      }
      return binaryToBase64(view)
    }
    if (input instanceof Map) {
      if (ancestors.has(input)) return '[Circular]'
      ancestors.add(input)
      try {
        const out = {}
        for (const [key, item] of input.entries()) {
          const sanitized = walk(item, depth + 1)
          if (sanitized !== DROP) defineValue(out, String(key), sanitized)
        }
        return out
      } finally {
        ancestors.delete(input)
      }
    }
    if (input instanceof Set) {
      if (ancestors.has(input)) return '[Circular]'
      ancestors.add(input)
      try {
        return Array.from(input, item => {
          const sanitized = walk(item, depth + 1)
          return sanitized === DROP ? null : sanitized
        })
      } finally {
        ancestors.delete(input)
      }
    }
    if (input instanceof RegExp) return safeString(input)
    if (input instanceof URL) return input.href

    let keys
    try {
      keys = Object.keys(input)
    } catch {
      return safeString(input)
    }
    let prototype
    try {
      prototype = Object.getPrototypeOf(input)
    } catch {
      prototype = undefined
    }
    const isPlain = prototype === null || prototype === Object.prototype
    if (!isPlain && keys.length === 0) return safeString(input)

    if (ancestors.has(input)) return '[Circular]'
    ancestors.add(input)
    try {
      const out = {}
      let added = 0
      for (const key of keys) {
        let item
        try {
          item = input[key]
        } catch {
          continue
        }
        const sanitized = walk(item, depth + 1)
        if (sanitized === DROP) continue
        defineValue(out, key, sanitized)
        added += 1
      }
      if (!isPlain && added === 0) return safeString(input)
      return out
    } finally {
      ancestors.delete(input)
    }
  }

  const result = walk(value, 0)
  return result === DROP ? null : result
}
