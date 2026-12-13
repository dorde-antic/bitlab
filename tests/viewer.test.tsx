import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { createRegistry } from '../src/components/gates'
import { Simulation } from '../src/engine/simulate'
import { CircuitView } from '../src/learn/CircuitView'
import { layout } from '../src/learn/layout'

const registry = createRegistry()
for (const definition of registry.list()) {
  if (definition.kind !== 'composite') continue
  it('renders every instance and connection for ' + definition.name + ' from live state', () => {
    const scene = layout(definition, registry)
    const { instances, nets } = definition.circuit
    expect(scene.blocks.map((b) => b.id)).toEqual(instances.map((i) => i.id))
    expect(scene.wires.map((w) => [w.driver, w.sink])).toEqual(
      nets.flatMap((n) => n.sinks.map((s) => [n.driver, s])),
    )
    for (const wire of scene.wires) {
      expect(wire.from.x).toBeLessThan(wire.to.x)
      expect(wire.d).not.toContain('NaN')
    }
    const session = new Simulation(
      registry,
      registry.instantiate(definition, 'view'),
      Object.fromEntries(
        definition.ports.filter((p) => p.direction === 'input').map((p) => [p.id, [0] as const]),
      ),
    )
    const render = () =>
      renderToStaticMarkup(
        <CircuitView
          registry={registry}
          definition={definition}
          state={session.state}
          toggle={() => {}}
        />,
      )
    const initial = render()
    expect(initial.match(/class="block"/g)).toHaveLength(instances.length)
    expect(initial.match(/<title>/g)).toHaveLength(scene.wires.length)
    if (!definition.ports.some((p) => p.id === 'SUM')) {
      const first = definition.ports.find((p) => p.direction === 'input')!
      session.update({ [first.id]: [1] })
      expect(render()).not.toBe(initial)
      return
    }
    expect(initial).toContain('SUM<b>0</b>')
    session.update({ A: [1] })
    expect(render()).toContain('SUM<b>1</b>')
  })
}
