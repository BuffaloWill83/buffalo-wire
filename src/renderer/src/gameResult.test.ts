import { describe, expect, it } from 'vitest'
import { gameResult } from './gameResult'

const side = (score: string | null, winner = false) => ({ name: 'Team', abbr: 'TM', score, record: null, logo: null, winner })

describe('gameResult', () => {
  it('calls a level final score a tie, not a loss', () => expect(gameResult(side('13'), side('13'))).toBe('T'))
  it('goes by the winner, even when a shootout leaves the score level', () => {
    expect(gameResult(side('2', true), side('2'))).toBe('W')
    expect(gameResult(side('2'), side('2', true))).toBe('L')
  })
  it('shows nothing for a game without a score', () => expect(gameResult(side(null), side(null))).toBe(null))
})
