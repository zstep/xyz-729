import type { WebContents } from 'electron'

/** Harness consumes mono PCM16. Decode the website's MP3/WAV with Chromium's
 * bundled codecs in an isolated world, without exposing any account metadata. */
export async function decodeSpeech(contents: WebContents, audio: Buffer): Promise<Buffer> {
  if (contents.isDestroyed() || !contents.getURL().startsWith('dsh-app://app/')) throw new Error('Workspace unavailable')
  // The page only reports failure; unsupported audio must not look like a decoding success.
  let pcm: unknown
  try {
    pcm = await contents.executeJavaScriptInIsolatedWorld(1002, [{
    code: `(async () => {
      const bytes = Uint8Array.from(atob('${audio.toString('base64')}'), c => c.charCodeAt(0))
      const context = new OfflineAudioContext(1, 1, 24000)
      const buffer = await context.decodeAudioData(bytes.buffer)
      if (!buffer.length || buffer.duration > 600) throw new Error('Invalid speech duration')
      const result = new Int16Array(buffer.length)
      const channel = buffer.getChannelData(0)
      for (let i = 0; i < result.length; i++) result[i] = Math.max(-32768, Math.min(32767, channel[i] * 32768))
      return result.buffer
    })()`
    }])
  } catch {
    throw new Error('Speech decoding failed')
  }
  if (!(pcm instanceof ArrayBuffer) || !pcm.byteLength) throw new Error('Speech decoding failed')
  return Buffer.from(pcm)
}
