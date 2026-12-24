// One-click local AI: install Ollama (winget, or the official installer) and pull the default model.
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { createWriteStream, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

export interface SetupProgress {
  step: 'check' | 'install' | 'start' | 'pull' | 'done' | 'error' | 'installer'
  message: string
  /** 0..1 when known */
  fraction?: number
}

async function ollamaUp(baseUrl: string): Promise<boolean> {
  try {
    const r = await fetch(baseUrl.replace(/\/$/, '') + '/api/tags', { signal: AbortSignal.timeout(2500) })
    return r.ok
  } catch {
    return false
  }
}

function run(cmd: string, args: string[]): Promise<number> {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { windowsHide: true })
    p.on('error', () => resolve(-1))
    p.on('exit', (code) => resolve(code ?? -1))
  })
}

async function waitFor(baseUrl: string, seconds: number): Promise<boolean> {
  for (let i = 0; i < seconds; i++) {
    if (await ollamaUp(baseUrl)) return true
    await new Promise((r) => setTimeout(r, 1000))
  }
  return false
}

/** Where Ollama's own installer puts it, or null if it isn't there. */
export function ollamaExe(env: NodeJS.ProcessEnv = process.env, exists: (f: string) => boolean = existsSync): string | null {
  const dirs = [env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Programs', 'Ollama'), env.ProgramFiles && join(env.ProgramFiles, 'Ollama')].filter(Boolean) as string[]
  return dirs.map((d) => join(d, 'ollama.exe')).find(exists) ?? null
}

const isLocal = (baseUrl: string) => /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/i.test(baseUrl)

const readRegistry = (key: string, name: string): Promise<string | null> =>
  new Promise((resolve) => execFile('reg', ['query', key, '/v', name], { windowsHide: true, timeout: 5000 }, (err, out) => resolve(err ? null : (out.match(/REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/m)?.[1] ?? null))))

/**
 * Settings for the Ollama we start. If models are kept in another folder, Windows holds that in
 * OLLAMA_MODELS, but an app launched by a program that was already open when it was set doesn't get it.
 * Ollama would then look in the default folder and find no models.
 */
export async function ollamaEnv(env: NodeJS.ProcessEnv = process.env, read = readRegistry): Promise<NodeJS.ProcessEnv> {
  if (env.OLLAMA_MODELS) return env
  const dir = (await read('HKCU\\Environment', 'OLLAMA_MODELS')) ?? (await read('HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment', 'OLLAMA_MODELS'))
  return dir ? { ...env, OLLAMA_MODELS: dir.replace(/%([^%]+)%/g, (m, k: string) => env[k] ?? m) } : env
}

let started: ChildProcess | null = null
let starting: Promise<boolean> | null = null

/** Start an installed Ollama in the background if it isn't answering. False if it isn't installed or won't start. */
export function ensureOllama(baseUrl: string, waitSeconds = 20): Promise<boolean> {
  starting ??= (async () => {
    if (await ollamaUp(baseUrl)) return true
    const exe = isLocal(baseUrl) ? ollamaExe() : null
    if (!exe) return false
    const env = await ollamaEnv()
    if (!started) {
      const p = spawn(exe, ['serve'], { env, windowsHide: true, stdio: 'ignore' })
      started = p
      p.on('error', () => (started = null))
      p.on('exit', () => (started = null))
    }
    return waitFor(baseUrl, waitSeconds)
  })().finally(() => (starting = null))
  return starting
}

/** Free graphics memory in MB, or null when there is no NVIDIA card to ask. */
function freeGpuMb(): Promise<number | null> {
  return new Promise((resolve) => {
    execFile('nvidia-smi', ['--query-gpu=memory.free', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 5000 }, (err, out) => {
      const free = err ? NaN : Math.max(...out.trim().split('\n').map(Number))
      resolve(Number.isFinite(free) ? free : null)
    })
  })
}

/**
 * Whether there is graphics memory for the model. qwen3:4b takes about 2.5 GB (measured on a 6 GB card with the
 * usual desktop programs open). With less than this free, a game or a training run is holding the rest.
 */
export async function gpuHasRoom(baseUrl: string, freeMb: () => Promise<number | null> = freeGpuMb): Promise<boolean> {
  if (!isLocal(baseUrl)) return true
  try {
    const r = await fetch(baseUrl.replace(/\/$/, '') + '/api/ps', { signal: AbortSignal.timeout(2500) })
    if (((await r.json()) as { models?: unknown[] }).models?.length) return true // already loaded
  } catch {
    /* not running yet */
  }
  const free = await freeMb()
  return free === null || free >= 2400
}

/** Free memory in MB and how busy the card is (0-100), or null when there is no NVIDIA card to ask. */
function gpuLoad(): Promise<{ free: number; busy: number } | null> {
  return new Promise((resolve) => {
    execFile('nvidia-smi', ['--query-gpu=memory.free,utilization.gpu', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 5000 }, (err, out) => {
      const [free, busy] = err ? [] : out.trim().split('\n')[0].split(',').map(Number)
      resolve(Number.isFinite(free) && Number.isFinite(busy) ? { free, busy } : null)
    })
  })
}

/** Above this, something is really using the card. Browsers, live wallpapers and 3D viewers left open reach 30-40%. */
const WORKING = 60
let lastWorking = 0

export interface GpuCheck {
  load?: () => Promise<{ free: number; busy: number } | null>
  hasRoom?: (baseUrl: string) => Promise<boolean>
  wait?: (ms: number) => Promise<unknown>
  /** Somebody is waiting for the answer: a few seconds of looking has to do. */
  quick?: boolean
}

/**
 * Whether background AI work may go on. Asked before it starts and between stories, when our own model is idle.
 * Two calm readings in a row are enough normally. If the card was hard at work in the last ten minutes, it
 * has to stay calm for a minute first: jobs that run back to back leave short gaps that aren't an invitation.
 */
export async function gpuIsFree(baseUrl: string, o: GpuCheck = {}): Promise<boolean> {
  const { load = gpuLoad, hasRoom = gpuHasRoom, wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), quick = false } = o
  if (!isLocal(baseUrl)) return true
  const wary = !quick && Date.now() - lastWorking < 10 * 60_000
  const [need, pause] = wary ? [7, 10_000] : [2, 1500]
  let calm = 0
  // The first readings can still show our own last answer, so a couple of busy ones are allowed for.
  for (let i = 0; i < need + 2; i++) {
    if (i) await wait(pause)
    const g = await load()
    if (!g) return hasRoom(baseUrl)
    calm = g.busy < WORKING ? calm + 1 : 0
    if (wary && !calm && i > 0) break
    if (calm < need) continue
    if (!quick) lastWorking = 0
    return hasRoom(baseUrl)
  }
  lastWorking = Date.now()
  return false
}

