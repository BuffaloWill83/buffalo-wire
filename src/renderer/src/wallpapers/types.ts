// Animated wallpapers: shared types. Every scene is original art drawn by code; no image files are shipped
// except the small picker thumbnails, which are frames of these same scenes.

export type OptValue = number | boolean | string
export type Opts = Record<string, OptValue>

export type Control =
  | { key: string; label: string; kind: 'range'; def: number }
  | { key: string; label: string; kind: 'switch'; def: boolean; hint?: string }
  | { key: string; label: string; kind: 'choice'; def: string; choices: [string, string][] }

export interface Scene {
  /** Pixel size of the canvas changed. Called once before the first frame. */
  resize(w: number, h: number): void
  /** Options changed (sliders). */
  set(o: Opts): void
  /** Draw one frame. `t` and `dt` are seconds. */
  frame(t: number, dt: number): void
  /** Mouse position, -1..1 on both axes. */
  pointer?(x: number, y: number): void
  dispose?(): void
}

export interface SceneDef {
  id: string
  name: string
  group: 'everyday' | 'holiday'
  /** Canvas pixels per CSS pixel, before any automatic slow-down. */
  scale: number
  /** Pixel art: scale up with hard edges. */
  pixelated?: boolean
  controls: Control[]
  create(canvas: HTMLCanvasElement, o: Opts): Scene
}

/** Saved with the other settings. */
export interface WallpaperPrefs {
  scene: string
  /** 0-100: how much of the wallpaper shows through the pages. */
  see: number
  fps: 30 | 60
  /** Hold still while another program is in front. */
  pauseAway: boolean
  options: Record<string, Opts>
}

export const DEFAULT_WALLPAPER: WallpaperPrefs = { scene: 'none', see: 50, fps: 30, pauseAway: false, options: {} }
