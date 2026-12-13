import { hasStorage } from '../engine/registry'
import { requiresOneHot } from './content/components'
import { oneHot } from './domain/exercises'
import { useState, useLayoutEffect, useRef } from 'react'
import { isGate } from '../components/gates'
import { portsOf, type ComponentDefinition, type Signals } from '../engine/model'
import { definitionKey, type ComponentRegistry } from '../engine/registry'
import { Simulation, truthTable } from '../engine/simulate'
import { Diagram, SymbolIcon } from './Diagram'
import { CircuitView } from './CircuitView'

function openComponent(
  registry: ComponentRegistry,
  definition: ComponentDefinition,
  previous?: Signals,
) {
  const instance = registry.instantiate(definition, 'playground')
  const rows = truthTable(registry, instance)
  const inputs = previous
    ? Object.fromEntries(
        portsOf(definition, 'input').map(({ id }) => [
          id,
          Object.hasOwn(previous, id) ? previous[id]! : ([0] as const),
        ]),
      )
    : rows.at(-1)!.inputs
  const session = new Simulation(registry, instance, inputs)
  return { definition, rows, session, state: session.state }
}

export function Playground({
  registry,
  fixed,
}: {
  registry: ComponentRegistry
  fixed?: ComponentDefinition
}) {
  const catalog = registry
    .list()
    .filter(
      (d) =>
        !hasStorage(registry, d) &&
        portsOf(d, 'input').length > 0 &&
        d.ports.every((p) => p.width === 1) &&
        portsOf(d, 'input').length <= 10,
    )
  const [panel, setPanel] = useState(() => openComponent(registry, fixed ?? catalog[0]!))
  const { definition, rows, session, state } = panel
  const { inputs, outputs } = state
  const scroller = useRef<HTMLDivElement>(null)
  const activeRow = useRef<HTMLTableRowElement>(null)
  useLayoutEffect(() => {
    const box = scroller.current
    const row = activeRow.current
    if (!box || !row) return
    const bounds = box.getBoundingClientRect()
    const active = row.getBoundingClientRect()
    const header = box.querySelector('thead')?.offsetHeight ?? 0
    if (active.top < bounds.top + header || active.bottom > bounds.bottom)
      box.scrollTop += active.top - bounds.top - (box.clientHeight + header - active.height) / 2
  }, [inputs])
  const constrained = requiresOneHot(definition.id)
  const ports = portsOf(definition, 'input')
  const results = portsOf(definition, 'output')
  const update = (patch: Signals) => setPanel({ ...panel, state: session.update(patch) })
  const toggle = (id: string) => update({ [id]: [inputs[id]![0] === 1 ? 0 : 1] })
  return (
    <>
      {!fixed && (
        <>
          <div className="crumb">
            Learn <span>/</span> Digital fundamentals
          </div>
          <h1>Logic playground</h1>
          <p>Select a component and toggle its inputs to explore the output signals.</p>
          {(['primitive', 'composite'] as const).map((kind) => (
            <div
              key={kind}
              role="group"
              aria-label={kind === 'primitive' ? 'Logic gates' : 'Composite circuits'}
              className={kind === 'primitive' ? 'gates' : 'composites'}
            >
              {catalog
                .filter((d) => d.kind === kind)
                .map((item) => (
                  <button
                    key={definitionKey(item)}
                    aria-pressed={definition === item}
                    onClick={() => {
                      if (item !== definition) setPanel(openComponent(registry, item, inputs))
                    }}
                  >
                    {isGate(item) && <SymbolIcon gate={item} />}
                    {item.name}
                  </button>
                ))}
            </div>
          ))}
        </>
      )}
      {constrained && (
        <p role="status" className="notice">
          {oneHot(inputs)
            ? 'One-hot input · valid index'
            : 'Set exactly one input high. Shaded rows show raw outputs outside the one-hot assumption.'}
        </p>
      )}
      <div className="bench">
        <section>
          <div className="heading">
            <h2>
              {definition.name} {definition.kind === 'composite' ? 'circuit' : 'diagram'}
            </h2>
            <button
              className="reset"
              onClick={() => setPanel({ ...panel, state: session.reset() })}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M3 11a9 9 0 1 1 2 7M3 4v7h7" />
              </svg>
              Reset
            </button>
          </div>
          {isGate(definition) ? (
            <Diagram gate={definition} {...{ inputs, outputs, toggle }} />
          ) : (
            <CircuitView
              key={definitionKey(definition)}
              {...{ registry, definition, state, toggle }}
            />
          )}
          <div className="legend">
            <span>0 · Low</span>
            <span>1 · High</span>
          </div>
        </section>
        <section className="table">
          <div className="heading">
            <h2>Truth table</h2>
            <small>{rows.length} rows</small>
          </div>
          <div className="table-scroll" ref={scroller}>
            <table aria-label={definition.name + ' truth table'}>
              <thead>
                <tr>
                  {[...ports, ...results].map((port) => (
                    <th key={port.id} scope="col" data-direction={port.direction}>
                      {port.id.replaceAll('_', ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => {
                  const active = ports.every(({ id }) => row.inputs[id]![0] === inputs[id]![0])
                  return (
                    <tr
                      key={i}
                      ref={active ? activeRow : null}
                      data-invalid={constrained && !oneHot(row.inputs)}
                      className={active ? 'active' : ''}
                      onClick={() => update(row.inputs)}
                    >
                      {ports.map(({ id }, index) => (
                        <td key={id}>
                          {index === 0 ? (
                            <button
                              aria-label={
                                (constrained && !oneHot(row.inputs)
                                  ? 'Outside one-hot assumption. '
                                  : '') +
                                'Set ' +
                                ports.map((p) => p.id + ' to ' + row.inputs[p.id]).join(', ')
                              }
                              aria-current={active ? 'true' : undefined}
                            >
                              {row.inputs[id]}
                            </button>
                          ) : (
                            row.inputs[id]
                          )}
                        </td>
                      ))}
                      {results.map(({ id }) => (
                        <td key={id} data-direction="output">
                          {row.outputs[id]}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="hint">Select a row to set inputs</div>
        </section>
      </div>
      {!fixed && isGate(definition) && (
        <div className="formula">
          <strong>
            {results[0]!.id} = {definition.expression}
          </strong>
          <span>{definition.explanation}</span>
        </div>
      )}
    </>
  )
}
