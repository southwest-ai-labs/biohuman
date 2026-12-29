import type { TrainingSession } from '../model/types'
import type { EffortState } from './effort'

/** Project only effort fields from local sessions; notes, exercise names and identity stay out. */
export function effortStateFromSessions(sessions: readonly TrainingSession[]): EffortState {
  return {
    workouts: sessions.map(session => ({
      d: session.startedAt,
      start: Date.parse(session.startedAt),
      entries: session.blocks.map(block => ({
        sets: block.sets.map(set => ({
          done: set.done,
          phase: set.phase,
          rir: set.rir,
          rpe: set.rpe,
        })),
      })),
    })),
  }
}
