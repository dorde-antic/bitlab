import type { Connection, Net, Port, CompositeDefinition } from '../engine/model'
import type { ComponentRegistry } from '../engine/registry'

const pin = (instanceId: string | null, portId: string): Connection => ({ instanceId, portId })
const boundary = (id: string) => pin(null, id)
const net = (id: string, driver: Connection, ...sinks: Connection[]): Net => ({ id, driver, sinks })
const ports = (inputs: string[], outputs: string[]): Port[] => [
  ...inputs.map((id) => ({ id, direction: 'input' as const, width: 1 })),
  ...outputs.map((id) => ({ id, direction: 'output' as const, width: 1 })),
]

export function registerAdders(registry: ComponentRegistry) {
  const gate = (id: string, name: string) => registry.instantiate({ id, version: 1 }, name)
  const half: CompositeDefinition = {
    id: 'HALF_ADDER',
    version: 1,
    name: 'Half Adder',
    kind: 'composite',
    ports: ports(['A', 'B'], ['SUM', 'CARRY']),
    circuit: {
      instances: [gate('XOR', 'sum'), gate('AND', 'carry')],
      nets: [
        net('a', boundary('A'), pin('sum', 'A'), pin('carry', 'A')),
        net('b', boundary('B'), pin('sum', 'B'), pin('carry', 'B')),
        net('sum', pin('sum', 'Y'), boundary('SUM')),
        net('carry', pin('carry', 'Y'), boundary('CARRY')),
      ],
    },
  }
  registry.register(half)
  registry.register({
    id: 'FULL_ADDER',
    version: 1,
    name: 'Full Adder',
    kind: 'composite',
    ports: ports(['A', 'B', 'CARRY_IN'], ['SUM', 'CARRY_OUT']),
    circuit: {
      instances: [
        registry.instantiate(half, 'first'),
        registry.instantiate(half, 'second'),
        gate('OR', 'merge'),
      ],
      nets: [
        net('a', boundary('A'), pin('first', 'A')),
        net('b', boundary('B'), pin('first', 'B')),
        net('partial', pin('first', 'SUM'), pin('second', 'A')),
        net('incoming', boundary('CARRY_IN'), pin('second', 'B')),
        net('firstCarry', pin('first', 'CARRY'), pin('merge', 'A')),
        net('secondCarry', pin('second', 'CARRY'), pin('merge', 'B')),
        net('sum', pin('second', 'SUM'), boundary('SUM')),
        net('carry', pin('merge', 'Y'), boundary('CARRY_OUT')),
      ],
    },
  })
}
