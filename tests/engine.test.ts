import { it, expect } from 'vitest'
import { createRegistry } from '../src/components/gates'
import type {
  CompositeDefinition,
  Connection,
  Port,
  PrimitiveDefinition,
} from '../src/engine/model'
import { simulate } from '../src/engine/simulate'

const ports: Port[] = [
  { id: 'i', direction: 'input', width: 1 },
  { id: 'o', direction: 'output', width: 1 },
]
const pin = (instanceId: string | null, portId: string): Connection => ({ instanceId, portId })
const net = (id: string, driver: Connection, ...sinks: Connection[]) => ({ id, driver, sinks })
const wrapper: CompositeDefinition = {
  id: 'wrapper',
  name: 'Wrapper',
  version: 1,
  kind: 'composite',
  ports,
  circuit: {
    instances: [{ id: 'inner', definition: { id: 'NOT', version: 1 } }],
    nets: [
      net('in', pin(null, 'i'), pin('inner', 'A')),
      net('out', pin('inner', 'Y'), pin(null, 'o')),
    ],
  },
}

it('registers a custom two-bit primitive with versioned lookup', () => {
  const registry = createRegistry()
  const custom: PrimitiveDefinition = {
    id: 'reverse',
    name: 'Reverse',
    kind: 'primitive',
    version: 2,
    ports: ports.map((p) => ({ ...p, width: 2 })),
  }
  registry.register(custom, ({ i }) => ({ o: [...i!].reverse() }))
  expect(registry.list()).toContain(custom)
  expect(simulate(registry, registry.instantiate(custom, 'a'), { i: [1, 0] }).outputs).toEqual({
    o: [0, 1],
  })
  expect(() => registry.instantiate({ ...custom, version: 1 }, 'a')).toThrow(/Unregistered/)
  expect(() => registry.register(custom, () => ({}))).toThrow(/duplicate/)
})

it('preserves nested instance state across siblings and separate evaluations', () => {
  const registry = createRegistry()
  registry.register(JSON.parse(JSON.stringify(wrapper)))
  const pair: CompositeDefinition = {
    ...wrapper,
    id: 'pair',
    circuit: {
      instances: ['second', 'first'].map((id) => registry.instantiate(wrapper, id)),
      nets: [
        net('a', pin(null, 'i'), pin('first', 'i')),
        net('b', pin('first', 'o'), pin('second', 'i')),
        net('c', pin('second', 'o'), pin(null, 'o')),
      ],
    },
  }
  registry.register(pair)
  const root = registry.instantiate(pair, 'root')
  const before = simulate(registry, root, { i: [1] })
  const after = simulate(registry, root, { i: [0] })
  expect(before.children.get('first')?.children.get('inner')?.outputs).toEqual({ Y: [0] })
  expect(before.children.get('second')?.children.get('inner')?.outputs).toEqual({ Y: [1] })
  expect(before.outputs).toEqual({ o: [1] })
  expect(after.outputs).toEqual({ o: [0] })
})

it.each([
  ['missing', [], /Missing driver/],
  ['direction', [net('n', pin(null, 'o'), pin(null, 'o'))], /Expected input/],
  [
    'multiple',
    [...wrapper.circuit.nets, net('n', pin(null, 'i'), pin(null, 'o'))],
    /Multiple drivers/,
  ],
  ['feedback', [net('n', pin('inner', 'Y'), pin('inner', 'A'), pin(null, 'o'))], /feedback/],
] as const)('rejects %s wiring', (_, nets, error) => {
  const registry = createRegistry()
  registry.register({ ...wrapper, circuit: { ...wrapper.circuit, nets } })
  expect(() => simulate(registry, registry.instantiate(wrapper, 'root'), { i: [0] })).toThrow(error)
})
it('rejects mismatched widths and invalid input vectors', () => {
  const registry = createRegistry()
  registry.register({ ...wrapper, ports: ports.map((p) => ({ ...p, width: 2 })) })
  const instance = registry.instantiate(wrapper, 'root')
  expect(() => simulate(registry, instance, { i: [0] })).toThrow(/expects 2/)
  expect(() => simulate(registry, instance, { i: [0, 1] })).toThrow(/Width mismatch/)
})
it('rejects recursive definitions', () => {
  const registry = createRegistry()
  registry.register({
    ...wrapper,
    circuit: {
      instances: [{ id: 'self', definition: { id: wrapper.id, version: 1 } }],
      nets: [
        net('a', pin(null, 'i'), pin('self', 'i')),
        net('b', pin('self', 'o'), pin(null, 'o')),
      ],
    },
  })
  expect(() => simulate(registry, registry.instantiate(wrapper, 'root'), { i: [1] })).toThrow(
    /Recursive/,
  )
})

it('fans one source out to multiple sinks and preserves the input snapshot', () => {
  const registry = createRegistry()
  const same: CompositeDefinition = {
    ...wrapper,
    id: 'same',
    circuit: {
      instances: [registry.instantiate({ id: 'XOR', version: 1 }, 'gate')],
      nets: [
        net('fan', pin(null, 'i'), pin('gate', 'A'), pin('gate', 'B')),
        net('out', pin('gate', 'Y'), pin(null, 'o')),
      ],
    },
  }
  registry.register(same)
  const input: (0 | 1)[] = [1]
  const state = simulate(registry, registry.instantiate(same, 'root'), { i: input })
  input[0] = 0
  expect(state.inputs.i).toEqual([1])
  expect(state.children.get('gate')?.inputs).toEqual({ A: [1], B: [1] })
  expect(state.outputs.o).toEqual([0])
})

it('reports a structured diagnostic for an invalid primitive output', () => {
  const registry = createRegistry()
  const broken: PrimitiveDefinition = {
    kind: 'primitive',
    id: 'broken',
    version: 1,
    name: 'Broken',
    ports,
  }
  registry.register(broken, () => ({ o: [1, 1] }))
  expect(() => simulate(registry, registry.instantiate(broken, 'root'), { i: [0] })).toThrow(
    expect.objectContaining({
      diagnostic: { code: 'signal', message: 'broken.o expects 1 binary bit(s)' },
    }),
  )
})
