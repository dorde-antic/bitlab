import { useEffect, useRef } from 'react'
import { hex } from './isa'
import type { DebugSession } from './debugger'

export function Inspector({
  session,
  toggle,
}: {
  session: DebugSession
  toggle: (address: number) => void
}) {
  const { lines, machine, points } = session
  const { pc, ir, flags, registers, memory } = machine
  const row = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const el = row.current
    const box = el?.parentElement
    if (
      el &&
      box &&
      (el.offsetTop < box.scrollTop ||
        el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight)
    )
      box.scrollTop = Math.max(0, el.offsetTop - box.clientHeight / 2)
  }, [pc, lines])
  const values = {
    PC: pc,
    IR: ir,
    Z: flags.z,
    C: flags.c,
    ...Object.fromEntries(registers.map((v, i) => ['R' + i, v])),
  }
  return (
    <>
      <section>
        <h2>Program ROM · {lines.length}/256</h2>
        <p>Click a row to toggle a breakpoint.</p>
        <div className="listing">
          {lines.map((l, i) => (
            <button
              key={i}
              ref={i === pc ? row : null}
              aria-current={i === pc ? 'step' : undefined}
              aria-pressed={points.has(i)}
              title={'Source line ' + l.line}
              onClick={() => toggle(i)}
            >
              <span>
                {points.has(i) ? '●' : '○'} {hex(i)}
              </span>
              <span>{hex(l.value, 4)}</span>
              <strong>{l.text}</strong>
            </button>
          ))}
        </div>
        <p>
          PC {hex(pc)} · {session.instruction}
        </p>
      </section>
      <section>
        <h2>Processor state</h2>
        <div className="cpu-values">
          {Object.entries(values).map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <output aria-label={k}>
                {hex(v, k === 'IR' ? 4 : k === 'C' || k === 'Z' ? 1 : 2)}
              </output>
            </div>
          ))}
        </div>
        <h2>Data RAM · hex</h2>
        {memory ? (
          <div className="cpu-values">
            {memory.map((v, i) => (
              <div key={i}>
                <small>[{hex(i)}]</small>
                <output aria-label={'RAM ' + i} data-set={!!v}>
                  {hex(v)}
                </output>
              </div>
            ))}
          </div>
        ) : (
          <p>No RAM16 bank found.</p>
        )}
      </section>
    </>
  )
}
