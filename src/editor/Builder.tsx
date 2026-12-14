import { Workspace } from '../cpu/Workspace'
import { expand } from './expand'
import { Panel } from '../challenges/Panel'
import { challengeStore } from '../storage/challenges'
import { LibraryPanel, PublishForm } from '../library/LibraryPanel'
import { library, removeRevision, type Library } from '../library/catalog'
import { upgrade } from '../library/definitions'
import { widths } from '../components/buses'
import { CircuitView } from '../learn/CircuitView'
import { downloadJson } from '../storage/download'
import { useEffect, useMemo, useRef, useState } from 'react'
import { definitionKey } from '../engine/registry'
import type { Connection } from '../engine/model'
import type { CircuitStore } from '../storage/circuits'
import { isGate } from '../components/gates'
import { SymbolIcon } from '../learn/Diagram'
import { Board, type Selection } from './Board'
import {
  connect,
  disconnect,
  empty,
  move,
  offset,
  pads,
  pinKey,
  place,
  removeNode,
  resetInputs,
  resize,
  component,
  type Drawing,
  type Part,
  type Point,
} from './document'
import { edit, start } from './history'
import { Monitor } from './runtime'
import { Timing } from './Timing'
import { sample, timingSample } from './samples'
import { decodeDrawing, encodeDrawing } from './codec'
import './editor.css'

