#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

if [[ -z "${CAPTURE_URL:-}" || -z "${CAPTURE_DIR:-}" ]]; then
  echo "CAPTURE_URL and CAPTURE_DIR are required." >&2
  exit 1
fi

case "$CAPTURE_URL" in
  http://*|https://*) ;;
  *) echo "CAPTURE_URL must be an http(s) URL." >&2; exit 1 ;;
esac

# Capture evidence must stay outside the project source tree.
CAPTURE_DIR_REAL="$(realpath -m "$CAPTURE_DIR")"
case "$CAPTURE_DIR_REAL/" in
  "$PROJECT_DIR/"*) echo "CAPTURE_DIR must be outside PROJECT_DIR ($PROJECT_DIR)." >&2; exit 1 ;;
esac

export CAPTURE_URL CAPTURE_DIR
/usr/bin/time -p /usr/bin/mkdir -p "$CAPTURE_DIR"

# Capture desktop and mobile screenshots, closing our own browser and preserving
# the running app. Exit 75 = temporary navigation/browser infrastructure error;
# exit 1 = script or rendering defect.
/usr/bin/time -p node --input-type=module - <<'NODE'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const url = process.env.CAPTURE_URL
const outputDir = process.env.CAPTURE_DIR
const runtime = join(homedir(), '.local/share/omgithub-playwright')
const VIEWS = [
  { name: 'desktop', width: 1440, height: 900, isMobile: false },
  { name: 'mobile', width: 390, height: 844, isMobile: true },
]
const PNG_SIGNATURE = '89504e470d0a1a0a'

const log = (message) => console.log(message)
const elapsed = (started) => `${Date.now() - started} ms`
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const defect = (message) => Object.assign(new Error(message), { exitCode: 1 })
const transient = (message) => Object.assign(new Error(message), { exitCode: 75 })

function timeStep(label, started) {
  log(`[timing] ${label}: ${elapsed(started)}`)
}

let chromium
try {
  const require = createRequire(join(runtime, 'package.json'))
  ;({ chromium } = require('playwright'))
} catch (error) {
  console.error(`Playwright is unavailable: ${error.message}`)
  process.exit(75)
}

let launchOptions = {}
try {
  const configPath = join(runtime, process.platform === 'darwin' ? 'metal.json' : 'linux.json')
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  launchOptions = config?.browser?.launchOptions || {}
  if (process.platform === 'linux' && !process.env.DISPLAY) {
    process.env.DISPLAY = ':' + readFileSync(join(runtime, 'display'), 'utf8').trim()
  }
} catch (error) {
  console.error(`Browser configuration unavailable: ${error.message}`)
  process.exit(75)
}

function fallbackExecutables() {
  const candidates = []
  const cache = join(homedir(), '.cache/ms-playwright')
  try {
    for (const entry of readdirSync(cache).sort().reverse()) {
      if (!entry.startsWith('chromium-')) continue
      candidates.push(join(cache, entry, 'chrome-linux64/chrome'))
      candidates.push(join(cache, entry, 'chrome-linux/chrome'))
    }
  } catch {}
  candidates.push('/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable')
  return [...new Set(candidates)].filter((candidate) => {
    try { return statSync(candidate).isFile() } catch { return false }
  })
}

async function launchBrowser() {
  const args = launchOptions.args || []
  const attempts = [
    { ...launchOptions, headless: true },
    ...fallbackExecutables().map((executablePath) => ({ executablePath, headless: true, args })),
  ]
  let lastError
  for (const options of attempts) {
    try {
      return await chromium.launch({ ...options, timeout: 30000 })
    } catch (error) {
      lastError = error
    }
  }
  throw transient(`Browser launch failed: ${lastError?.message || 'no Chromium executable'}`)
}

function classifyStatus(status) {
  // Preview/tunnel propagation can briefly answer 404 before the route is live.
  if ([404, 408, 425, 429].includes(status) || status >= 500) return 75
  return 1
}

