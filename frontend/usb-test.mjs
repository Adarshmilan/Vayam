// ADB sends the phone's loopback traffic to this laptop. Never bind to a LAN address.
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:https'
import { request } from 'node:http'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const sdk = process.env.ANDROID_HOME || join(process.env.LOCALAPPDATA, 'Android', 'Sdk')
const adb = join(sdk, 'platform-tools', 'adb.exe')
const port = 'tcp:8877'
const origin = 'https://localhost'
const tls = {
  key: readFileSync('.tmp/usb/key.pem'),
  cert: readFileSync('.tmp/usb/res/raw/vayam_usb.pem'),
}
let backend
async function config() {
  const res = await fetch('http://127.0.0.1:8000/api/config', { signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw Error('Vayam API unavailable')
  return res.json()
}

async function start() {
  let settings
  try {
    settings = await config()
  } catch (err) {
    if (err.cause?.code !== 'ECONNREFUSED') throw err
    console.log('Starting the Vayam backend…')
    backend = spawn('.venv/Scripts/python.exe', ['-m', 'uvicorn', 'app.main:app'], {
      cwd: 'backend',
      stdio: 'inherit',
    })
    backend.on('error', () => console.error('Run uv sync --locked in backend first.'))
    for (let i = 0; i < 30 && !settings && backend.exitCode === null; i++) {
      await delay(1000)
      settings = await config().catch(() => null)
    }
  }
  if (settings?.demo !== false) throw Error('Start the signed-in Vayam API on port 8000.')
  const bridge = createServer(tls, (req, res) => {
    if (req.headers.origin !== origin || !req.url.startsWith('/api/')) {
      return res.writeHead(403).end()
    }
    res.setHeader('Access-Control-Allow-Origin', origin)
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE')
      res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type,X-API-Key')
      return res.writeHead(204).end()
    }
    const headers = {}
    for (const key of ['authorization', 'content-type', 'content-length']) {
      if (req.headers[key]) headers[key] = req.headers[key]
    }
    const upstream = request(
      { host: '127.0.0.1', port: 8000, path: req.url, method: req.method, headers },
      (reply) => {
        res.writeHead(reply.statusCode, reply.headers)
        reply.pipe(res)
      },
    )
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502)
      res.end()
    })
    req.pipe(upstream)
  })
  bridge.listen(8877, '127.0.0.1', () => {
    const args = process.env.ANDROID_SERIAL ? ['-s', process.env.ANDROID_SERIAL] : ['-d']
    const reverse = (...params) => spawnSync(adb, [...args, 'reverse', ...params], { stdio: 'inherit' })
    if (reverse('--no-rebind', port, port).status !== 0) {
      console.error('Connect one phone, allow USB debugging and try again.')
      process.exit(1)
    }
    process.on('exit', () => reverse('--remove', port))
    console.log('Ready. Open Vayam and tap Retry if prompted. Keep this window open. Press Ctrl+C to stop.')
  })
}
process.on('exit', () => backend?.kill())
process.on('SIGINT', () => process.exit(0))
start().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
