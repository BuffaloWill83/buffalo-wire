// Near-duplicate detection.
// SimHash: fast fingerprint of the headline+lead for exact-ish duplicates (same story re-posted).
// MinHash: estimates Jaccard overlap of body shingles to spot wire copy syndicated across outlets,
// so that syndicated copies are not counted as independent confirmation.

import { contentTokens, words } from './text'

function fnv64(s: string): bigint {
  let h = 0xcbf29ce484222325n
  for (let i = 0; i < s.length; i++) {
    h ^= BigInt(s.charCodeAt(i))
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn
  }
  return h
}

export function simhash(text: string): string {
  const toks = contentTokens(text)
  const v = new Array<number>(64).fill(0)
  const feats = toks.length > 1 ? toks.slice(0, -1).map((t, i) => t + ' ' + toks[i + 1]) : toks
  for (const f of feats) {
    const h = fnv64(f)
    for (let b = 0; b < 64; b++) v[b] += (h >> BigInt(b)) & 1n ? 1 : -1
  }
  let out = 0n
  for (let b = 0; b < 64; b++) if (v[b] > 0) out |= 1n << BigInt(b)
  return out.toString(16).padStart(16, '0')
}

export function hamming(a: string, b: string): number {
  let x = BigInt('0x' + a) ^ BigInt('0x' + b)
  let n = 0
  while (x) {
    n += Number(x & 1n)
    x >>= 1n
  }
  return n
}

const NUM_PERM = 64
const PRIME = 4294967311 // > 2^32
// Fixed seeds so hashes are comparable across runs.
const PERMS: [number, number][] = Array.from({ length: NUM_PERM }, (_, i) => {
  const a = ((i + 1) * 2654435761) % 4294967291 || 1
  const b = ((i + 7) * 40503 * 97) % 4294967291
  return [a, b]
})

function h32(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

function mulmod(a: number, b: number, m: number): number {
  // a,b < 2^32: split to keep precision within doubles
  const aHi = Math.floor(a / 65536)
  const aLo = a % 65536
  return ((((aHi * b) % m) * 65536) % m + ((aLo * b) % m)) % m
}

export function minhash(text: string, shingle = 3): number[] {
  const w = words(text)
  const sig = new Array<number>(NUM_PERM).fill(Number.MAX_SAFE_INTEGER)
  if (w.length < shingle) return sig
  const seen = new Set<number>()
  for (let i = 0; i + shingle <= w.length; i++) seen.add(h32(w.slice(i, i + shingle).join(' ')))
  for (const x of seen) {
    for (let p = 0; p < NUM_PERM; p++) {
      const [a, b] = PERMS[p]
      const v = (mulmod(a, x, PRIME) + b) % PRIME
      if (v < sig[p]) sig[p] = v
    }
  }
  return sig
}

export function jaccardEstimate(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0
  let eq = 0
  for (let i = 0; i < a.length; i++) if (a[i] === b[i] && a[i] !== Number.MAX_SAFE_INTEGER) eq++
  return eq / a.length
}

/** Body overlap at or above this means "same text" (syndicated wire copy or re-post). */
export const SYNDICATION_THRESHOLD = 0.5
