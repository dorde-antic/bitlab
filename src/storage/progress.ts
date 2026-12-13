import {
  emptyProgress,
  type ProgressStore,
  type Score,
  type Progress,
} from '../learn/domain/progress'
import { widths } from '../learn/domain/numbers'
const key = 'bitlab.learn'
type StorageAdapter = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const natural = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
export function decode(text: string | null): Progress {
  const fallback = emptyProgress()
  if (!text) return fallback
  try {
    const data: unknown = JSON.parse(text)
    if (!object(data) || data.version !== 1) return fallback
    const scores: [string, Score][] = []
    if (object(data.exercises))
      for (const [id, value] of Object.entries(data.exercises)) {
        if (
          object(value) &&
          natural(value.attempts) &&
          natural(value.seed) &&
          typeof value.solved === 'boolean'
        )
          scores.push([id, { attempts: value.attempts, seed: value.seed, solved: value.solved }])
      }
    return {
      version: 1,
      completed: Array.isArray(data.completed)
        ? [...new Set(data.completed.filter((id): id is string => typeof id === 'string'))]
        : [],
      last: typeof data.last === 'string' ? data.last : null,
      width: widths.find((n) => n === data.width) ?? fallback.width,
      exercises: Object.fromEntries(scores),
    }
  } catch {
    return fallback
  }
}
export function progressStore(access: () => StorageAdapter): ProgressStore {
  return {
    load() {
      try {
        return decode(access().getItem(key))
      } catch {
        return emptyProgress()
      }
    },
    save(progress) {
      try {
        access().setItem(key, JSON.stringify(progress))
        return true
      } catch {
        return false
      }
    },
  }
}
