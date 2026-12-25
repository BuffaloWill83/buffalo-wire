import type { Picture } from './stage'

// The still pictures, each loaded only when its scene is picked. They are built in as text ("inline") because
// the installed app opens from a plain file, and the graphics card refuses pictures read from other files.
const FILES = {
  'codecity': () => import('./thumbs/codecity.webp?inline'),
  'neon': () => import('./art/neon.webp?inline'),
  'lights': () => import('./art/lights.webp?inline'),
  'village': () => import('./art/village.webp?inline'),
  'village-mask': () => import('./art/village-mask.webp?inline'),
  'hearth': () => import('./art/hearth.webp?inline'),
  'hearth-mask': () => import('./art/hearth-mask.webp?inline'),
  'flames': () => import('./art/flames.webp?inline'),
  'fireworks': () => import('./art/fireworks.webp?inline'),
  'fireworks-mask': () => import('./art/fireworks-mask.webp?inline'),
  'street': () => import('./art/street.webp?inline'),
  'cafe': () => import('./art/cafe.webp?inline'),
  'harbor': () => import('./art/harbor.webp?inline'),
  'lake': () => import('./art/lake.webp?inline'),
  'woods': () => import('./art/woods.webp?inline')
}
export type ArtName = keyof typeof FILES

export async function art(name: ArtName): Promise<HTMLImageElement> {
  const img = new Image()
  img.src = (await FILES[name]()).default
  await img.decode()
  return img
}

/** Loads several at once, under the names the scene uses. */
export const pictures = (want: Record<string, ArtName>) => async (): Promise<Record<string, Picture>> =>
  Object.fromEntries(await Promise.all(Object.entries(want).map(async ([k, n]) => [k, await art(n)] as const)))
