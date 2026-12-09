// Automatic local backups of the whole database (SQLite VACUUM INTO), plus restore on next start.
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { Db } from './db'

export const PENDING = 'restore-pending.db'

export function backupFolder(db: Db, userData: string): string {
  return db.getSettings().backup.folder || join(userData, 'backups')
}

export function listBackups(folder: string): { file: string; name: string; at: number; bytes: number }[] {
  if (!existsSync(folder)) return []
  return readdirSync(folder)
    .filter((f) => /^buffalo-wire-.*\.db$/.test(f))
    .map((name) => {
      const file = join(folder, name)
      const st = statSync(file)
      return { file, name, at: st.mtimeMs, bytes: st.size }
    })
    .sort((a, b) => b.at - a.at)
}

export function backupNow(db: Db, userData: string): string {
  const folder = backupFolder(db, userData)
  mkdirSync(folder, { recursive: true })
  const d = new Date()
  const p2 = (n: number) => String(n).padStart(2, '0')
  const file = join(folder, `buffalo-wire-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}.db`)
  if (existsSync(file)) rmSync(file)
  db.backupTo(file)
  db.setMeta('lastBackup', String(Date.now()))
  const keep = Math.max(1, db.getSettings().backup.keep)
  for (const old of listBackups(folder).slice(keep)) rmSync(old.file, { force: true })
  return file
}

/** Daily backup when enabled. Returns the file written, if any. */
export function maybeBackup(db: Db, userData: string): string | null {
  if (!db.getSettings().backup.enabled) return null
  const last = Number(db.getMeta('lastBackup') ?? 0)
  if (Date.now() - last < 23 * 3600_000) return null
  return backupNow(db, userData)
}

/** Stage a backup to replace the live database on next start (the open database can't be swapped in place). */
export function stageRestore(file: string, userData: string): void {
  copyFileSync(file, join(userData, PENDING))
}

/** Call before opening the database. Keeps the replaced database as buffalo-wire.before-restore.db. */
export function applyPendingRestore(dbFile: string, userData: string): boolean {
  const pending = join(userData, PENDING)
  if (!existsSync(pending)) return false
  if (existsSync(dbFile)) renameSync(dbFile, dbFile.replace(/\.db$/, '.before-restore.db'))
  for (const ext of ['-wal', '-shm']) rmSync(dbFile + ext, { force: true })
  renameSync(pending, dbFile)
  return true
}
