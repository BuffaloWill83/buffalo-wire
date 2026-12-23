import { describe, expect, it } from 'vitest'
import { join } from 'node:path'
import { ensureOllama, ollamaExe } from './aiSetup'

describe('finding Ollama', () => {
  it('looks where the installer puts it', () => {
    const exe = join('C:/L', 'Programs', 'Ollama', 'ollama.exe')
    expect(ollamaExe({ LOCALAPPDATA: 'C:/L' }, (f) => f === exe)).toBe(exe)
    expect(ollamaExe({ LOCALAPPDATA: 'C:/L' }, () => false)).toBeNull()
  })
  it("doesn't try to start anything for an address on another machine", async () => {
    expect(await ensureOllama('http://192.0.2.1:11434', 0)).toBe(false)
  })
})
