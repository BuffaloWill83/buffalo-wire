// One-click local AI: install Ollama (winget, or the official installer) and pull the default model.
import { spawn } from 'node:child_process'
import { createWriteStream } from 'node:fs'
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

/**
 * Installs Ollama if needed and pulls `model`. Reports progress; never throws.
 * `openFile` launches a downloaded installer (shell.openPath in Electron).
 */
export async function setupLocalAi(baseUrl: string, model: string, report: (p: SetupProgress) => void, openFile: (f: string) => Promise<string>): Promise<boolean> {
  report({ step: 'check', message: 'Looking for Ollama on this PC…' })
  if (!(await ollamaUp(baseUrl))) {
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
    if (!(await waitFor(baseUrl, 45))) {
      await run('ollama', ['serve']).catch(() => -1)
      if (!(await waitFor(baseUrl, 15))) {
        report({ step: 'error', message: 'Ollama installed but is not running yet. Open Ollama from the Start menu, then try again.' })
        return false
      }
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
