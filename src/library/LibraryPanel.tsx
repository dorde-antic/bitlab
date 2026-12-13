import { hasStorage } from '../engine/registry'
import { useState } from 'react'
import { definitionKey as key } from '../engine/registry'
import type { ComponentDefinition } from '../engine/model'
import type { Library } from './catalog'
import { bundle, readLibrary } from './catalog'
import { publish } from './revisions'
import type { Revision } from './definitions'
import { downloadJson } from '../storage/download'
import type { Drawing } from '../editor/document'

export function PublishForm({
  catalog,
  doc,
  save,
  cancel,
}: {
  catalog: Library
  doc: Drawing
  save: (next: Library) => Promise<void>
  cancel: () => void
}) {
  const [id, choose] = useState('')
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const latest = new Map<string, Revision>()
  for (const e of catalog.entries)
    if ((latest.get(e.id)?.version ?? 0) < e.version) latest.set(e.id, e)
  return (
    <form
      className="publish"
      onSubmit={async (e) => {
        e.preventDefault()
        const fields = new FormData(e.currentTarget)
        wait(true)
        try {
          await save(
            publish(
              catalog.entries,
              { ...doc, name: String(fields.get('name')).trim() },
              String(fields.get('category')),
              id || 'custom:' + crypto.randomUUID(),
            ),
          )
          cancel()
        } catch (err) {
          warn(String(err))
        } finally {
          wait(false)
        }
      }}
    >
      <p>
        Switches become inputs and probes become outputs. Their labels define port names. Constants
        stay inside.
      </p>
      <label>
        Save as{' '}
        <select value={id} onChange={(e) => choose(e.target.value)}>
          <option value="">New component</option>
          {[...latest.values()].map((e) => (
            <option key={e.id} value={e.id}>
              New version of {e.drawing.name} v{e.version} · {e.id.slice(-6)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Name <input required name="name" maxLength={80} defaultValue={doc.name} />
      </label>
      <label>
        Category{' '}
        <input
          key={id}
          name="category"
          maxLength={48}
          defaultValue={latest.get(id)?.category ?? 'My components'}
        />
      </label>
      <button disabled={busy} className="save">
        Publish locally
      </button>
      <button type="button" onClick={cancel}>
        Cancel
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

interface Props {
  catalog: Library
  save: (next: Library) => Promise<void>
  remove: (entry: Revision) => Promise<void>
  edit: (doc: Drawing) => void
  insert: (d: ComponentDefinition) => void
}
export function LibraryPanel({ catalog, save, remove, edit, insert }: Props) {
  const [query, search] = useState('')
  const [category, filter] = useState('')
  const [message, tell] = useState('')
  const [busy, wait] = useState(false)
  async function run(task: () => Promise<void>) {
    wait(true)
    try {
      await task()
      tell('Library updated on this device.')
    } catch (err) {
      tell(String(err))
    } finally {
      wait(false)
    }
  }
  const rows = catalog.registry
    .list()
    .filter((d) => !d.id.startsWith('FIXED'))
    .map((d) => {
      const entry = catalog.entries.find((e) => key(e) === key(d))
      const group =
        entry?.category ??
        (hasStorage(catalog.registry, d)
          ? 'Sequential'
          : d.kind === 'composite'
            ? 'Built-in circuits'
            : d.ports.some((p) => p.width > 1)
              ? 'Bus tools'
              : 'Logic gates')
      return { d, entry, group }
    })
  const groups = [...new Set(rows.map((r) => r.group))]
  const visible = rows.filter(
    ({ d, group }) =>
      (!groups.includes(category) || group === category) &&
      [d.name, key(d), group].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <section className="library">
      <h1>Component Library</h1>
      <div className="library-bar">
        <input
          type="search"
          aria-label="Search components"
          value={query}
          placeholder="Name, ID or category"
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Category"
          value={groups.includes(category) ? category : ''}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All categories</option>
          {groups.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <label>
          Import bundle{' '}
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file)
                void run(async () => {
                  if (file.size > 8000000) throw new Error('Maximum bundle size is 8 MB.')
                  await save(readLibrary(await file.text(), catalog.entries))
                  filter('')
                  search('')
                })
            }}
          />
        </label>
      </div>
      <p role="status">
        {message ||
          'Add a block to the current canvas. Use Save as Component in Circuit Builder to create your own.'}
      </p>
      {!visible.length && <p>No matching components.</p>}
      {visible.map(({ d, entry, group }) => (
        <article key={key(d)}>
          <div>
            <strong>
              {d.name} · v{d.version}
            </strong>
            <small>
              {group} · {d.id}
            </small>
          </div>
          <div>
            {(['input', 'output'] as const).map((dir) => (
              <small key={dir}>
                {dir === 'input' ? 'IN' : 'OUT'}{' '}
                {d.ports
                  .filter((p) => p.direction === dir)
                  .map((p) => p.id + '[' + p.width + ']')
                  .join(' · ') || '—'}
              </small>
            ))}
          </div>
          <div>
            <button disabled={busy} onClick={() => insert(d)}>
              Add to builder
            </button>
            {entry && (
              <>
                <button onClick={() => edit(entry.drawing)}>Open copy</button>
                <button
                  disabled={busy}
                  onClick={() => {
                    const name = window
                      .prompt(
                        'Rename in a new revision. Existing instances keep their version.',
                        d.name,
                      )
                      ?.trim()
                    if (name && name !== d.name)
                      void run(() =>
                        save(
                          publish(
                            catalog.entries,
                            { ...entry.drawing, name },
                            entry.category,
                            d.id,
                          ),
                        ),
                      )
                  }}
                >
                  Rename
                </button>
                <button
                  onClick={() =>
                    downloadJson(
                      d.name + '-v' + d.version + '.bundle.json',
                      bundle(catalog.entries, d),
                    )
                  }
                >
                  Export bundle
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm('Delete ' + d.name + ' v' + d.version + ' from this device?')
                    )
                      void run(() => remove(entry))
                  }}
                >
                  Delete
                </button>
              </>
            )}
          </div>
        </article>
      ))}
    </section>
  )
}
