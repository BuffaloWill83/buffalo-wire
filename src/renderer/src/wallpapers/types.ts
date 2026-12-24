import type { Picture } from './stage'

// Animated wallpapers: shared types. The still pictures in art/ were made for this app with an openly
// licensed image model (FLUX.2 klein 4B, Apache 2.0); all movement is drawn by code.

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
  controls: Control[]
  /** Pictures the scene needs before it can start. */
  load?(o: Opts): Promise<Record<string, Picture>>
  create(canvas: HTMLCanvasElement, o: Opts, pics: Record<string, Picture>): Scene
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
