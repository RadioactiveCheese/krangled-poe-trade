import type { Server } from 'node:http'
import { ThemeStore } from './host-files/ThemeStore'

async function readJsonBody (req: import('http').IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += bytes.length
    if (size > 600 * 1024) throw new Error('Request body is too large.')
    chunks.push(bytes)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>
}

function sendJson (res: import('http').ServerResponse, statusCode: number, body: unknown) {
  res.statusCode = statusCode
  res.setHeader('content-type', 'application/json')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

function isLoopbackRequest (req: import('http').IncomingMessage): boolean {
  const address = req.socket.remoteAddress
  return address === '::1' || address?.startsWith('127.') === true || address?.startsWith('::ffff:127.') === true
}

function requireLocalMutation (
  req: import('http').IncomingMessage,
  res: import('http').ServerResponse,
  expectsJson = false
): boolean {
  const origin = req.headers.origin
  let sameLoopbackOrigin = false
  try {
    const parsed = new URL(origin ?? '')
    const hostname = parsed.hostname.toLowerCase()
    const loopbackHostname = hostname === 'localhost' || hostname === '[::1]' || hostname.startsWith('127.')
    sameLoopbackOrigin = loopbackHostname && parsed.host === req.headers.host
  } catch {}

  if (!isLoopbackRequest(req) || !sameLoopbackOrigin) {
    sendJson(res, 403, { error: 'Theme files can only be changed by the local application.' })
    return false
  }
  if (expectsJson && req.headers['content-type']?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    sendJson(res, 415, { error: 'Expected an application/json request body.' })
    return false
  }
  return true
}

export function addThemeRoutes (server: Server, themeStore = new ThemeStore()) {
  server.addListener('request', async (req, res) => {
    if (req.url === '/user-themes') {
      try {
        if (req.method === 'GET') {
          sendJson(res, 200, await themeStore.list())
        } else if (req.method === 'POST') {
          if (!requireLocalMutation(req, res, true)) return
          const body = await readJsonBody(req)
          sendJson(res, 201, await themeStore.import(String(body.filename ?? ''), String(body.css ?? '')))
        } else {
          sendJson(res, 405, { error: 'Method not allowed.' })
        }
      } catch (error) {
        sendJson(res, 400, { error: (error as Error).message })
      }
      return
    }
    if (req.url === '/user-themes/duplicate' && req.method === 'POST') {
      if (!requireLocalMutation(req, res, true)) return
      try {
        const body = await readJsonBody(req)
        sendJson(res, 201, await themeStore.duplicate(String(body.filename ?? '')))
      } catch (error) {
        sendJson(res, 400, { error: (error as Error).message })
      }
      return
    }
    if (req.url === '/user-themes/open' && req.method === 'POST') {
      if (!requireLocalMutation(req, res)) return
      try {
        await themeStore.openFolder()
        sendJson(res, 200, { ok: true })
      } catch (error) {
        sendJson(res, 500, { error: (error as Error).message })
      }
      return
    }
    if (req.url?.startsWith('/user-theme?')) {
      try {
        const filename = new URL(req.url, 'http://localhost').searchParams.get('file') ?? ''
        res.setHeader('content-type', 'text/css; charset=utf-8')
        res.setHeader('cache-control', 'no-store')
        res.end(await themeStore.load(filename))
      } catch {
        res.statusCode = 404
        res.end('/* Theme file not found */')
      }
      return
    }
  })
}
