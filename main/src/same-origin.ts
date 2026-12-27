import { isIP } from 'node:net'
import type { IncomingMessage } from 'node:http'

/**
 * Browsers let any website open a WebSocket to a local port, so only accept
 * pages that this server delivered itself. Comparing Origin with Host is not
 * enough on its own: a DNS name that resolves to 127.0.0.1 would pass. Names
 * are therefore accepted only when `--listen` exposes the app on purpose.
 */
export function isSameOrigin (req: IncomingMessage, allowHostnames = process.argv.some(arg => arg.startsWith('--listen'))): boolean {
  let origin: URL
  try {
    origin = new URL(req.headers.origin ?? '')
  } catch {
    return false
  }
  if (origin.host !== req.headers.host?.toLowerCase()) return false
  const hostname = origin.hostname.replace(/^\[|\]$/g, '')
  return allowHostnames || hostname === 'localhost' || isIP(hostname) !== 0
}
