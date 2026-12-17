#!/usr/bin/env node
/**
 * Personal Barbell Financial Console — 生产环境最小后端（BFF，零依赖）。
 *
 * 做三件事，正好补齐 Vite 中间件在生产环境里缺的部分：
 *   1. 静态托管 dist/（含 history 路由的 SPA 回退、hashed 资源长缓存、gzip）
 *   2. 实现 /api/finance-cloud（GET 读、PUT/POST 写；原子落盘到 DATA_DIR）
 *   3. 反代 7 个行情/净值上游（与 vite.config.ts 的 proxy 表一一对应）
 *
 * 环境变量：
 *   PORT                 监听端口，默认 8787
 *   HOST                 监听地址，默认 0.0.0.0（放 nginx 后面建议 127.0.0.1）
 *   DIST_DIR             静态目录，默认 <repo>/dist
 *   DATA_DIR             账本目录，默认 <repo>/data/pbfc-finance
 *   PBFC_BASIC_AUTH      可选，形如 "user:pass"；设置后全站要求 HTTP Basic
 *   UPSTREAM_TIMEOUT_MS  上游超时，默认 15000
 *
 * 运行：node server/index.mjs
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import { pipeline } from 'node:stream'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PORT = Number.parseInt(process.env.PORT ?? '8787', 10)
const HOST = process.env.HOST ?? '0.0.0.0'
const DIST_DIR = path.resolve(ROOT, process.env.DIST_DIR || 'dist')
const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || 'data/pbfc-finance')
const BASIC_AUTH = (process.env.PBFC_BASIC_AUTH ?? '').trim()
const UPSTREAM_TIMEOUT_MS = Number.parseInt(process.env.UPSTREAM_TIMEOUT_MS ?? '15000', 10)

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error(`[fatal] PORT 无效: ${process.env.PORT}`)
  process.exit(1)
}

const CLOUD_PATH = '/api/finance-cloud'
const PARTS = ['settings', 'accounts', 'salary', 'yuan_gou', 'crypto_ops', 'loans']
const INDEX_FILE = path.join(DATA_DIR, 'index.json')
const LEGACY_FILE = path.join(path.dirname(DATA_DIR), 'pbfc-finance.json')
const MAX_CLOUD_BODY = 20 * 1024 * 1024
const MAX_PROXY_BODY = 2 * 1024 * 1024

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'

/** 与 vite.config.ts 的 apiProxies 保持一致；新增上游时两边都要加 */
const UPSTREAMS = [
  {
    prefix: '/api/tencent',
    target: 'https://qt.gtimg.cn',
    referer: 'https://gu.qq.com/',
  },
  {
    prefix: '/api/sina-hq',
    target: 'https://hq.sinajs.cn',
    referer: 'https://finance.sina.com.cn',
  },
  {
    prefix: '/api/danjuan',
    target: 'https://danjuanfunds.com',
    referer: 'https://danjuanfunds.com/',
  },
  {
    prefix: '/api/cnn-fg',
    target: 'https://production.dataviz.cnn.io',
    referer: 'https://www.cnn.com/',
    origin: 'https://www.cnn.com',
  },
  {
    prefix: '/api/eastmoney',
    target: 'https://datacenter.eastmoney.com',
    referer: 'https://emweb.eastmoney.com/',
  },
  {
    prefix: '/api/fund-eastmoney',
    target: 'https://api.fund.eastmoney.com',
    referer: 'https://fundf10.eastmoney.com/',
  },
  {
    prefix: '/api/fund-suggest',
    target: 'https://fundsuggest.eastmoney.com',
    referer: 'https://fund.eastmoney.com/',
  },
  {
    prefix: '/api/em-suggest',
    target: 'https://searchapi.eastmoney.com',
    referer: 'https://www.eastmoney.com/',
  },
  {
    prefix: '/api/em-quote',
    target: 'https://push2.eastmoney.com',
    referer: 'https://quote.eastmoney.com/',
  },
]

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
}

