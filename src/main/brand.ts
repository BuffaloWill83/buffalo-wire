// Brand slot for the Buffalo Studios animated logo. Drop files into a "brand" folder:
//   splash.*  (startup screen)   logo.*  (title bar and About)
// Formats: .mp4 .webm (video), .gif .apng .webp .png .svg (image), .json (Lottie).
// Looked up in <userData>/brand first (no rebuild needed), then the brand folder shipped with the app.
import { app, net, protocol } from 'electron'
import { existsSync, readdirSync } from 'node:fs'
import { join, extname } from 'node:path'
import { pathToFileURL } from 'node:url'

export type BrandKind = 'video' | 'image' | 'lottie'
export interface BrandAsset { kind: BrandKind; url: string; file: string }

const KIND: Record<string, BrandKind> = { '.mp4': 'video', '.webm': 'video', '.gif': 'image', '.apng': 'image', '.webp': 'image', '.png': 'image', '.svg': 'image', '.json': 'lottie' }

export function brandFolders(): string[] {
  const shipped = app.isPackaged ? join(process.resourcesPath, 'brand') : join(app.getAppPath(), 'brand')
  return [join(app.getPath('userData'), 'brand'), shipped]
}

function find(slot: 'splash' | 'logo'): BrandAsset | null {
  for (const dir of brandFolders()) {
    if (!existsSync(dir)) continue
    const f = readdirSync(dir).find((n) => n.toLowerCase().startsWith(slot + '.') && KIND[extname(n).toLowerCase()])
    if (f) return { kind: KIND[extname(f).toLowerCase()], url: `bw-brand://asset/${encodeURIComponent(f)}?dir=${encodeURIComponent(dir)}`, file: join(dir, f) }
  }
  return null
}

export function brandAssets(): { splash: BrandAsset | null; logo: BrandAsset | null; folder: string } {
  const logo = find('logo')
  return { splash: find('splash') ?? logo, logo, folder: brandFolders()[0] }
}

/** Must run before app ready. */
export function registerBrandScheme(): void {
  protocol.registerSchemesAsPrivileged([{ scheme: 'bw-brand', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } }])
}

/** Serves only files inside the brand folders. */
export function serveBrand(): void {
  protocol.handle('bw-brand', (req) => {
    const u = new URL(req.url)
    const dir = u.searchParams.get('dir') ?? ''
    const name = decodeURIComponent(u.pathname.replace(/^\//, ''))
    if (!brandFolders().includes(dir) || name.includes('/') || name.includes('\\') || !KIND[extname(name).toLowerCase()]) return new Response('Not found', { status: 404 })
    return net.fetch(pathToFileURL(join(dir, name)).toString())
  })
}