/** On quit, stop Ollama only if Buffalo Wire started it. */
export function stopOllama(): void {
  started?.kill()
  started = null
}

/**
 * Installs Ollama if needed and pulls `model`. Reports progress; never throws.
 * `openFile` launches a downloaded installer (shell.openPath in Electron).
 */
export async function setupLocalAi(baseUrl: string, model: string, report: (p: SetupProgress) => void, openFile: (f: string) => Promise<string>): Promise<boolean> {
  report({ step: 'check', message: 'Looking for Ollama on this PC…' })
  if (!(await ensureOllama(baseUrl))) {
    if (process.platform !== 'win32') {
      report({ step: 'error', message: 'Automatic setup is for Windows. Install Ollama from ollama.com, then try again.' })
      return false
    }
    report({ step: 'install', message: 'Installing Ollama with Windows Package Manager… (Windows may ask for permission)' })
    const code = await run('winget', ['install', '-e', '--id', 'Ollama.Ollama', '--accept-package-agreements', '--accept-source-agreements', '--silent'])
    if (code !== 0) {
      // No winget, or it failed: fall back to the official installer.
      report({ step: 'install', message: 'Downloading the Ollama installer…' })
      try {
        const file = join(tmpdir(), 'OllamaSetup.exe')
        const r = await fetch('https://ollama.com/download/OllamaSetup.exe', { signal: AbortSignal.timeout(10 * 60_000) })
        if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`)
        await pipeline(Readable.fromWeb(r.body as never), createWriteStream(file))
        await openFile(file)
        report({ step: 'installer', message: 'Finish the Ollama installer that just opened, then click “Set up local AI” again.' })
      } catch (e) {
        report({ step: 'error', message: `Couldn't download Ollama (${(e as Error).message}). Install it from ollama.com, then try again.` })
      }
      return false
    }
    report({ step: 'start', message: 'Starting Ollama…' })
    if (!(await waitFor(baseUrl, 20)) && !(await ensureOllama(baseUrl, 30))) {
      report({ step: 'error', message: 'Ollama installed but is not running yet. Open Ollama from the Start menu, then try again.' })
      return false
    }
  }
  report({ step: 'pull', message: `Downloading ${model} (about 2.5 GB, one time)…`, fraction: 0 })
  try {
    const r = await fetch(baseUrl.replace(/\/$/, '') + '/api/pull', { method: 'POST', body: JSON.stringify({ model, stream: true }) })
    if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`)
    const reader = r.body.getReader()
    const dec = new TextDecoder()
    let buf = ''
    let lastReport = 0
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
      let i: number
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim()
        buf = buf.slice(i + 1)
        if (!line) continue
        const m = JSON.parse(line) as { status?: string; total?: number; completed?: number; error?: string }
        if (m.error) throw new Error(m.error)
        if (Date.now() - lastReport > 400 || m.status === 'success') {
          lastReport = Date.now()
          const fraction = m.total ? (m.completed ?? 0) / m.total : undefined
          report({ step: 'pull', message: `${model}: ${m.status ?? ''}${fraction != null ? ` ${Math.round(fraction * 100)}%` : ''}`, fraction })
        }
      }
    }
  } catch (e) {
    report({ step: 'error', message: `Model download failed: ${(e as Error).message}` })
    return false
  }
  report({ step: 'done', message: `Local AI is ready (${model}).`, fraction: 1 })
  return true
}
