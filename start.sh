#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

PORT="${PORT:-3000}"
export PORT
WEB_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
STATIC_DIR="$PROJECT_DIR/dist"

/usr/bin/time -p /usr/bin/mkdir -p "$WEB_DIR"

# Install dependencies only when node_modules is missing or the manifests changed.
needs_install=false
if [[ ! -x node_modules/.bin/vite || package.json -nt node_modules/.package-lock.json ]]; then
  needs_install=true
fi
if [[ -f package-lock.json && package-lock.json -nt node_modules/.package-lock.json ]]; then
  needs_install=true
fi
if [[ "$needs_install" == true ]]; then
  if [[ -f package-lock.json ]]; then
    /usr/bin/time -p npm ci --no-audit --no-fund
  else
    /usr/bin/time -p npm install --no-audit --no-fund
  fi
fi

/usr/bin/time -p npm run build

if [[ ! -f "$STATIC_DIR/index.html" ]]; then
  echo "Build did not produce $STATIC_DIR/index.html" >&2
  exit 1
fi

/usr/bin/time -p /usr/bin/printf '{"project":"%s","directory":"%s"}\n' "$PROJECT_DIR" "$STATIC_DIR" > "$WEB_DIR/deployment-output.json"

# Serve the built static directory in the foreground on PORT (default 3000).
exec /usr/bin/time -p node --input-type=module - "$STATIC_DIR" <<'NODE'
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'

const root = resolve(process.argv[2])
const port = Number(process.env.PORT || 3000)
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

function resolveFile(pathname) {
  let rel
  try { rel = decodeURIComponent(pathname) } catch { return null }
  const candidate = resolve(root, '.' + rel)
  if (candidate !== root && !candidate.startsWith(root + sep)) return null
  try {
    if (statSync(candidate).isDirectory()) {
      const index = join(candidate, 'index.html')
      return existsSync(index) ? index : null
    }
    return statSync(candidate).isFile() ? candidate : null
  } catch {
    return null
  }
}

const server = createServer((req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' })
      res.end('Method not allowed')
      return
    }
    const url = new URL(req.url || '/', 'http://localhost')
    let file = resolveFile(url.pathname)
    if (!file && !extname(url.pathname)) file = join(root, 'index.html')
    if (!file) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Not found')
      return
    }
    const data = readFileSync(file)
    const ext = extname(file).toLowerCase()
    res.writeHead(200, {
      'Content-Type': mime[ext] || 'application/octet-stream',
      'Content-Length': data.length,
      'Cache-Control': url.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    })
    if (req.method === 'HEAD') res.end()
    else res.end(data)
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Internal server error')
  }
})

server.on('error', (error) => {
  console.error(`Static server error: ${error.message}`)
  process.exit(1)
})
server.listen(port, '0.0.0.0', () => {
  console.log(`Serving ${root} on http://0.0.0.0:${port}`)
})
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(() => process.exit(0)))
}
NODE
