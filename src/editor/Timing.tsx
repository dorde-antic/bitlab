import { useEffect, useRef, useState } from 'react'
import { binary } from '../components/buses'
import { toggle, type Drawing } from './document'
import type { Frame, Reading } from './runtime'

function Waveforms({ doc, frames }: { doc: Drawing; frames: readonly Frame[] }) {
  const rows = doc.nodes.filter((n) => typeof n.part === 'string')
  const last = frames.at(-1)!
  const [cursor, pick] = useState<number>()
  const selected = frames.find((f) => f.tick === cursor) ?? last
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = scroller.current
    if (el && cursor === undefined) el.scrollLeft = el.scrollWidth
  }, [last, cursor])
  const cell = Math.max(42, ...rows.map((n) => 12 + (n.width ?? 1) * 8))
  return (
    <div className="waves" ref={scroller}>
      <table>
        <thead>
          <tr>
            <th>
              <button onClick={() => pick(undefined)}>Live · {last.tick}</button>
            </th>
            {frames.map((f) => (
              <th key={f.tick}>
                <button
                  aria-label={'Inspect tick ' + f.tick}
                  aria-pressed={selected === f}
                  onClick={() => pick(f.tick)}
                >
                  {f.tick}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((n) => (
            <tr key={n.id}>
              <th>
                {n.label} · {binary(selected.signals[n.id]!)}
              </th>
              {frames.map((f, i) => {
                const value = binary(f.signals[n.id]!)
                const prev = frames[i - 1]?.signals[n.id]?.[0]
                const y = value === '1' ? 4 : 22
                return (
                  <td
                    key={f.tick}
                    data-current={selected === f}
                    aria-label={n.label + ' at ' + f.tick + ' = ' + value}
                  >
                    {value.length === 1 ? (
                      <svg width={cell} height="26" aria-hidden="true">
                        <path
                          d={
                            'M1 ' + (prev === undefined ? y : prev ? 4 : 22) + 'V' + y + 'H' + cell
                          }
                          stroke="currentColor"
                          strokeWidth="2"
                          fill="none"
                        />
                      </svg>
                    ) : (
                      <span style={{ minWidth: cell }}>{value}</span>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
interface Props {
  doc: Drawing
  reading: Reading
  active: boolean
  apply: (next: Drawing, restart: boolean) => void
}
export function Timing({ doc, reading, active, apply }: Props) {
  const switches = doc.nodes.filter((n) => n.part === 'switch' && (n.width ?? 1) === 1)
  const [chosen, select] = useState('')
  const clock =
    switches.find((n) => n.id === chosen) ??
    switches.find((n) =>
      doc.nets.some(
        (net) =>
          net.driver.instanceId === null &&
          net.driver.portId === n.id &&
          net.sinks.some((s) => s.portId === 'CLK'),
      ),
    ) ??
    switches.find((n) => /^(clk|clock)$/i.test(n.label)) ??
    switches[0]
  const [hz, speed] = useState(1)
  const [playing, play] = useState(false)
  const [visible, show] = useState(true)
  const disabled = !clock || !reading.state
  function step() {
    if (clock && !disabled) apply(toggle(doc, clock.id), false)
  }
  useEffect(() => {
    if (!active || disabled) {
      play(false)
      return
    }
    if (!playing) return
    const timer = window.setTimeout(step, 500 / hz)
    return () => window.clearTimeout(timer)
  })
  if (!reading.sequential) return null
  return (
    <section className="timing" aria-label="Timing debugger">
      <div className="tools">
        <label>
          Clock{' '}
          <select
            aria-label="Clock source"
            value={clock?.id ?? ''}
            onChange={(e) => {
              play(false)
              select(e.target.value)
            }}
          >
            {!clock && <option value="">Add a 1-bit input</option>}
            {switches.map((n) => (
              <option key={n.id} value={n.id}>
                {n.label}
              </option>
            ))}
          </select>
        </label>
        <button disabled={disabled || playing} onClick={step}>
          Step {clock && doc.switches[clock.id] ? '↓' : '↑'}
        </button>
        <button disabled={disabled} onClick={() => play(!playing)}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <select
          aria-label="Clock frequency"
          value={hz}
          onChange={(e) => speed(Number(e.target.value))}
        >
          {[0.25, 0.5, 1, 2, 4, 8].map((n) => (
            <option key={n} value={n}>
              {n} Hz
            </option>
          ))}
        </select>
        <button
          onClick={() => {
            play(false)
            apply(clock && doc.switches[clock.id] ? toggle(doc, clock.id) : doc, true)
          }}
        >
          Reset simulation
        </button>
        <button aria-expanded={visible} onClick={() => show(!visible)}>
          Waveforms
        </button>
        <small>
          Tick {reading.frames?.at(-1)?.tick} · Rising edge captures · RESET active high
        </small>
      </div>
      {visible && reading.frames?.length ? <Waveforms doc={doc} frames={reading.frames} /> : null}
    </section>
  )
}
