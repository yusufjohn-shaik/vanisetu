import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createAppServer } from '../server.mjs'

/**
 * Self-contained test runner.
 *
 * Starts the built app on a free local port, then runs the browser suites
 * against it, then shuts the server down. `npm test` no longer assumes a
 * `vite preview` process is already listening on 4173.
 */

const START_PORT = Number(process.env.VANISETU_TEST_PORT ?? 4173)
const SUITES = [
  'smoke.mjs',
  'tour.mjs',
  'recognition.mjs',
  'wispr.mjs',
  'proxy.mjs',
  'offline-cache.mjs',
  'autocorrect.mjs',
  'pronunciation.mjs',
]

// The UI suites assert zero-key behaviour (Guided only + Device speech).
// Clear any server keys inherited from the developer shell.
for (const key of [
  'WISPR_API_KEY',
  'LLM_API_KEY',
  'LLM_BASE_URL',
  'LLM_MODEL',
  'SPEECH_API_KEY',
  'SARVAM_API_KEY',
  'TTS_API_KEY',
  'TTS_MODEL',
  'TTS_VOICE',
]) {
  delete process.env[key]
}

async function listenOnFreePort(server, start) {
  for (let port = start; port < start + 20; port += 1) {
    try {
      await new Promise((resolve, reject) => {
        const onError = (error) => {
          server.off('listening', onListening)
          reject(error)
        }
        const onListening = () => {
          server.off('error', onError)
          resolve()
        }
        server.once('error', onError)
        server.once('listening', onListening)
        server.listen(port, '127.0.0.1')
      })
      return port
    } catch (error) {
      if (error && error.code === 'EADDRINUSE') continue
      throw error
    }
  }
  throw new Error(`No free port found in ${start}..${start + 19}`)
}

function runSuite(file, baseUrl) {
  const script = fileURLToPath(new URL(`./${file}`, import.meta.url))
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script], {
      stdio: 'inherit',
      env: { ...process.env, VANISETU_URL: baseUrl },
    })
    child.on('error', () => resolve(1))
    child.on('exit', (code) => resolve(code ?? 1))
  })
}

const server = createAppServer()
const port = await listenOnFreePort(server, START_PORT)
const baseUrl = `http://127.0.0.1:${port}`

let failed = 0
try {
  console.log(`\nServing built app on ${baseUrl}`)
  for (const suite of SUITES) {
    const code = await runSuite(suite, baseUrl)
    if (code !== 0) failed += 1
  }
} finally {
  server.closeIdleConnections?.()
  await new Promise((resolve) => server.close(resolve))
}

if (failed > 0) {
  console.error(`\n${failed} test suite(s) failed.`)
  process.exit(1)
}
console.log('\nAll test suites passed.')
