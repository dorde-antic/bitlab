import { binary } from '../components/buses'
import { useState } from 'react'
import type { ComponentDefinition, SimulationState } from '../engine/model'
import type { Resolver } from '../engine/registry'
import { layout } from './layout'

interface Props {
  registry: Resolver
  definition: ComponentDefinition
  state: SimulationState
  toggle?: (id: string) => void
}
export function CircuitView({ registry, definition, state, toggle }: Props) {
  const [path, setPath] = useState<string[]>([])
  let current = definition
  let snapshot = state
  for (const id of path) {
    if (current.kind !== 'composite') break
    const child = current.circuit.instances.find((item) => item.id === id)!
    current = registry.resolve(child.definition).definition
    snapshot = snapshot.children.get(id)!
  }
  const scene = current.kind === 'composite' ? layout(current, registry) : null
  return (
    <>
      <div className="signals">
        {definition.ports.map(({ id, direction }) =>
          direction === 'input' && toggle ? (
            <button
              key={id}
              aria-label={'Input ' + id}
              aria-pressed={state.inputs[id]![0] === 1}
              onClick={() => toggle(id)}
            >
              {id} <b>{state.inputs[id]}</b>
            </button>
          ) : (
            <output key={id} aria-label={direction === 'input' ? 'Input ' + id : 'Output ' + id}>
              {id} <b>{binary((direction === 'input' ? state.inputs : state.outputs)[id]!)}</b>
            </output>
          ),
        )}
      </div>
      <div className="trail" aria-label="Instance path">
        {[definition.name, ...path].map((label, i) => (
          <button key={i} disabled={i === path.length} onClick={() => setPath(path.slice(0, i))}>
            {i > 0 ? ' / ' : ''}
            {label}
          </button>
        ))}
      </div>
      {scene ? (
        <div
          className="viewport"
          tabIndex={0}
          role="region"
          aria-label={current.name + ' internal circuit'}
        >
          <div className="scene" style={{ width: scene.width, height: scene.height }}>
            <svg width={scene.width} height={scene.height} aria-label="Signal connections">
              {scene.wires.map(({ id, d, driver, sink, from, to }) => {
                const value = (
                  driver.instanceId === null
                    ? snapshot.inputs
                    : snapshot.children.get(driver.instanceId)!.outputs
                )[driver.portId]!
                return (
                  <g key={id} data-bit={value.includes(1) ? 1 : 0}>
                    <title>
                      {[driver.instanceId, driver.portId].filter(Boolean).join('.') +
                        ' → ' +
                        [sink.instanceId, sink.portId].filter(Boolean).join('.') +
                        ' = ' +
                        binary(value)}
                    </title>
                    <path d={d} stroke="var(--paper)" strokeWidth="6" fill="none" />
                    <path d={d} fill="none" stroke="currentColor" strokeWidth="2" />
                    {[from, to].map(({ x, y }, i) => (
                      <circle key={i} cx={x} cy={y} r="3" fill="currentColor" />
                    ))}
                  </g>
                )
              })}
            </svg>
            {current.ports.map(({ id, direction }) => {
              const input = direction === 'input'
              const { x, y } = scene.position({ instanceId: null, portId: id }, input)
              const value = (input ? snapshot.inputs : snapshot.outputs)[id]!
              return (
                <span
                  className="terminal"
                  key={id}
                  style={{ top: y, left: input ? 0 : x }}
                  data-bit={value.includes(1) ? 1 : 0}
                >
                  {id}
                  <b>{binary(value)}</b>
                </span>
              )
            })}
            {scene.blocks.map(({ id, component, x, y, width, height }) => {
              const child = snapshot.children.get(id)!
              return (
                <button
                  className="block"
                  key={id}
                  style={{ left: x, top: y, width, height }}
                  onClick={() => setPath([...path, id])}
                >
                  <strong>{component.name} ↗</strong>
                  <small>{id}</small>
                  {component.ports.map((port) => {
                    const input = port.direction === 'input'
                    const value = (input ? child.inputs : child.outputs)[port.id]!
                    const point = scene.position({ instanceId: id, portId: port.id }, !input)
                    return (
                      <span
                        key={port.id}
                        className={port.direction}
                        data-bit={value.includes(1) ? 1 : 0}
                        style={{ top: point.y - y }}
                      >
                        {port.id} <b>{binary(value)}</b>
                      </span>
                    )
                  })}
                </button>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="inspection">
          <h2>{current.name}</h2>
          {current.ports.map(({ id, direction }) => (
            <p key={id}>
              {direction} {id} ={' '}
              {binary((direction === 'input' ? snapshot.inputs : snapshot.outputs)[id]!)}
            </p>
          ))}
        </div>
      )}
      <div className="hint">
        {scene
          ? 'Select a block to inspect its signals'
          : 'Select a parent above to return to its circuit'}
      </div>
    </>
  )
}
