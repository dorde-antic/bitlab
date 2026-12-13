import { useEffect, useState } from 'react'
import { library, readLibrary, serialize, type Library } from './catalog'
import type { LibraryStore } from '../storage/circuits'

export function useLibrary(store: LibraryStore) {
  const [catalog, setCatalog] = useState(() => library())
  const [stored, remember] = useState<string>()
  const [warning, warn] = useState('')
  const [ready, finish] = useState(false)
  useEffect(() => {
    let active = true
    store
      .read()
      .then((text) => {
        if (!active || text === undefined) return
        setCatalog(readLibrary(text))
        remember(text)
      })
      .catch((err) => {
        if (active) warn('Library unavailable. Existing storage will be preserved. ' + String(err))
      })
      .finally(() => {
        if (active) finish(true)
      })
    return () => {
      active = false
    }
  }, [store])
  async function saveLibrary(next: Library) {
    if (warning) throw new Error(warning)
    const text = serialize(next.entries)
    await store.replace(stored, text)
    remember(text)
    setCatalog(next)
  }
  return { catalog, saveLibrary, warning, ready }
}
