import type { Game } from './api'

type Side = Game['home']

/** A finished game from one team's side. Null when the game has no usable result, such as one called off. */
export function gameResult(mine: Side, other: Side): 'W' | 'L' | 'T' | null {
  if (mine.winner) return 'W'
  if (other.winner) return 'L'
  return mine.score && mine.score === other.score ? 'T' : null
}
