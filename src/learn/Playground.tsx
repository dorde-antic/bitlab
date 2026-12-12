import { useState } from 'react'
import { isGate } from '../components/gates'
import { portsOf, type Signals } from '../engine/model'
import type { ComponentRegistry } from '../engine/registry'
import { simulate, truthTable } from '../engine/simulate'
import { Diagram, SymbolIcon } from './Diagram'

export function Playground({ registry }: { registry: ComponentRegistry }) {
  const gates = registry.list().filter(isGate)
  const [gate, select] = useState(gates[0]!)
  const instance = registry.instantiate(gate, 'playground')
  const rows = truthTable(registry, instance)
  const [inputs, setInputs] = useState<Signals>(rows.at(-1)!.inputs)
  const { outputs } = simulate(registry, instance, inputs)
  const ports = portsOf(gate, 'input')
  const output = portsOf(gate, 'output')[0]!.id
  function toggle(id: string) {
    setInputs({ ...inputs, [id]: [inputs[id]![0] === 1 ? 0 : 1] })
  }
  return (
    <>
      <div className="crumb">
        Learn <span>/</span> Digital fundamentals
      </div>
      <h1>Logic gate playground</h1>
      <p>Select a gate and toggle its inputs to see how the output changes.</p>
      <div role="group" aria-label="Logic gates" className="gates">
        {gates.map((item) => (
          <button
            key={item.id + '@' + item.version}
            aria-pressed={gate === item}
            onClick={() => {
              select(item)
              setInputs(
                Object.fromEntries(portsOf(item, 'input').map(({ id }) => [id, inputs[id] ?? [0]])),
              )
            }}
          >
            <SymbolIcon gate={item} />
            {item.name}
          </button>
        ))}
      </div>
      <div className="bench">
        <section>
          <div className="heading">
            <h2>Gate diagram</h2>
            <button className="reset" onClick={() => setInputs(rows[0]!.inputs)}>
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M3 11a9 9 0 1 1 2 7M3 4v7h7" />
              </svg>
              Reset
            </button>
          </div>
          <Diagram {...{ gate, inputs, outputs, toggle }} />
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
          <table aria-label={gate.name + ' truth table'}>
            <thead>
              <tr>
                {gate.ports.map((port) => (
                  <th key={port.id} scope="col">
                    {port.id}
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
                    className={active ? 'active' : ''}
                    onClick={() => setInputs(row.inputs)}
                  >
                    {ports.map(({ id }, index) => (
                      <td key={id}>
                        {index === 0 ? (
                          <button
                            aria-label={
                              'Set ' + ports.map((p) => p.id + ' to ' + row.inputs[p.id]).join(', ')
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
                    <td>{row.outputs[output]}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="hint">Select a row to set inputs</div>
        </section>
      </div>
      <div className="formula">
        <strong>
          {output} = {gate.expression}
        </strong>
        <span>{gate.explanation}</span>
      </div>
    </>
  )
}
