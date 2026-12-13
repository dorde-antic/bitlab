export interface CircuitStore {
  list(): Promise<string[]>
  load(name: string): Promise<string>
  save(name: string, text: string): Promise<void>
}
function request<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('bitlab.circuits', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('drawings')
    open.onerror = () => reject(open.error)
    open.onblocked = () => reject(new Error('Close other BitLab tabs and retry.'))
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction('drawings', mode)
        const req = run(tx.objectStore('drawings'))
        tx.oncomplete = () => resolve(req.result)
        tx.onabort = () => reject(tx.error)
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
