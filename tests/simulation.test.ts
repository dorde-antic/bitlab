import { it, expect } from 'vitest'
import { createRegistry } from '../src/components/gates'
import { Simulation, simulate, truthTable } from '../src/engine/simulate'
import type { Bit, CompositeDefinition, Connection, Net, Port } from '../src/engine/model'

const registry = createRegistry()
const full = registry.instantiate({ id: 'FULL_ADDER', version: 1 }, 'full')
const half = registry.instantiate({ id: 'HALF_ADDER', version: 1 }, 'half')
const bit = (n: number): Bit => (n ? 1 : 0)
const inputs = (n: number) => ({ A: [bit(n & 4)], B: [bit(n & 2)], CARRY_IN: [bit(n & 1)] })
for (const [instance, count] of [
  [half, 4],
  [full, 8],
] as const) {
  const rows = truthTable(registry, instance)
  for (let i = 0; i < count; i++) {
    it(instance.id + ' adder vector ' + i, () => {
      const { A, B, CARRY_IN } = inputs(count === 4 ? i * 2 : i)
      const total = A[0]! + B[0]! + CARRY_IN[0]!
      const values = count === 4 ? { A, B } : { A, B, CARRY_IN }
      const outputs = {
        SUM: [total % 2],
        [count === 4 ? 'CARRY' : 'CARRY_OUT']: [Math.floor(total / 2)],
      }
      expect(rows).toHaveLength(count)
      expect(rows[i]).toEqual({ inputs: values, outputs })
      expect(simulate(registry, instance, values).outputs).toEqual(outputs)
    })
  }
}

it('retains the first half on carry changes and separates nested sibling snapshots', () => {
  const session = new Simulation(registry, full, inputs(4))
  const before = session.state
  const after = session.update({ CARRY_IN: [1] })
  expect(after.children.get('first')).toBe(before.children.get('first'))
  expect(after.children.get('second')).not.toBe(before.children.get('second'))
  expect(after.children.get('first')!.children.get('sum')!.outputs.Y).toEqual([1])
  expect(after.children.get('second')!.children.get('sum')!.outputs.Y).toEqual([0])
  expect(before.outputs.SUM).toEqual([1])
  expect(session.update(inputs(5))).toBe(after)
  expect(session.reset()).toEqual(simulate(registry, full, inputs(0)))
})

it('matches fresh evaluation across all ordered full-adder transitions', () => {
  for (let from = 0; from < 8; from++)
    for (let to = 0; to < 8; to++) {
      const session = new Simulation(registry, full, inputs(from))
      expect(session.update(inputs(to))).toEqual(simulate(registry, full, inputs(to)))
    }
})

const pin = (instanceId: string | null, portId: string): Connection => ({ instanceId, portId })
const net = (id: string, driver: Connection, ...sinks: Connection[]): Net => ({ id, driver, sinks })
const ports: Port[] = [
  { id: 'i', direction: 'input', width: 1 },
  { id: 'o', direction: 'output', width: 1 },
]
function fixture() {
  const catalog = createRegistry()
  const trace: string[] = []
  const instances = ['end', 'left', 'right'].map((id) => {
    const definition = { id, kind: 'primitive' as const, name: id, version: 1, ports }
    catalog.register(definition, ({ i }) => {
      trace.push(id)
      return { o: id === 'left' ? [0] : i! }
    })
    return catalog.instantiate(definition, id)
  })
  const circuit: CompositeDefinition = {
    id: 'branch',
    name: 'Branch',
    kind: 'composite',
    version: 1,
    ports,
    circuit: {
      instances,
      nets: [
        net('split', pin(null, 'i'), pin('left', 'i'), pin('right', 'i')),
        net('link', pin('left', 'o'), pin('end', 'i')),
        net('result', pin('end', 'o'), pin(null, 'o')),
      ],
    },
  }
  return { catalog, trace, circuit }
}

it('schedules in stable dependency order, suppresses unchanged fan-out and resets fully', () => {
  const { catalog, trace, circuit } = fixture()
  catalog.register(circuit)
  const session = new Simulation(catalog, catalog.instantiate(circuit, 'root'), { i: [0] })
  expect(trace.splice(0)).toEqual(['left', 'end', 'right'])
  session.update({ i: [1] })
  expect(trace.splice(0)).toEqual(['left', 'right'])
  session.update({ i: [1] })
  expect(trace).toEqual([])
  session.reset()
  expect(trace).toEqual(['left', 'end', 'right'])
})

