import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  handleHealth,
  handleTranslateProxy,
  handleTtsProxy,
  handleWhisperProxy,
  handleWisprProxy,
  sendJson,
} from './api/_proxy.js'

const ROOT = fileURLToPath(new URL('.', import.meta.url))
const DIST = resolve(ROOT, 'dist')
const PORT = Number(process.env.PORT ?? 3000)

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.opus': 'audio/ogg; codecs=opus',
  '.ogg': 'audio/ogg; codecs=opus',
}

async function serveStatic(pathname, res) {
  const clean = pathname === '/' ? '/index.html' : pathname
  const target = resolve(DIST, `.${clean}`)
  if (!target.startsWith(DIST)) {
    res.writeHead(403)
    res.end('Forbidden')
    return
  }

  let filePath = target
  try {
    const info = await stat(filePath)
    if (info.isDirectory()) filePath = join(filePath, 'index.html')
  } catch {
    filePath = join(DIST, 'index.html')
  }

  try {
    const content = await readFile(filePath)
    const ext = extname(filePath)
    const isImmutable = filePath.includes(`${resolve(DIST, 'assets')}`)
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      ...(isImmutable ? { 'Cache-Control': 'public, max-age=31536000, immutable' } : {}),
    })
    res.end(content)
  } catch {
    res.writeHead(404)
    res.end('Not found')
  }
}

export function createAppServer() {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
    if (url.pathname === '/api/health') {
      handleHealth(req, res)
      return
    }
    if (url.pathname === '/api/wispr') {
      await handleWisprProxy(req, res)
      return
    }
    if (url.pathname === '/api/translate') {
      await handleTranslateProxy(req, res)
      return
    }
    if (url.pathname === '/api/whisper') {
      await handleWhisperProxy(req, res)
      return
    }
    if (url.pathname === '/api/tts') {
      await handleTtsProxy(req, res)
      return
    }
    if (url.pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: 'Unknown endpoint' })
      return
    }
    await serveStatic(url.pathname, res)
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createAppServer()
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VaniSetu server listening on http://0.0.0.0:${PORT}`)
  })
}
