export interface CircuitStore {
  list(): Promise<string[]>
  load(name: string): Promise<string>
  save(name: string, text: string): Promise<void>
}
function request<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
  database = 'bitlab.circuits',
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(database, 1)
    open.onupgradeneeded = () => open.result.createObjectStore('drawings')
    open.onerror = () => reject(open.error)
    open.onblocked = () => reject(new Error('Close other BitLab tabs and retry.'))
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction('drawings', mode)
        const req = run(tx.objectStore('drawings'))
        tx.oncomplete = () => resolve(req.result)
        tx.onabort = () =>
          reject(
            tx.error ??
              new Error('Library changed in another tab. Export unsaved work and reload.'),
          )
      } catch (error) {
        reject(error)
      } finally {
        db.close()
      }
    }
  })
}
export const circuits: CircuitStore = {
  async list() {
    return (await request('readonly', (s) => s.getAllKeys())).map(String)
  },
  async load(name) {
    const value: unknown = await request('readonly', (s) => s.get(name))
    if (typeof value !== 'string') throw new Error('Saved circuit not found.')
    return value
  },
  async save(name, text) {
    await request('readwrite', (s) => s.put(text, name))
  },
}

export interface LibraryStore {
  read(): Promise<string | undefined>
  replace(expected: string | undefined, value: string): Promise<void>
}
// Compare and write in one transaction so a stale tab cannot replace another tab's library.
export const componentStore: LibraryStore = {
  async read() {
    const value: unknown = await request('readonly', (s) => s.get('library'), 'bitlab.components')
    if (value !== undefined && typeof value !== 'string')
      throw new Error('Invalid stored component library.')
    return value
  },
  async replace(expected, value) {
    await request(
      'readwrite',
      (s) => {
        const read = s.get('library')
        read.onsuccess = () => {
          if (read.result !== expected) s.transaction.abort()
          else s.put(value, 'library')
        }
        return read
      },
      'bitlab.components',
    )
  },
}