async function openRenderedPage(context, target) {
  const origin = new URL(target).origin
  let lastProblem = 'navigation did not start'
  for (let attempt = 1; attempt <= 4; attempt++) {
    const page = await context.newPage()
    page.setDefaultTimeout(30000)
    const pageErrors = []
    const failedResources = []
    const consoleErrors = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text())
    })
    page.on('response', (response) => {
      const status = response.status()
      if (status < 400) return
      let responseOrigin = ''
      try { responseOrigin = new URL(response.url()).origin } catch { return }
      if (responseOrigin !== origin) return
      if (response.request().resourceType() === 'document' && response.url().split('#')[0] === target.split('#')[0]) return
      failedResources.push(`HTTP ${status}: ${response.url()}`)
    })

    const started = Date.now()
    try {
      const response = await page.goto(target, { waitUntil: 'load', timeout: 45000 })
      timeStep(`navigate attempt ${attempt} (${page.url()})`, started)
      if (!response) throw transient('Navigation returned no HTTP response')
      if (!response.ok()) {
        const message = `HTTP ${response.status()} loading ${target}`
        if (classifyStatus(response.status()) === 75) throw transient(message)
        throw defect(message)
      }
    } catch (error) {
      try { await page.close() } catch {}
      lastProblem = error.message
      const code = error.exitCode || 75
      if (code === 75 && attempt < 4) {
        log(`Transient navigation failure (attempt ${attempt}/4): ${lastProblem}; retrying`)
        await sleep(2000)
        continue
      }
      throw Object.assign(new Error(lastProblem), { exitCode: code })
    }

    // The app flips body[data-phase] once the scene and menu have initialised.
    const readyStarted = Date.now()
    try {
      await page.waitForFunction(() => document.fonts.status === 'loaded', null, { timeout: 20000 })
      await page.waitForFunction(() => {
        const body = document.body
        const fatal = document.querySelector('#fatal')
        const canvas = document.querySelector('#game')
        const menu = document.querySelector('#menu')
        const play = document.querySelector('#playBtn')
        if (!body || body.dataset.phase !== 'menu') return false
        if (fatal && !fatal.classList.contains('is-hidden') && fatal.textContent.trim()) return false
        if (!canvas || canvas.width < 2 || canvas.height < 2) return false
        if (!menu || menu.classList.contains('is-hidden') || !play) return false
        const box = play.getBoundingClientRect()
        return box.width > 20 && box.height > 10 && menu.getBoundingClientRect().height > 50
      }, null, { timeout: 30000 })
      await page.evaluate(() => new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))
      }))
      timeStep(`wait for rendered content (attempt ${attempt})`, readyStarted)
    } catch (error) {
      try { await page.close() } catch {}
      throw defect(`App did not render its menu and scene: ${error.message}`)
    }

    const failures = [
      ...pageErrors.map((message) => `page error: ${message}`),
      ...failedResources,
      ...consoleErrors.map((message) => `console error: ${message}`),
    ]
    if (failures.length) {
      try { await page.close() } catch {}
      throw defect(`Rendering defects: ${[...new Set(failures)].join('; ')}`)
    }

    // Give clouds, characters and the menu entrance a moment to settle.
    await page.waitForTimeout(1200)
    return page
  }
  throw transient(`Navigation failed after retries: ${lastProblem}`)
}

async function captureView(browser, view) {
  const started = Date.now()
  const file = join(outputDir, `final-${view.name}.png`)
  rmSync(file, { force: true })
  const context = await browser.newContext({
    viewport: { width: view.width, height: view.height },
    deviceScaleFactor: 1,
    isMobile: view.isMobile,
    hasTouch: view.isMobile,
    locale: 'es-ES',
  }).catch((error) => { throw transient(`Could not create ${view.name} browser context: ${error.message}`) })
  timeStep(`${view.name} context`, started)
  let page
  try {
    page = await openRenderedPage(context, url)
    const shotStarted = Date.now()
    await page.screenshot({ path: file, type: 'png', animations: 'disabled', timeout: 30000 }).catch((error) => {
      if (!browser.isConnected() || error.name === 'TimeoutError') throw transient(`Could not capture ${view.name}: ${error.message}`)
      throw defect(`Could not capture ${view.name}: ${error.message}`)
    })
    timeStep(`${view.name} screenshot`, shotStarted)
    const bytes = readFileSync(file)
    if (bytes.length < 24 || bytes.subarray(0, 8).toString('hex') !== PNG_SIGNATURE) {
      throw defect(`Capture did not produce a valid PNG: ${file}`)
    }
    if (bytes.length < 12000) throw defect(`Capture looks blank or incomplete (${bytes.length} bytes): ${file}`)
    log(`Saved ${file} (${bytes.length} bytes)`)
  } finally {
    if (page) await page.close().catch(() => {})
    await context.close().catch(() => {})
    timeStep(`${view.name} total`, started)
  }
}

let browser
let exitCode = 0
try {
  mkdirSync(outputDir, { recursive: true })
  for (const view of VIEWS) rmSync(join(outputDir, `final-${view.name}.png`), { force: true })

  const launchStarted = Date.now()
  browser = await launchBrowser()
  timeStep('browser launch', launchStarted)

  for (const view of VIEWS) await captureView(browser, view)
} catch (error) {
  console.error(error?.message || error)
  exitCode = error?.exitCode || 1
} finally {
  if (browser) {
    const closeStarted = Date.now()
    await browser.close().catch((error) => {
      console.error(`Browser close failed: ${error.message}`)
      if (!exitCode) exitCode = 75
    })
    timeStep('browser close', closeStarted)
  }
}
process.exit(exitCode)
NODE
