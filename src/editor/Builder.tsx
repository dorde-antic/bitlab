import { useEffect, useRef, useState } from 'react'
import { definitionKey, type ComponentRegistry } from '../engine/registry'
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
  type Drawing,
  type Part,
  type Point,
} from './document'
import { edit, start } from './history'
import { Monitor } from './runtime'
import { sample } from './samples'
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
  registry: ComponentRegistry
  store: CircuitStore
  active: boolean
}
export function Builder({ registry, store, active }: Props) {
  const [monitor] = useState(() => new Monitor(registry))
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
    if (d.ports.every((p) => p.width === 1))
      palette.set(definitionKey(d), { id: d.id, version: d.version })
  const node = doc.nodes.find((n) => n.id === selected)
  const branch = selected && typeof selected !== 'string' ? selected : null

  useEffect(() => {
    store
      .list()
      .then(list)
      .catch(() => tell('Local storage unavailable. Export JSON to keep your work.'))
  }, [store])
  function select(s: Selection) {
    setSelected(s)
    setPending(null)
    tell('')
  }
  function change(next: Drawing | 'undo' | 'redo', selection: Selection = null) {
    const h = edit(history, next)
    setHistory(h)
    show(monitor.read(h.current))
    select(selection)
  }
  function replace(next: Drawing) {
    change(next)
    frame((n) => n + 1)
  }
  function add(part: Part, point?: Point) {
    if (doc.nodes.length >= 500) {
      tell('This canvas supports 500 parts.')
      return
    }
    const at = point ?? availablePoint(doc, insertRef.current())
    const next = place(doc, part, at, registry)
    change(next, next.nodes.at(-1)!.id)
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
    if (node) add(node.part, availablePoint(doc, offset(doc.positions[node.id]!, 0, 130)))
  }
  useEffect(() => {
    if (!active) return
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
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = doc.name + '.bitlab.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      tell(explain(error))
    }
  }
  const status = reading.error ?? (doc.nodes.length ? 'Simulation live' : 'Empty circuit')
  return (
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
            else if (key) replace(sample(registry, key === 'full'))
          }}
        >
          <option value="">Open…</option>
          <optgroup label="Examples">
            <option value="half">Half adder</option>
            <option value="full">Full adder</option>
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
        <button onClick={download}>Export JSON</button>
        <span className="run" data-error={!!reading.error} role="status">
          {status}
        </span>
      </div>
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
              const name = typeof part === 'string' ? pads[part] : d!.name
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
  )
}
