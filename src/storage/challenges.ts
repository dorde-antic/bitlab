import { blank, type ChallengeStore } from '../challenges/progress'
const key = 'bitlab.challenges'
export function challengeStore(access: () => Pick<Storage, 'getItem' | 'setItem'>): ChallengeStore {
  return {
    load() {
      try {
        const raw: unknown = JSON.parse(access().getItem(key) ?? 'null')
        if (!raw || typeof raw !== 'object' || !('version' in raw) || raw.version !== 1)
          return blank()
        const p = blank()
        if ('completed' in raw && Array.isArray(raw.completed))
          p.completed = [
            ...new Set(raw.completed.filter((v): v is string => typeof v === 'string')),
          ]
        if ('attempts' in raw && raw.attempts && typeof raw.attempts === 'object')
          for (const [id, n] of Object.entries(raw.attempts))
            if (typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && /^C\d+$/.test(id))
              p.attempts[id] = n
        if ('benches' in raw && raw.benches && typeof raw.benches === 'object')
          p.benches = Object.fromEntries(
            Object.entries(raw.benches).filter(([, v]) => typeof v === 'string'),
          )
        return p
      } catch {
        return blank()
      }
    },
    save(p) {
      try {
        access().setItem(key, JSON.stringify({ ...p, version: 1 }))
        return true
      } catch {
        return false
      }
    },
  }
}