it('rejects invalid patches without losing the previous state', () => {
  const session = new Simulation(registry, full, inputs(1))
  const before = session.state
  expect(() => session.update({ X: [0] })).toThrow(/Unexpected input X/)
  expect(() => session.update({ A: [] })).toThrow(/expects 1/)
  expect(session.state).toBe(before)
  expect(() => new Simulation(registry, half, { A: [1] })).toThrow(/HALF_ADDER.B/)
})

it('bounds work across nested components and identifies the failing path', () => {
  expect(() => simulate(registry, full, inputs(0), { maxIterations: 2 })).toThrow(
    expect.objectContaining({
      diagnostic: expect.objectContaining({
        code: 'non-convergence',
        path: ['full', 'second', 'sum'],
      }),
    }),
  )
  expect(simulate(registry, full, inputs(0), { maxIterations: 5 }).outputs.SUM).toEqual([0])
  for (const maxIterations of [0, -1, 1.2, Infinity])
    expect(() => simulate(registry, full, inputs(0), { maxIterations })).toThrow(/maxIterations/)
})

it.each([
  [
    'unknown instance',
    net('bad', pin('ghost', 'o'), pin('left', 'i')),
    /Unknown instance ghost on net bad/,
  ],
  ['unknown port', net('bad', pin('left', 'x'), pin('end', 'i')), /Unknown port.*left.*x/],
  ['empty net', net('empty', pin(null, 'i')), /Empty or duplicate net empty/],
  ['duplicate net', net('link', pin(null, 'i'), pin(null, 'o')), /duplicate net link/],
  [
    'two-node feedback',
    net('loop', pin('end', 'o'), pin('left', 'i'), pin('right', 'i')),
    /feedback.*end.*left.*end/,
  ],
] as const)('rejects %s before running evaluators', (_, bad, error) => {
  const { catalog, circuit, trace } = fixture()
  catalog.register({
    ...circuit,
    circuit: { ...circuit.circuit, nets: [...circuit.circuit.nets.slice(1), bad] },
  })
  expect(() => simulate(catalog, catalog.instantiate(circuit, 'custom'), { i: [0] })).toThrow(error)
  expect(trace).toEqual([])
})

it('supports a new composite with direct boundary wiring and no primitive evaluator', () => {
  const catalog = createRegistry()
  const wire: CompositeDefinition = {
    id: 'wire',
    name: 'Wire',
    kind: 'composite',
    version: 1,
    ports,
    circuit: { instances: [], nets: [net('direct', pin(null, 'i'), pin(null, 'o'))] },
  }
  catalog.register(wire)
  const session = new Simulation(catalog, catalog.instantiate(wire, 'wire1'), { i: [1] })
  expect(session.state.outputs.o).toEqual([1])
  expect(session.update({ i: [0] }).outputs.o).toEqual([0])
})

it('constructs the full adder solely from two independent half adders and an OR', () => {
  const state = simulate(registry, full, inputs(6))
  const definition = registry.resolve(full.definition).definition
  if (definition.kind !== 'composite') throw new Error('Expected a composite')
  expect(definition.circuit.instances.map((i) => i.definition.id)).toEqual([
    'HALF_ADDER',
    'HALF_ADDER',
    'OR',
  ])
  const child = registry.resolve(half.definition).definition
  if (child.kind !== 'composite') throw new Error('Expected a composite')
  expect(child.circuit.instances.map((i) => i.definition.id)).toEqual(['XOR', 'AND'])
  expect(state.children.get('first')!.outputs.CARRY).toEqual([1])
  expect(state.children.get('second')!.outputs.CARRY).toEqual([0])
})

it('identifies a disconnected nested input by its instance path', () => {
  const { catalog, circuit } = fixture()
  catalog.register({
    ...circuit,
    circuit: { ...circuit.circuit, nets: circuit.circuit.nets.slice(1) },
  })
  const parent: CompositeDefinition = {
    ...circuit,
    id: 'parent',
    circuit: {
      instances: [catalog.instantiate(circuit, 'nested')],
      nets: [
        net('i', pin(null, 'i'), pin('nested', 'i')),
        net('o', pin('nested', 'o'), pin(null, 'o')),
      ],
    },
  }
  catalog.register(parent)
  expect(() => simulate(catalog, catalog.instantiate(parent, 'root'), { i: [0] })).toThrow(
    /root\/nested: Missing driver.*left/,
  )
})
