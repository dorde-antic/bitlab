import { binary, word } from '../components/buses'
import { useMemo, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { isGate } from '../components/gates'
import { SymbolIcon } from '../learn/Diagram'
import type { Connection, SimulationState } from '../engine/model'
import type { ComponentRegistry } from '../engine/registry'
import {
  move,
  offset,
  owner,
  pinKey,
  toggle,
  type Drawing,
  type Point,
  type Part,
} from './document'
import { scene, fit, zoom, local, type Camera } from './geometry'
import { signal } from './runtime'

export type Selection = string | Connection | null
interface Props {
  doc: Drawing
  state: SimulationState | undefined
  registry: ComponentRegistry
  selected: Selection
  select: (s: Selection) => void
  pending: Connection | null
  wire: (p: Connection) => void
  change: (next: Drawing) => void
  add: (part: Part, point: Point) => void
  palette: Map<string, Part>
  insertRef: { current: () => Point }
}
type Drag = { start: Point; camera: Camera; id?: string }

export function Board({
  doc,
  state,
  registry,
  selected,
  select,
  pending,
  wire,
  change,
  add,
  palette,
  insertRef,
}: Props) {
  const board = useRef<HTMLDivElement>(null)
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, scale: 1 })
  const drag = useRef<Drag | null>(null)
  const [preview, setPreview] = useState<{ id: string; point: Point } | null>(null)
  const [cursor, setCursor] = useState<Point | null>(null)
  const nodes = useMemo(() => new Map(doc.nodes.map((n) => [n.id, n])), [doc.nodes])
  const describe = (p: Connection) =>
    (nodes.get(owner(p))?.label ?? owner(p)) + (p.instanceId === null ? '' : '.' + p.portId)
  const { blocks, wires, at } = useMemo(
    () => scene(preview ? move(doc, preview.id, preview.point) : doc, registry),
    [doc.nodes, doc.positions, doc.nets, preview, registry],
  )
  const center = () => ({ x: board.current!.clientWidth / 2, y: board.current!.clientHeight / 2 })
  const point = (e: { clientX: number; clientY: number }) => {
    const bounds = board.current!.getBoundingClientRect()
    return { x: e.clientX - bounds.left, y: e.clientY - bounds.top }
  }
  function frame() {
    const el = board.current!
    setCamera(fit(blocks, el.clientWidth, el.clientHeight))
  }
  const lastWidth = useRef(0)
  useLayoutEffect(() => {
    const el = board.current!
    function fitWidth() {
      if (el.clientWidth && el.clientWidth !== lastWidth.current) {
        lastWidth.current = el.clientWidth
        frame()
      }
    }
    fitWidth()
    const observer = new ResizeObserver(fitWidth)
    observer.observe(el)
    return () => observer.disconnect()
  }, [doc.nodes, doc.positions])
  useLayoutEffect(() => {
    insertRef.current = () => offset(local(center(), camera), -70, -40)
    const el = board.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      const pivot = point(e)
      setCamera((c) => zoom(c, Math.exp(-e.deltaY * 0.0015), pivot))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [camera, insertRef])
  function begin(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !e.isPrimary) return
    const target = e.target as Element
    if (target.closest('button,[data-wire]')) return
    const id = target.closest<HTMLElement>('[data-node]')?.dataset.node
    select(id ?? null)
    drag.current = { start: point(e), camera, ...(id ? { id } : {}) }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function track(e: PointerEvent) {
    const p = point(e)
    if (pending) setCursor(local(p, camera))
    const d = drag.current
    if (!d) return
    const dx = p.x - d.start.x,
      dy = p.y - d.start.y
    if (d.id)
      setPreview({
        id: d.id,
        point: offset(doc.positions[d.id]!, dx / d.camera.scale, dy / d.camera.scale),
      })
    else setCamera({ ...d.camera, x: d.camera.x + dx, y: d.camera.y + dy })
  }
  function end(commit: boolean) {
    if (commit && preview && doc.positions[preview.id]) change(move(doc, preview.id, preview.point))
    drag.current = null
    setPreview(null)
  }
  const value = (p: Connection) => {
    const node = nodes.get(owner(p))
    if (node?.part === 'switch') return binary(word(doc.switches[node.id]!, node.width ?? 1))
    if (node?.part === 'one') return '1'
    if (node?.part === 'zero') return '0'
    const bits = signal(state, p)
    return bits && binary(bits)
  }
  const active = pending && doc.positions[owner(pending)] ? at(pending) : undefined
  return (
    <div className="board-wrap">
      <span hidden id="canvas-help">
        Arrow keys pan the canvas. Tab to a part or wire and press Enter to select it. Activate two
        ports to connect. Escape cancels.
      </span>
      <div
        className="board"
        ref={board}
        role="region"
        aria-label="Circuit canvas"
        aria-describedby="canvas-help"
        onFocus={(e) => {
          if (e.target === e.currentTarget || !e.target.matches(':focus-visible')) return
          const box = e.currentTarget.getBoundingClientRect()
          const target = e.target.getBoundingClientRect()
          if (
            target.left < box.left + 6 ||
            target.right > box.right - 6 ||
            target.top < box.top + 6 ||
            target.bottom > box.bottom - 48
          )
            setCamera((c) => ({
              ...c,
              x: c.x + box.left + box.width / 2 - target.left - target.width / 2,
              y: c.y + box.top + box.height / 2 - target.top - target.height / 2,
            }))
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget || !e.key.startsWith('Arrow')) return
          e.preventDefault()
          e.stopPropagation()
          setCamera({
            ...camera,
            x: camera.x + (e.key === 'ArrowLeft' ? 60 : e.key === 'ArrowRight' ? -60 : 0),
            y: camera.y + (e.key === 'ArrowUp' ? 60 : e.key === 'ArrowDown' ? -60 : 0),
          })
        }}
        tabIndex={0}
        style={{
          backgroundSize: 20 * camera.scale + 'px ' + 20 * camera.scale + 'px',
          backgroundPosition: camera.x + 'px ' + camera.y + 'px',
        }}
        onPointerDown={begin}
        onPointerMove={track}
        onPointerUp={() => end(true)}
        onPointerCancel={() => end(false)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          const part = palette.get(e.dataTransfer.getData('text/plain'))
          if (part) add(part, offset(local(point(e), camera), -70, -35))
        }}
      >
        {!blocks.length && (
          <div className="empty-board">Drag a part here or choose one from the palette.</div>
        )}
        <div
          className="world"
          style={{ transform: `translate(${camera.x}px,${camera.y}px) scale(${camera.scale})` }}
        >
          <svg className="wires" width="1" height="1" overflow="visible">
            {wires.map(({ sink, driver, path, junction }) => {
              const bits = value(driver)
              const label =
                'Wire from ' +
                describe(driver) +
                ' to ' +
                describe(sink) +
                ', ' +
                (bits ?? 'unresolved')
              const chosen =
                selected && typeof selected !== 'string' && pinKey(selected) === pinKey(sink)
              return (
                <g
                  key={pinKey(sink)}
                  data-wire=""
                  role="button"
                  tabIndex={0}
                  aria-label={label}
                  aria-pressed={!!chosen}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      select(sink)
                    }
                  }}
                  className={chosen ? 'chosen' : ''}
                  data-value={bits?.includes('1') ? '1' : '0'}
                  onFocus={(e) => {
                    e.stopPropagation()
                    if (!e.currentTarget.matches(':focus-visible')) return
                    const end = at(sink)
                    const x = camera.x + end.x * camera.scale
                    const y = camera.y + end.y * camera.scale
                    const mid = center()
                    if (x < 24 || x > 2 * mid.x - 24 || y < 24 || y > 2 * mid.y - 48)
                      setCamera({ ...camera, x: camera.x + mid.x - x, y: camera.y + mid.y - y })
                  }}
                  onClick={() => select(sink)}
                >
                  <title>{label} · Select to disconnect</title>
                  <path d={path} stroke="transparent" strokeWidth="15" pointerEvents="stroke" />
                  <path d={path} stroke="currentColor" strokeWidth={chosen ? 4 : 2.5} />
                  {junction && (
                    <circle {...{ cx: junction.x, cy: junction.y }} r="4" fill="currentColor" />
                  )}
                </g>
              )
            })}
            {active && cursor && (
              <path
                d={`M${active.x} ${active.y}L${cursor.x} ${cursor.y}`}
                stroke="var(--green)"
                strokeDasharray="5 5"
                strokeWidth="2"
                pointerEvents="none"
              />
            )}
          </svg>
          {blocks.map(({ node, x, y, width, height, definition, pins }) => {
            const bit = value(pins[0]!.point)
            return (
              <div
                key={node.id}
                data-node={node.id}
                className={
                  'part ' +
                  (selected === node.id ? 'selected ' : '') +
                  (definition ? 'logic' : 'terminal-part')
                }
                style={{ left: x, top: y, width, height }}
                tabIndex={0}
                role="group"
                aria-label={node.label}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault()
                    select(node.id)
                  }
                }}
              >
                {definition ? (
                  <div className="part-name">
                    {isGate(definition) && <SymbolIcon gate={definition} />}
                    <strong title={definition.name}>{node.label}</strong>
                  </div>
                ) : (
                  <>
                    <span>
                      <small>
                        {node.part === 'probe'
                          ? 'Output'
                          : node.part === 'switch'
                            ? 'Switch'
                            : 'Fixed'}
                        {(node.width ?? 1) > 1 ? ' ×' + node.width : ''}
                      </small>
                      <strong>{node.label}</strong>
                    </span>
                    {node.part === 'switch' && bit && bit.length > 1 ? (
                      <div className="bit-bank">
                        {[...bit].map((b, i) => {
                          const index = bit.length - i - 1
                          return (
                            <button
                              key={index}
                              aria-label={'Toggle ' + node.label + ' bit ' + index}
                              aria-pressed={b === '1'}
                              onClick={() => change(toggle(doc, node.id, index))}
                            >
                              {b}
                            </button>
                          )
                        })}
                      </div>
                    ) : node.part === 'switch' ? (
                      <button
                        className="flip"
                        aria-label={'Toggle ' + node.label}
                        aria-pressed={bit === '1'}
                        onClick={() => change(toggle(doc, node.id))}
                      >
                        {bit}
                      </button>
                    ) : (
                      <output
                        data-value={bit?.includes('1') ? '1' : '0'}
                        aria-label={node.label + ' value'}
                      >
                        {bit ?? '–'}
                      </output>
                    )}
                  </>
                )}
                {pins.map(({ port, point: pin, source, top }) => {
                  const v = value(pin)
                  return (
                    <button
                      key={port.id}
                      className={'socket ' + (source ? 'source' : 'sink')}
                      style={{ top }}
                      data-value={v?.includes('1') ? '1' : '0'}
                      title={port.id + ' · ' + port.width + ' bit(s)'}
                      aria-pressed={pending !== null && pinKey(pending) === pinKey(pin)}
                      aria-label={[
                        node.label,
                        port.direction,
                        definition ? port.id : '',
                        v ?? 'unresolved',
                      ].join(' ')}
                      onClick={() => {
                        setCursor(null)
                        wire(pin)
                      }}
                    >
                      <i />
                      {definition && (
                        <span>
                          {port.id} <b>{v ?? (port.width > 1 ? '[' + port.width + ']' : '–')}</b>
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
      <div className="zoom">
        <button aria-label="Zoom out" onClick={() => setCamera(zoom(camera, 0.8, center()))}>
          −
        </button>
        <small>{Math.round(camera.scale * 100)}%</small>
        <button aria-label="Zoom in" onClick={() => setCamera(zoom(camera, 1.25, center()))}>
          +
        </button>
        <button onClick={frame}>Fit</button>
      </div>
    </div>
  )
}
