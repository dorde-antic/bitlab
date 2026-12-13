import type { Challenge } from './bench'
export interface Progress {
  completed: string[]
  attempts: Record<string, number>
  benches: Record<string, string>
}
export function blank(): Progress {
  return { completed: [], attempts: {}, benches: {} }
}
export function unlocked(c: Challenge, p: Progress) {
  return !c.prerequisite || p.completed.includes(c.prerequisite)
}
export function record(p: Progress, c: Challenge, pass: boolean): Progress {
  if (!unlocked(c, p)) return p
  return {
    ...p,
    completed: pass ? [...new Set([...p.completed, c.id])] : p.completed,
    attempts: { ...p.attempts, [c.id]: (p.attempts[c.id] ?? 0) + 1 },
  }
}
export interface ChallengeStore {
  load: () => Progress
  save: (p: Progress) => boolean
}
