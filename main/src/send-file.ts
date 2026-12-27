import fs from 'node:fs'
import path from 'node:path'
import type { ServerResponse } from 'node:http'

/** The file a request path names, or `null` when it would leave `root`. */
export function resolveInside (root: string, requestPath: string): string | null {
  const file = path.join(root, requestPath)
  return file.startsWith(path.join(root, path.sep)) && !file.includes('\0') ? file : null
}

export function sendFile (res: ServerResponse, root: string, requestPath: string) {
  const notFound = () => {
    if (!res.headersSent) res.statusCode = 404
    res.end()
  }
  const file = resolveInside(root, requestPath)
  if (!file) return notFound()
  fs.createReadStream(file).once('error', notFound).pipe(res)
}
