import { describe, expect, it } from 'vitest'
import type { TrainingSession } from '../model/types'
import { effortHistogram, effortSummary, hasEffort } from './effort'
import { effortStateFromSessions } from './session-effort'

const session = (sets: TrainingSession['blocks'][number]['sets']): TrainingSession => ({
  v: 2,
  id: 'session-local-1',
  subject: 'private-subject',
  startedAt: '2026-11-04T12:00:00.000Z',
  endedAt: '2026-11-04T12:40:00.000Z',
  blocks: [{ ref: 'wg:push-up', mode: 'reps', sets }],
  notes: 'private training note',
  createdAt: '2026-11-04T12:40:00.000Z',
  updatedAt: '2026-11-04T12:40:00.000Z',
})

describe('effortStateFromSessions', () => {
  it('aggregates completed work sets across RIR and RPE without counting warmups or unfinished sets', () => {
    const state = effortStateFromSessions([session([
      { done: true, phase: 'work', reps: 10, rir: 2 },
      { done: true, phase: 'warmup', reps: 8, rir: 0 },
      { done: false, phase: 'work', reps: 12, rir: 0 },
      { done: true, phase: 'work', reps: 8, rpe: 8 },
    ])])

    expect(effortSummary(state, 0)).toMatchObject({ done: 2, rated: 2, hard: 2, avg: null })
    expect(effortHistogram(state, 0).find(bucket => bucket.rir === 2)?.n).toBe(2)
    expect(hasEffort(state)).toBe(true)
  })

  it('projects only effort, completion and date fields from the local session', () => {
    const state = effortStateFromSessions([session([
      { done: true, phase: 'work', reps: 12, rir: 2 },
    ])])
    expect(state.workouts?.[0]).toEqual({
      d: '2026-11-04T12:00:00.000Z',
      start: Date.parse('2026-11-04T12:00:00.000Z'),
      entries: [{ sets: [{ done: true, phase: 'work', rir: 2, rpe: undefined }] }],
    })
    expect(JSON.stringify(state)).not.toContain('private training note')
    expect(JSON.stringify(state)).not.toContain('private-subject')
  })

  it('does not create an effort insight when the session has no rating', () => {
    const state = effortStateFromSessions([session([
      { done: true, phase: 'work', reps: 12 },
    ])])
    expect(hasEffort(state)).toBe(false)
    expect(effortSummary(state, 0)).toMatchObject({ done: 1, rated: 0, avg: null, hardPct: null })
  })
})