function availablePoint(doc: Drawing, start: Point) {
  let p = start
  for (
    let i = 1;
    doc.nodes.some((n) => {
      const q = doc.positions[n.id]!
      return Math.abs(q.x - p.x) < 175 && Math.abs(q.y - p.y) < 105
    });
    i++
  ) {
    const radius = Math.ceil(i / 8),
      angle = (i * Math.PI) / 4
    p = offset(
      start,
      Math.round(Math.cos(angle) * radius) * 210,
      Math.round(Math.sin(angle) * radius) * 145,
    )
  }
  return p
}
const explain = (error: unknown) => (error instanceof Error ? error.message : String(error))
interface Props {
  catalog: Library
  saveLibrary: (next: Library) => Promise<void>
  libraryOpen: boolean
  cpuOpen?: boolean
  challengesOpen?: boolean
  goToBuilder: () => void
  store: CircuitStore
  active: boolean
}
export function Builder({
  cpuOpen = false,
  challengesOpen,
  catalog,
  saveLibrary,
  libraryOpen,
  goToBuilder,
  store,
  active,
}: Props) {
  const { registry } = catalog
  const [visitedCpu, visit] = useState(cpuOpen)
  useEffect(() => {
    if (cpuOpen) visit(true)
  }, [cpuOpen])
  const [checks] = useState(() => challengeStore(() => window.localStorage))
  const [publishing, publish] = useState(false)
  const [inspect, inspectPart] = useState(false)
  const monitor = useMemo(() => new Monitor(registry), [registry])
  const [history, setHistory] = useState(() => start(sample(registry)))
  const doc = history.current
  const [reading, show] = useState(() => monitor.read(doc))
  const [selected, setSelected] = useState<Selection>(null)
  const [pending, setPending] = useState<Connection | null>(null)
  const [notice, tell] = useState('')
  const [revision, frame] = useState(0)
  const insertRef = useRef(() => ({ x: 0, y: 0 }))
  const file = useRef<HTMLInputElement>(null)
  const [names, list] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [saved, remember] = useState<Drawing | null>(null)
  const [query, search] = useState('')
  const palette = new Map<string, Part>()
  for (const key of Object.keys(pads) as (keyof typeof pads)[]) palette.set(key, key)
  for (const d of registry.list())
    if (!d.id.startsWith('FIXED')) palette.set(definitionKey(d), { id: d.id, version: d.version })
  const node = doc.nodes.find((n) => n.id === selected)
  const definition = node && component(node, registry)
  const child = node && reading.state?.children.get(node.id)
  const newer =
    definition &&
    registry.list().filter((d) => d.id === definition.id && d.version > definition.version)
  const branch = selected && typeof selected !== 'string' ? selected : null

  useEffect(() => {
    store
      .list()
      .then(list)
      .catch(() => tell('Local storage unavailable. Export JSON to keep your work.'))
  }, [store])
  function select(s: Selection) {
    if (s !== selected) inspectPart(false)
    setSelected(s)
    setPending(null)
    tell('')
  }
  function change(next: Drawing | 'undo' | 'redo', selection: Selection = null) {
    const h = edit(history, next)
    setHistory(h)
    show(monitor.read(h.current, typeof next === 'string' && h.current.switches !== doc.switches))
    select(selection)
  }
  function replace(next: Drawing) {
    change(next)
    frame((n) => n + 1)
  }
  function add(part: Part, point?: Point, width?: number) {
    if (doc.nodes.length >= 500) {
      tell('This canvas supports 500 parts.')
      return
    }
    const at = point ?? availablePoint(doc, insertRef.current())
    const next = place(doc, part, at, registry)
    const id = next.nodes.at(-1)!.id
    change(width ? resize(next, id, width) : next, id)
  }
  function wire(p: Connection) {
    select(null)
    if (!pending) {
      setPending(p)
      return
    }
    if (pinKey(p) === pinKey(pending)) return
    try {
      change(connect(doc, pending, p, registry))
    } catch (error) {
      tell(explain(error))
    }
  }
  function remove() {
    if (node) change(removeNode(doc, node.id))
    else if (branch) change(disconnect(doc, branch))
  }
  function duplicate() {
    if (node)
      add(node.part, availablePoint(doc, offset(doc.positions[node.id]!, 0, 130)), node.width)
  }
  useEffect(() => {
    if (!active || publishing) return
    function key(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('input,select,textarea,[contenteditable]')
      )
        return
      const command = e.metaKey || e.ctrlKey
      const k = e.key.toLowerCase()
      if (k === 'escape') select(null)
      else if (command && k === 'z') change(e.shiftKey ? 'redo' : 'undo')
      else if (command && k === 'y') change('redo')
      else if (command && k === 'd' && node) duplicate()
      else if (k === 'delete' || k === 'backspace') remove()
      else if (node && k.startsWith('arrow')) {
        const d = e.shiftKey ? 50 : 10
        change(
          move(
            doc,
            node.id,
            offset(
              doc.positions[node.id]!,
              k === 'arrowright' ? d : k === 'arrowleft' ? -d : 0,
              k === 'arrowdown' ? d : k === 'arrowup' ? -d : 0,
            ),
          ),
          node.id,
        )
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  async function save() {
    if (!doc.name.trim()) {
      tell('Name this circuit before saving.')
      return
    }
    setBusy(true)
    try {
      const existing = await store.list()
      if (
        existing.includes(doc.name) &&
        !window.confirm('Replace the saved circuit “' + doc.name + '”?')
      )
        return
      const json = encodeDrawing(doc)
      decodeDrawing(json, registry)
      await store.save(doc.name, json)
      remember(doc)
      list(await store.list())
      tell('Saved on this device.')
    } catch (error) {
      tell('Save failed. ' + explain(error))
    } finally {
      setBusy(false)
    }
  }
  async function load(text: Promise<string>, local: boolean) {
    setBusy(true)
    try {
      const next = decodeDrawing(await text, registry)
      replace(next)
      if (local) remember(next)
      tell(local ? 'Opened saved circuit.' : 'Imported circuit.')
    } catch (error) {
      tell('Open failed. ' + explain(error))
    } finally {
      setBusy(false)
    }
  }
  function download() {
    try {
      const text = encodeDrawing(doc)
      decodeDrawing(text, registry)
      downloadJson(doc.name + '.bitlab.json', text)
    } catch (error) {
      tell(explain(error))
    }
  }
  const status = reading.error ?? (doc.nodes.length ? 'Simulation live' : 'Empty circuit')
  return (
    <>
      {(cpuOpen || visitedCpu) && (
        <Workspace
          active={cpuOpen}
          registry={registry}
          open={(target) => {
            search('')
            publish(false)
            replace(expand(target, registry))
            goToBuilder()
          }}
        />
      )}
      {libraryOpen && (
        <LibraryPanel
          catalog={catalog}
          save={saveLibrary}
          insert={(d) => {
            add({ id: d.id, version: d.version })
            frame((n) => n + 1)
            goToBuilder()
          }}
          edit={(drawing) => {
            replace(drawing)
            goToBuilder()
          }}
          remove={async (entry) => {
            const drawings = await Promise.all(
              (await store.list()).map(async (name) =>
                decodeDrawing(await store.load(name), registry),
              ),
            )
            const remaining = removeRevision(catalog.entries, entry, [doc, ...drawings])
            const used = (d: Drawing) =>
              d.nodes.some(
                (n) => typeof n.part !== 'string' && definitionKey(n.part) === definitionKey(entry),
              )
            const clear = [...history.past, ...history.future].some(used)
            if (
              clear &&
              !window.confirm('This version appears in undo history. Clear history and delete?')
            )
              throw new Error('Deletion cancelled.')
            await saveLibrary(library(remaining))
            if (clear) setHistory(start(doc))
          }}
        />
      )}
      <div className="builder" hidden={!active}>
        <div className="filebar">
          <input
            aria-label="Circuit name"
            maxLength={80}
            key={revision + '-' + doc.name}
            defaultValue={doc.name}
            onBlur={(e) => {
              const name = e.target.value.trim() || doc.name
              if (name !== doc.name) change({ ...doc, name })
              e.target.value = name
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
          <button onClick={() => replace(empty())}>New</button>
          <select
            aria-label="Open circuit"
            value=""
            disabled={busy}
            onChange={(e) => {
              const key = e.target.value
              if (key.startsWith('local:')) void load(store.load(key.slice(6)), true)
              else if (key.startsWith('timing:')) replace(timingSample(registry, key.slice(7)))
              else if (key) replace(sample(registry, key === 'full'))
            }}
          >
            <option value="">Open…</option>
            <optgroup label="Examples">
              <option value="half">Half adder</option>
              <option value="full">Full adder</option>
              {['COUNT4', 'SHIFT4', 'REG4', 'PARITY'].map((id) => (
                <option key={id} value={'timing:' + id}>
                  {registry.resolve({ id, version: 1 }).definition.name}
                </option>
              ))}
            </optgroup>
            {names.length > 0 && (
              <optgroup label="Saved locally">
                {names.map((name) => (
                  <option key={name} value={'local:' + name}>
                    {name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <button onClick={save} disabled={busy || saved === doc} className="save">
            {saved === doc ? 'Saved' : 'Save'}
          </button>
          <button disabled={busy} onClick={() => file.current?.click()}>
            Import
          </button>
          <input
            hidden
            ref={file}
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f && f.size <= 2000000) void load(f.text(), false)
              else if (f) tell('Choose a JSON file under 2 MB.')
              e.target.value = ''
            }}
          />
          <button onClick={() => publish(!publishing)}>Save as Component</button>
          <button onClick={download}>Export JSON</button>
          <span className="run" data-error={!!reading.error} role="status">
            {status}
          </span>
        </div>
        {challengesOpen && (
          <Panel
            entries={catalog.entries}
            doc={doc}
            registry={registry}
            store={checks}
            replace={(d) => {
              publish(false)
              search('')
              replace(d)
            }}
            publish={() => publish(true)}
          />
        )}
        {publishing && (
          <PublishForm
            key={revision}
            catalog={catalog}
            doc={doc}
            save={async (next) => {
              await saveLibrary(next)
              tell('Saved to Component Library.')
            }}
            cancel={() => publish(false)}
          />
        )}
        {inspect && definition && child && (
          <section className="inspect">
            <CircuitView
              key={definitionKey(definition)}
              registry={registry}
              definition={definition}
              state={child}
            />
          </section>
        )}
        <Timing
          key={revision}
          active={active && !publishing && !busy}
          doc={doc}
          reading={reading}
          apply={(next, restart) => {
            setHistory({ ...history, current: next, future: [] })
            show(monitor.read(next, restart))
          }}
        />
        <div className="workbench">
          <aside>
            <div className="palette-title">Components</div>
            <input
              type="search"
              aria-label="Filter palette"
              placeholder="Filter…"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <div className="parts">
              {[...palette].map(([key, part]) => {
                const d = typeof part === 'string' ? null : registry.resolve(part).definition
                const name =
                  typeof part === 'string'
                    ? pads[part]
                    : d!.name + (part.id.startsWith('custom:') ? ' v' + part.version : '')
                if (!name.toLowerCase().includes(query.trim().toLowerCase())) return null
                return (
                  <button
                    draggable
                    key={key}
                    aria-label={'Add ' + name}
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', key)}
                    onClick={() => add(part)}
                  >
                    {d && isGate(d) ? (
                      <SymbolIcon gate={d} />
                    ) : (
                      <span aria-hidden="true">
                        {part === 'switch'
                          ? '◉'
                          : part === 'probe'
                            ? '◎'
                            : part === 'one'
                              ? '1'
                              : part === 'zero'
                                ? '0'
                                : '▣'}
                      </span>
                    )}
                    {name}
                  </button>
                )
              })}
            </div>
          </aside>
          <div className="desk">
            <div className="tools">
              <button
                title="Undo (⌘/Ctrl Z)"
                disabled={!history.past.length}
                onClick={() => change('undo')}
              >
                ↶ Undo
              </button>
              <button
                title="Redo (⌘/Ctrl Shift Z)"
                disabled={!history.future.length}
                onClick={() => change('redo')}
              >
                ↷ Redo
              </button>
              <button disabled={!node} onClick={duplicate}>
                Duplicate
              </button>
              <button disabled={!selected} onClick={remove}>
                {branch ? 'Disconnect' : 'Delete'}
              </button>
              <button onClick={() => change(resetInputs(doc))}>Reset inputs</button>
              {node && (node.part === 'switch' || node.part === 'probe') && (
                <select
                  aria-label="Port width"
                  value={node.width ?? 1}
                  onChange={(e) => {
                    try {
                      change(resize(doc, node.id, Number(e.target.value)), node.id)
                    } catch (err) {
                      tell(explain(err))
                    }
                  }}
                >
                  {widths.map((w) => (
                    <option key={w} value={w}>
                      {w} bit{w === 1 ? '' : 's'}
                    </option>
                  ))}
                </select>
              )}
              {node && definition && (
                <>
                  <button disabled={!child} onClick={() => inspectPart(!inspect)}>
                    {inspect ? 'Close' : 'Inspect'} {definition.name} v{definition.version}
                  </button>
                  {!!newer?.length && (
                    <select
                      aria-label="Upgrade instance"
                      value=""
                      onChange={(e) => {
                        const next = newer.find((d) => definitionKey(d) === e.target.value)
                        if (next)
                          try {
                            change(upgrade(doc, node.id, next, registry), node.id)
                          } catch (err) {
                            tell(explain(err))
                          }
                      }}
                    >
                      <option value="">Upgrade…</option>
                      {newer.map((d) => (
                        <option key={d.version} value={definitionKey(d)}>
                          {d.name} v{d.version}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              )}
              {node && (
                <input
                  key={node.id + node.label}
                  defaultValue={node.label}
                  aria-label="Part label"
                  maxLength={32}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                  onBlur={(e) => {
                    const label = e.target.value.trim() || node.label
                    if (label !== node.label)
                      change(
                        {
                          ...doc,
                          nodes: doc.nodes.map((n) => (n === node ? { ...node, label } : n)),
                        },
                        node.id,
                      )
                  }}
                />
              )}
            </div>
            <Board
              key={revision}
              {...{ doc, registry, selected, select, pending, wire, add, palette, insertRef }}
              state={reading.state}
              change={(d) => change(d, selected)}
            />
            <div className="editor-status" aria-live="polite">
              <span>
                {notice ||
                  (pending
                    ? 'Choose the other port · Esc to cancel'
                    : branch
                      ? 'Wire selected · Delete to disconnect'
                      : node
                        ? 'Drag or use arrow keys to move · Edit the label above'
                        : 'Click two ports to wire · Drag the grid to pan · Scroll to zoom')}
              </span>
              <small>
                {doc.nodes.length} parts · {doc.nets.length} nets
              </small>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
