// Where a sentence written by the model comes from, and whether it says the same people did the same things.
// Plain rules, so they also work on analyses written before this existed.

import { splitSentences } from '../text'

export interface ProofSource {
  id: string
  sourceName: string
  url: string
  text: string
}

export interface Proof {
  articleId: string
  sourceName: string
  url: string
  /** The article's own words. */
  quote: string
  /** close = the sentence says it; loose = only part of it was found there. */
  match: 'close' | 'loose'
}

const COMMON = new Set('about above after again against also amid among another because been before being between both could does down during each even ever every first from have having here into just last least less like made make many might more most much must near next only other over people same several should since some soon still such than that their them then there these they this those three through today told under until very were what when where which while will with within would year years your said says including according'.split(' '))
const stem = (w: string): string => w.replace(/(ations?|ings?|ers?|ied|ies|ed|es|s|e|y)$/, '').slice(0, 7)
const wordsIn = (s: string): string[] => s.replace(/[’‘]/g, "'").replace(/'s\b/g, '').replace(/(\d),(?=\d{3})/g, '$1').match(/[\p{L}\d]+(?:\.\d+)?/gu) ?? []

interface Term { key: string; weight: number }
/** The words that carry a sentence: numbers and names count for more. */
function terms(s: string): Term[] {
  const out = new Map<string, number>()
  wordsIn(s).forEach((w, i) => {
    const l = w.toLowerCase()
    if (/^\d/.test(l)) out.set(l, 1.5)
    else if (l.length > 2 && !COMMON.has(l)) out.set(stem(l), i > 0 && /^\p{Lu}/u.test(w) ? 1.5 : 1)
  })
  return [...out].map(([key, weight]) => ({ key, weight }))
}

/**
 * The article sentence that best backs `claim`, or null when none comes near it.
 * A second sentence is added when the claim draws on two that follow each other.
 */
export function findProof(claim: string, sources: ProofSource[]): Proof | null {
  const want = terms(claim)
  const total = want.reduce((n, t) => n + t.weight, 0)
  if (!total) return null
  let best: { share: number; src: ProofSource; quote: string } | null = null
  const share = (s: string) => {
    const have = new Set(terms(s).map((t) => t.key))
    return want.reduce((n, t) => n + (have.has(t.key) ? t.weight : 0), 0) / total
  }
  for (const src of sources) {
    const all = splitSentences(src.text).filter((s) => s.length > 20 && s.length < 700)
    const shares = all.map(share)
    for (let i = 0; i < all.length; i++) {
      if (!best || shares[i] > best.share) best = { share: shares[i], src, quote: all[i] }
      if (i + 1 < all.length && shares[i] > 0.15 && shares[i + 1] > 0.15 && all[i].length + all[i + 1].length < 600) {
        const both = `${all[i]} ${all[i + 1]}`
        const v = share(both) - 0.12 // one sentence is easier to check than two
        if (v > best.share) best = { share: v, src, quote: both }
      }
    }
  }
  if (!best || best.share < 0.34) return null
  return { articleId: best.src.id, sourceName: best.src.sourceName, url: best.src.url, quote: best.quote, match: best.share >= 0.6 ? 'close' : 'loose' }
}

// ---- Who did what ----

const AUX = new Set('has have had is are was were be been being will would could should may might must can do does did not never also then now again later already still just reportedly allegedly recently currently largely further to'.split(' '))
const REL = new Set(['who', 'which', 'that', 'whose'])
/** Actions one side does to another, where swapping the sides turns the story around. Verb forms only: "a strike" is a thing. */
const DEEDS = new Map<string, string>()
for (const forms of `attacks attacked attacking|strikes struck striking|kills killed killing|bombs bombed bombing|shells shelled shelling|shoots shot shooting|invades invaded invading|occupy occupies occupied occupying|captures captured capturing|seizes seized seizing|raids raided raiding|hits hitting|targets targeted targeting|fires fired firing|sues sued suing|accuses accused accusing|blames blamed blaming|arrests arrested arresting|detains detained detaining|charges charged charging|sentences sentenced sentencing|convicts convicted convicting|executes executed executing|bans banned banning|blocks blocked blocking|sanctions sanctioned sanctioning|threatens threatened threatening|criticizes criticized criticizing criticises criticised criticising|condemns condemned condemning|defeats defeated defeating|beats beat beating|acquires acquired acquiring|buys bought buying|sells sold selling|hires hired hiring|sacks sacked sacking|ousts ousted ousting|replaces replaced replacing|cancels canceled cancelled canceling cancelling|halts halted halting|rejects rejected rejecting|approves approved approving|vetoes vetoed vetoing|overturns overturned overturning|upholds upheld upholding|disrupts disrupted disrupting|deports deported deporting|rescues rescued rescuing|withdraws withdrew withdrawing|denies denied denying|asks asked asking|pledges pledged pledging|funds funded funding|supports supported supporting|backs backed backing|lifts lifted lifting|imposes imposed imposing|signs signed signing|wins won winning|leads led leading|demands demanded demanding|refers referred referring|frees freed freeing|releases released releasing|launches launched launching|bars barred barring|offers offered offering|pays paid paying|fines fined fining`.split('|')) {
  const all = forms.split(' ')
  for (const f of all) DEEDS.set(f, all[0])
}
const NOT_NAMES = new Set('the a an this that these those it he she they we i in on at after before when while as but and or if since for from with by to of his her their its some many most more several two three four five six seven eight nine ten mr mrs ms dr sen rep president prime minister monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december'.split(' '))

interface Tok { w: string; l: string; name: boolean; stop: boolean }
function tokens(s: string): Tok[] {
  const out: Tok[] = []
  // Quotation marks and brackets carry no weight here; commas and dashes end a phrase.
  for (const m of s.replace(/[’‘]/g, "'").matchAll(/([\p{L}\d][\p{L}\d.'-]*)|([,;:—–()])/gu)) {
    if (m[2]) out.push({ w: m[2], l: m[2], name: false, stop: true })
    else {
      const w = m[1].replace(/\.$/, '').replace(/'s$|'$/, '')
      out.push({ w, l: w.toLowerCase(), name: /^\p{Lu}/u.test(w) && !NOT_NAMES.has(w.toLowerCase()), stop: false })
    }
  }
  return out
}
/** "Israeli" and "Israel", "Russian" and "Russia": the same side. */
const same = (a: string, b: string): boolean => {
  const [x, y] = [a.toLowerCase(), b.toLowerCase()]
  return x === y || (Math.min(x.length, y.length) >= 4 && x.slice(0, 5) === y.slice(0, 5)) || (x.length >= 4 && y.startsWith(x)) || (y.length >= 4 && x.startsWith(y))
}
const nameBefore = (t: Tok[], i: number): string | null => {
  for (let k = i; k >= 0; k--) if (t[k].name) return t[k].w
  return null
}
/** The name doing the action at `v`, or null when the wording doesn't make that plain. */
function doer(t: Tok[], v: number): string | null {
  // "was struck by X"
  const passive = ['is', 'are', 'was', 'were', 'been', 'being', 'be'].includes(t[v - 1]?.l ?? '') && /(ed|en|wn|t|ck|d)$/.test(t[v].l)
  if (passive) {
    for (let k = v + 1; k < Math.min(t.length, v + 6); k++) if (t[k].l === 'by') return t.slice(k + 1, k + 6).find((x) => x.name)?.w ?? null
    return null
  }
  let i = v - 1
  while (i >= 0 && (AUX.has(t[i].l) || /ly$/.test(t[i].l))) i--
  // "accused on Monday", "last year sentenced"
  if (/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)$/.test(t[i]?.l) && ['on', 'in'].includes(t[i - 1]?.l)) i -= 2
  else if (/^(week|month|year)$/.test(t[i]?.l) && ['last', 'this'].includes(t[i - 1]?.l)) i -= 2
  if (i < 0) return null
  if (t[i].l === 'and' || t[i].l === 'but') {
    // "X, a group that did this and occupies": the one the sentence is about.
    const rel = t.slice(0, i).map((x) => x.l).lastIndexOf('who') // "Y, who did this and occupies"
    return rel > 0 ? nameBefore(t, rel - 1) : (t.find((x) => x.name)?.w ?? null)
  }
  // Back over the noun phrase: "Israeli ground forces", "whose forces"
  for (let k = i; k >= 0 && k > i - 6; k--) {
    if (REL.has(t[k].l)) return nameBefore(t, k - 1)
    if (t[k].stop || ['it', 'he', 'she', 'they', 'we', 'i', 'by', 'to', 'of', 'in', 'on', 'for', 'with', 'from', 'against'].includes(t[k].l)) return null
    if (t[k].name) {
      // Must open its phrase: in "strikes on Iran killed", Iran isn't the doer.
      let b = k
      while (b > 0 && t[b - 1].name) b--
      while (b > 0 && ['the', 'a', 'an'].includes(t[b - 1].l)) b--
      if (b > 0 && !/^(some|many|most|all|both|several|group|members)$/.test(t[b - 2]?.l ?? '') && ['on', 'in', 'of', 'at', 'by', 'to', 'for', 'with', 'from', 'against', 'over', 'near', 'between'].includes(t[b - 1].l)) return null
      return t[k].w
    }
  }
  return null
}

const PREP = new Set(['in', 'by', 'at', 'on', 'after', 'when', 'during', 'since', 'and', 'or', 'as', 'near', 'from', 'while'])
interface Act { doer: string; to: string[] }
/** Who does the action at `v`, and the names it is done to. Null when the wording doesn't make the doer plain. */
function act(t: Tok[], v: number): Act | null {
  const who = doer(t, v)
  if (!who || who.length < 2) return null
  const passive = ['is', 'are', 'was', 'were', 'been', 'being', 'be'].includes(t[v - 1]?.l ?? '')
  if (passive) {
    const subject = nameBefore(t, v)
    return { doer: who, to: subject ? [subject] : [] }
  }
  // "Three killed in Gaza City": a bare participle, with nobody named as doing it.
  if (/(ed|t|n)$/.test(t[v].l) && (!t[v + 1] || t[v + 1].stop || PREP.has(t[v + 1].l))) return null
  const to: string[] = []
  for (let k = v + 1; k < Math.min(t.length, v + 9); k++) if (t[k].name) to.push(t[k].w)
  return { doer: who, to }
}

export interface MixUp {
  action: string
  claimed: string
  actual: string
}
/**
 * Does the claim give someone else's action to the wrong side? Compares who does the same action in
 * the claim and in the article. Only answers when the article plainly names another doer for it and
 * never the claim's: either the two sides are swapped, or the same thing was done by the other one.
 */
export function mixedUp(claim: string, article: string): MixUp | null {
  const c = tokens(claim)
  const sents = splitSentences(article).map(tokens)
  for (let v = 1; v < c.length; v++) {
    const deed = c[v].name ? undefined : DEEDS.get(c[v].l)
    const said = deed ? act(c, v) : null
    if (!said?.to.length) continue
    let wrong: string | null = null
    let right = false
    for (const s of sents)
      for (let k = 1; k < s.length && !right; k++) {
        if (s[k].name || DEEDS.get(s[k].l) !== deed) continue
        const real = act(s, k)
        if (!real) continue
        if (same(real.doer, said.doer)) right = true
        else if (real.to.some((x) => same(x, said.doer)) && said.to.some((x) => same(x, real.doer))) wrong = real.doer
        else if (
          s.some((x) => x.name && same(x.w, said.doer)) &&
          said.to.some((o) => !same(o, said.doer) && !same(o, real.doer) && real.to.some((x) => same(x, o)))
        )
          wrong = real.doer
      }
    if (wrong && !right) return { action: c[v].w, claimed: said.doer, actual: wrong }
  }
  return null
}

const WHEN = /\b(last|next|previous|this) (season|year|month|week)\b/gi
/** "Week 5 last season" when the article only says "Week 5": a time the article never gives. */
export function madeUpTime(claim: string, article: string): boolean {
  const flat = article.toLowerCase().replace(/\s+/g, ' ')
  return (claim.match(WHEN) ?? []).some((w) => !flat.includes(w.toLowerCase()))
}