function log(...args) {
  console.log(new Date().toISOString(), ...args)
}

function isRecord(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function httpError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}

function sendJson(res, status, body) {
  const text = `${JSON.stringify(body)}\n`
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Length', Buffer.byteLength(text))
  res.end(text)
}

function safeEqual(a, b) {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && crypto.timingSafeEqual(left, right)
}

function authorized(req) {
  if (!BASIC_AUTH) return true
  const header = req.headers.authorization ?? ''
  if (!header.startsWith('Basic ')) return false
  return safeEqual(header.slice('Basic '.length).trim(), Buffer.from(BASIC_AUTH).toString('base64'))
}

function pretty(value) {
  return `${JSON.stringify(value, null, 2)}\n`
}

async function readBody(req, limit) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw httpError(413, `请求体超过 ${Math.round(limit / 1024 / 1024)}MB`)
    chunks.push(Buffer.from(chunk))
  }
  return Buffer.concat(chunks)
}

async function readJsonOptional(file) {
  try {
    return JSON.parse(await fsp.readFile(file, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

async function writeFileAtomic(file, text) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  await fsp.writeFile(tmp, text, 'utf8')
  await fsp.rename(tmp, file)
}

async function writeIfChanged(file, text) {
  let prev = null
  try {
    prev = await fsp.readFile(file, 'utf8')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  if (prev === text) return false
  await writeFileAtomic(file, text)
  return true
}

/* ---------- 云账本：与 vite-plugin-finance-cloud.ts 同契约 ---------- */

let writeChain = Promise.resolve()

/** 串行化写入，避免两个标签页同时 PUT 造成 part/index 交错 */
function enqueueWrite(task) {
  const run = writeChain.then(task, task)
  writeChain = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

function partFile(part) {
  return path.join(DATA_DIR, `${part}.json`)
}

async function readCloud() {
  const index = await readJsonOptional(INDEX_FILE)
  if (!index) {
    // 兼容迁移前的单文件形态
    const legacy = await readJsonOptional(LEGACY_FILE)
    if (!legacy) return null
    return legacy
  }
  if (!isRecord(index) || !Array.isArray(index.parts) || index.parts.length === 0) {
    throw httpError(500, 'cloud index invalid')
  }

  const data = {}
  for (const part of index.parts) {
    if (typeof part !== 'string' || !/^[a-z0-9_]+$/i.test(part)) {
      throw httpError(500, 'cloud part name invalid')
    }
    const value = await readJsonOptional(partFile(part))
    if (value == null) throw httpError(500, `cloud part missing: ${part}`)
    data[part] = value
  }

  return {
    version: index.version ?? 1,
    exported_at: index.exported_at,
    key: typeof index.key === 'string' ? index.key : 'pbfc-finance',
    ...(typeof index.source === 'string' ? { source: index.source } : {}),
    data,
  }
}

async function writeCloud(parsed) {
  if (!isRecord(parsed)) throw httpError(400, 'body must be a JSON object')
  if (!isRecord(parsed.data)) throw httpError(400, 'body.data must be a JSON object')
  for (const part of PARTS) {
    if (!isRecord(parsed.data[part])) throw httpError(400, `missing domain: ${part}`)
  }

  await fsp.mkdir(DATA_DIR, { recursive: true })

  const exportedAt =
    typeof parsed.exported_at === 'string' ? parsed.exported_at : new Date().toISOString()

  // 先写领域文件，index 最后写：index 在 = 这一版是完整的
  await Promise.all(PARTS.map((part) => writeIfChanged(partFile(part), pretty(parsed.data[part]))))

  await writeIfChanged(
    INDEX_FILE,
    pretty({
      version: parsed.version ?? 1,
      exported_at: exportedAt,
      key: typeof parsed.key === 'string' ? parsed.key : 'pbfc-finance',
      ...(typeof parsed.source === 'string' ? { source: parsed.source } : {}),
      parts: [...PARTS],
    }),
  )

  // 迁移完成后删掉旧单文件，避免两份真相源
  await fsp.rm(LEGACY_FILE, { force: true })
}

async function handleCloud(req, res) {
  if (req.method === 'GET' || req.method === 'HEAD') {
    const cloud = await readCloud()
    if (!cloud) {
      sendJson(res, 404, { error: 'cloud file missing' })
      return
    }
    sendJson(res, 200, cloud)
    return
  }

  if (req.method === 'PUT' || req.method === 'POST') {
    const raw = await readBody(req, MAX_CLOUD_BODY)
    let parsed
    try {
      parsed = JSON.parse(raw.toString('utf8'))
    } catch {
      throw httpError(400, 'body must be valid JSON')
    }
    await enqueueWrite(() => writeCloud(parsed))
    sendJson(res, 200, { ok: true, path: `${CLOUD_PATH}` })
    return
  }

  res.setHeader('Allow', 'GET, HEAD, PUT, POST')
  sendJson(res, 405, { error: 'method not allowed' })
}

/* ---------- 行情代理 ---------- */

function matchUpstream(pathname) {
  for (const upstream of UPSTREAMS) {
    if (pathname === upstream.prefix || pathname.startsWith(`${upstream.prefix}/`)) {
      return upstream
    }
  }
  return null
}

async function handleProxy(req, res, upstream) {
  const suffix = req.url.slice(upstream.prefix.length)
  const target = `${upstream.target}${suffix.startsWith('/') ? suffix : `/${suffix}`}`

  const headers = {
    'user-agent': CHROME_UA,
    accept: req.headers.accept ?? '*/*',
    'accept-language': req.headers['accept-language'] ?? 'zh-CN,zh;q=0.9,en;q=0.8',
    // 不让 undici 解压后还带着 content-encoding；GBK 文本按字节透传
    'accept-encoding': 'identity',
    referer: upstream.referer,
  }
  if (upstream.origin) headers.origin = upstream.origin
  if (typeof req.headers['content-type'] === 'string') {
    headers['content-type'] = req.headers['content-type']
  }

  const init = {
    method: req.method,
    headers,
    redirect: 'follow',
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    init.body = await readBody(req, MAX_PROXY_BODY)
  }

  let upstreamRes
  try {
    upstreamRes = await fetch(target, init)
  } catch (error) {
    if (error.name === 'AbortError' || error.name === 'TimeoutError') {
      sendJson(res, 504, { error: `上游超时: ${upstream.prefix}` })
      return
    }
    throw httpError(502, `上游请求失败: ${error.message}`)
  }

  res.statusCode = upstreamRes.status
  for (const name of [
    'content-type',
    'content-language',
    'cache-control',
    'expires',
    'etag',
    'last-modified',
  ]) {
    const value = upstreamRes.headers.get(name)
    if (value) res.setHeader(name, value)
  }
  if (!res.getHeader('cache-control')) res.setHeader('Cache-Control', 'no-store')

  const body = Buffer.from(await upstreamRes.arrayBuffer())
  res.end(body)
}

/* ---------- 静态资源 ---------- */

function safeJoin(root, urlPath) {
  let decoded
  try {
    decoded = decodeURIComponent(urlPath)
  } catch {
    throw httpError(400, 'bad path')
  }
  if (decoded.includes('\0')) throw httpError(400, 'bad path')
  const resolved = path.resolve(root, `.${decoded}`)
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw httpError(403, 'forbidden')
  }
  return resolved
}

async function statFile(file) {
  try {
    return await fsp.stat(file)
  } catch {
    return null
  }
}

function acceptsGzip(req) {
  return /\bgzip\b/i.test(req.headers['accept-encoding'] ?? '')
}

function isCompressible(type) {
  return /^(?:text\/|application\/(?:json|javascript|xml|manifest\+json)|image\/svg\+xml)/.test(
    type,
  )
}

async function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    sendJson(res, 405, { error: 'method not allowed' })
    return
  }

  // 账本只走 /api/finance-cloud，静态目录里就算有也不给读
  if (
    pathname === '/pbfc-finance' ||
    pathname.startsWith('/pbfc-finance/') ||
    pathname === '/pbfc-finance.json'
  ) {
    sendJson(res, 404, { error: 'not found' })
    return
  }

  const rel = pathname.endsWith('/') ? `${pathname}index.html` : pathname
  let file = safeJoin(DIST_DIR, rel)
  let stat = await statFile(file)

  if (!stat?.isFile()) {
    // 无扩展名的路径交给前端路由（/accounts/rmb 刷新不 404）
    if (path.extname(pathname)) {
      sendJson(res, 404, { error: 'not found' })
      return
    }
    file = path.join(DIST_DIR, 'index.html')
    stat = await statFile(file)
    if (!stat?.isFile()) {
      sendJson(res, 503, { error: 'dist/index.html not found; run npm run build first' })
      return
    }
  }

  const ext = path.extname(file).toLowerCase()
  const type = MIME[ext] ?? 'application/octet-stream'
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`
  const immutable = pathname.startsWith('/assets/')
  const cacheControl = immutable ? 'public, max-age=31536000, immutable' : 'no-cache'

  res.setHeader('Content-Type', type)
  res.setHeader('Cache-Control', cacheControl)
  res.setHeader('ETag', etag)
  res.setHeader('Vary', 'Accept-Encoding')

  if (req.headers['if-none-match'] === etag) {
    res.statusCode = 304
    res.end()
    return
  }

  const compress = stat.size > 1024 && isCompressible(type) && acceptsGzip(req)
  if (compress) res.setHeader('Content-Encoding', 'gzip')
  else res.setHeader('Content-Length', stat.size)

  res.statusCode = 200
  if (req.method === 'HEAD') {
    res.end()
    return
  }

  if (compress) {
    pipeline(fs.createReadStream(file), zlib.createGzip({ level: 6 }), res, (error) => {
      if (error && !res.destroyed) res.destroy()
    })
  } else {
    pipeline(fs.createReadStream(file), res, (error) => {
      if (error && !res.destroyed) res.destroy()
    })
  }
}

/* ---------- 请求分发 ---------- */

async function handle(req, res) {
  const started = Date.now()
  const url = new URL(req.url ?? '/', 'http://localhost')
  const pathname = url.pathname

  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'same-origin')

  if (pathname.startsWith('/api/')) {
    res.on('finish', () => {
      log(`${req.method} ${req.url} ${res.statusCode} ${Date.now() - started}ms`)
    })
  }

  if (pathname === '/healthz') {
    sendJson(res, 200, {
      ok: true,
      uptime: Math.round(process.uptime()),
      has_data: await statFile(INDEX_FILE).then((stat) => !!stat),
    })
    return
  }

  if (!authorized(req)) {
    res.setHeader('WWW-Authenticate', 'Basic realm="Pbfc", charset="UTF-8"')
    sendJson(res, 401, { error: 'unauthorized' })
    return
  }

  if (pathname === CLOUD_PATH) {
    await handleCloud(req, res)
    return
  }

  const upstream = matchUpstream(pathname)
  if (upstream) {
    await handleProxy(req, res, upstream)
    return
  }

  if (pathname.startsWith('/api/')) {
    sendJson(res, 404, { error: 'unknown api' })
    return
  }

  await serveStatic(req, res, pathname)
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    const status = Number.isInteger(error?.status) ? error.status : 500
    if (status >= 500) log('ERROR', req.method, req.url, error?.stack ?? String(error))
    if (res.headersSent) {
      res.destroy()
      return
    }
    sendJson(res, status, { error: error?.message ?? 'internal error' })
  })
})

server.listen(PORT, HOST, () => {
  log(`pbfc-bff listening on http://${HOST}:${PORT}`)
  log(`  dist: ${DIST_DIR}`)
  log(`  data: ${DATA_DIR}`)
  log(`  auth: ${BASIC_AUTH ? 'basic enabled' : 'disabled'}`)
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    log(`${signal} received, shutting down`)
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 5000).unref()
  })
}
