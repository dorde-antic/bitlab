import type { Width } from './numbers'
import type { Course } from './course'
export interface Score {
  attempts: number
  solved: boolean
  seed: number
}
export interface Progress {
  version: 1
  completed: string[]
  exercises: Record<string, Score>
  last: string | null
  width: Width
}
export interface ProgressStore {
  load(): Progress
  save(progress: Progress): boolean
}
export const emptyProgress = (): Progress => ({
  version: 1,
  completed: [],
  exercises: {},
  last: null,
  width: 8,
})
export function resume(course: Course, p: Progress) {
  const last = p.last ? course.index.get(p.last) : undefined
  if (last && !p.completed.includes(last.id)) return last
  return course.lessons.find((l) => !p.completed.includes(l.id)) ?? last ?? course.lessons[0]!
}
export function record(progress: Progress, key: string, correct: boolean, seed: number): Progress {
  const old = progress.exercises[key]
  const score = { attempts: (old?.attempts ?? 0) + 1, solved: correct || !!old?.solved, seed }
  return { ...progress, exercises: { ...progress.exercises, [key]: score } }
}
