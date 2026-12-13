import type { Drawing } from './document'
export interface History {
  past: Drawing[]
  current: Drawing
  future: Drawing[]
}
export const start = (current: Drawing): History => ({ past: [], current, future: [] })
export function edit(h: History, change: Drawing | 'undo' | 'redo'): History {
  const { past, current, future } = h
  if (change === 'undo')
    return past.length
      ? { past: past.slice(0, -1), current: past.at(-1)!, future: [current, ...future] }
      : h
  if (change === 'redo')
    return future.length
      ? { past: [...past, current], current: future[0]!, future: future.slice(1) }
      : h
  return change === current
    ? h
    : { past: [...past.slice(-99), current], current: change, future: [] }
}
