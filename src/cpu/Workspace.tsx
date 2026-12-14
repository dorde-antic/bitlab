import { useEffect, useReducer, useState } from 'react'
import { definitionKey, type ComponentRegistry } from '../engine/registry'
import type { ComponentDefinition } from '../engine/model'
import { CircuitView } from '../learn/CircuitView'
import { hex, isa, programs } from './isa'
import { cpuRef } from './processor'
import { DebugSession, processors } from './debugger'
import { Inspector } from './Inspector'
import './workspace.css'

interface Props {
  registry: ComponentRegistry
  active: boolean
  open: (target: ComponentDefinition) => void
}
export function Workspace({ registry, active, open }: Props) {
  const targets = processors(registry)
  const [session, setSession] = useState(() => new DebugSession(registry))
  const { machine } = session
  const [source, edit] = useState(session.source)
  const [raw, mode] = useState(false)
  const [speed, rate] = useState(4)
  const [error, warn] = useState('')
  const [inspect, show] = useState(false)
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  const targetKey = definitionKey(machine.definition)
  const dirty = session.source !== source || session.raw !== raw
  const example = programs.find((p) => p.source === source && !raw)
  const missing = !targets.some((t) => definitionKey(t) === targetKey)
  function act(fn: () => void) {
    try {
      fn()
      warn('')
    } catch (e) {
      session.pause()
      warn(e instanceof Error ? e.message : String(e))
    }
    refresh()
  }
  function install(text: string, isHex: boolean, target = machine.definition) {
    act(() => {
      const next = new DebugSession(registry, text, isHex, target)
      setSession(next)
      edit(text)
      mode(isHex)
    })
  }
  useEffect(() => {
    if (!active && session.running) {
      session.pause()
      refresh()
      return
    }
    if (!session.running) return
    const timer = window.setTimeout(() => act(() => session.advance()), 1000 / speed)
    return () => window.clearTimeout(timer)
  })
  const locked = dirty || session.running || machine.halted
  return (
    <section className="cpu" hidden={!active}>
      <div className="cpu-head">
        <h1>CPU Workspace</h1>
        <select
          aria-label="Processor"
          value={targetKey}
          disabled={session.running}
          onChange={(e) => {
            const target = targets.find((t) => definitionKey(t) === e.target.value)
            if (target) install(source, raw, target)
          }}
        >
          {missing && (
            <option value={targetKey} disabled>
              Removed · loaded snapshot
            </option>
          )}
          {targets.map((t) => (
            <option key={definitionKey(t)} value={definitionKey(t)}>
              {t.name} · v{t.version}
            </option>
          ))}
        </select>
        <button
          onClick={() => open(registry.resolve(cpuRef).definition)}
          disabled={session.running}
        >
          Edit reference in Builder
        </button>
        <button aria-expanded={inspect} onClick={() => show(!inspect)}>
          Inspect circuit
        </button>
      </div>
      <div className="cpu-controls">
        <button
          className="primary"
          disabled={dirty || machine.halted}
          onClick={() => act(() => (session.running ? session.pause() : session.start()))}
        >
          {session.running ? 'Pause' : 'Run'}
        </button>
        <button disabled={locked} onClick={() => act(() => session.step())}>
          Step instruction
        </button>
        <button disabled={locked} onClick={() => act(() => session.step(true))}>
          Clock cycle
        </button>
        <button onClick={() => act(() => session.reset())}>Reset</button>
        <select
          aria-label="Instructions per second"
          value={speed}
          onChange={(e) => rate(Number(e.target.value))}
        >
          {[1, 4, 10, 25].map((n) => (
            <option key={n} value={n}>
              {n} instr/s
            </option>
          ))}
        </select>
        <span role="status">
          {dirty ? 'Load edits to run' : session.status} · Cycle {machine.cycles} ·{' '}
          {machine.executing ? 'Execute' : 'Fetch'}
        </span>
      </div>
      {error && <p role="alert">{error}</p>}
      {inspect && (
        <div className="cpu-inspect">
          <CircuitView
            key={targetKey}
            registry={machine.resolver}
            definition={machine.definition}
            state={machine.state}
          />
        </div>
      )}
      <div className="cpu-grid">
        <section>
          <div className="cpu-head">
            <h2>Program</h2>
            <select
              aria-label="Example program"
              disabled={session.running}
              value=""
              onChange={(e) => {
                const p = programs[Number(e.target.value)]
                if (p && (!dirty || window.confirm('Replace your edited source?')))
                  install(p.source, false)
              }}
            >
              <option value="" disabled>
                Examples…
              </option>
              {programs.map((p, i) => (
                <option key={p.title} value={i}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>
          <label>
            Format{' '}
            <select
              aria-label="Program format"
              disabled={session.running}
              value={raw ? 'hex' : 'asm'}
              onChange={(e) => {
                const isHex = e.target.value === 'hex'
                mode(isHex)
                warn('')
                if (
                  isHex === session.raw &&
                  source === (raw ? session.hexSource : session.lines.map((l) => l.text).join('\n'))
                )
                  edit(session.source)
                else if (!dirty)
                  edit(isHex ? session.hexSource : session.lines.map((l) => l.text).join('\n'))
              }}
            >
              <option value="asm">Assembly</option>
              <option value="hex">Hex words</option>
            </select>
          </label>
          <textarea
            disabled={session.running}
            aria-label="Program source"
            spellCheck={false}
            value={source}
            onChange={(e) => {
              edit(e.target.value)
              warn('')
            }}
          />
          <button
            className="primary"
            disabled={session.running || missing}
            onClick={() => install(source, raw)}
          >
            {raw ? 'Load machine code' : 'Assemble & load'}
          </button>
          <p>
            {example?.expect ??
              (raw
                ? 'Enter four hex digits per word.'
                : 'One instruction per line. Labels end in a colon. Use ; for comments.')}
          </p>
        </section>
        <Inspector session={session} toggle={(i) => act(() => session.toggle(i))} />
      </div>
      <details>
        <summary>Instruction set and controls</summary>
        <p>
          Registers R0–R3 · immediate 0–255 · RAM 0–15 · branch to a label or word address.
          Arithmetic wraps to eight bits. CMP sets flags without writing. C means carry on ADD and
          no borrow on SUB or CMP.
        </p>
        <div className="opcodes">
          {isa.map((op, i) => (
            <code key={op.name}>
              {hex(i, 1)} · {op.name} {op.args.join(', ')}
            </code>
          ))}
        </div>
        <p>
          Clock cycle advances one phase. Step finishes one instruction. Breakpoints pause before
          fetch. Loading clears breakpoints. Reset preserves them. Program edits last until reload.
        </p>
      </details>
    </section>
  )
}
