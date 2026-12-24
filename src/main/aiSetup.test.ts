import { describe, expect, it } from 'vitest'
import { join } from 'node:path'
import { ensureOllama, ollamaEnv, ollamaExe } from './aiSetup'

describe('finding Ollama', () => {
  it('looks where the installer puts it', () => {
    const exe = join('C:/L', 'Programs', 'Ollama', 'ollama.exe')
    expect(ollamaExe({ LOCALAPPDATA: 'C:/L' }, (f) => f === exe)).toBe(exe)
    expect(ollamaExe({ LOCALAPPDATA: 'C:/L' }, () => false)).toBeNull()
  })
  it("doesn't try to start anything for an address on another machine", async () => {
    expect(await ensureOllama('http://192.0.2.1:11434', 0)).toBe(false)
  })
  it('finds the models folder Windows holds when the app was started without it', async () => {
    const asked: string[] = []
    const read = async (key: string) => (asked.push(key), key.startsWith('HKLM') ? '%DRIVE%\\Models' : null)
    expect((await ollamaEnv({ DRIVE: 'E:' }, read)).OLLAMA_MODELS).toBe('E:\\Models')
    expect(asked).toHaveLength(2)
    expect((await ollamaEnv({ OLLAMA_MODELS: 'D:\\M' }, read)).OLLAMA_MODELS).toBe('D:\\M')
    expect((await ollamaEnv({}, async () => null)).OLLAMA_MODELS).toBeUndefined()
  })
})
