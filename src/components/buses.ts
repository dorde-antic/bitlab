import type { Bit, ComponentInstance, Net, Port } from '../engine/model'
import type { ComponentRegistry } from '../engine/registry'
import { boundary as io, net, pin } from './netlist'

export const widths = [1, 2, 4, 8, 16] as const
export const word = (value: number, width: number): Bit[] =>
  Array.from({ length: width }, (_, i) => ((value >> i) & 1 ? 1 : 0))
export const binary = (bits: readonly Bit[]) => [...bits].reverse().join('')
const input = (id: string, width = 1): Port => ({ id, width, direction: 'input' })
const output = (id: string, width = 1): Port => ({ id, width, direction: 'output' })

export function registerBuses(registry: ComponentRegistry) {
  for (const bit of [0, 1] as const) {
    registry.register(
      {
        id: 'FIXED' + bit,
        version: 1,
        kind: 'primitive',
        name: 'Fixed ' + bit,
        ports: [output('Y')],
      },
      () => ({ Y: [bit] }),
    )
  }
  for (const width of widths.slice(1)) {
    const bits = Array.from({ length: width }, (_, i) => 'B' + i)
    registry.register(
      {
        id: 'SPLIT' + width,
        version: 1,
        kind: 'primitive',
        name: width + '-bit Splitter',
        ports: [input('BUS', width), ...bits.map((id) => output(id))],
      },
      (values) => Object.fromEntries(bits.map((id, i) => [id, [values.BUS![i]!]])),
    )
    registry.register(
      {
        id: 'JOIN' + width,
        version: 1,
        kind: 'primitive',
        name: width + '-bit Joiner',
        ports: [...bits.map((id) => input(id)), output('BUS', width)],
      },
      (values) => ({ BUS: bits.map((id) => values[id]![0]!) }),
    )
  }
  for (const width of [4, 8]) registerRipple(registry, width)
  registerAlu(registry)
}
function registerRipple(registry: ComponentRegistry, width: number) {
  const step = width === 4 ? 1 : 4
  const instances: ComponentInstance[] = []
  const nets: Net[] = []
  const add = (id: string, name: string) =>
    instances.push(registry.instantiate({ id, version: 1 }, name))
  for (const side of ['A', 'B']) {
    add('SPLIT' + width, side)
    nets.push(net(side, io(side), pin(side, 'BUS')))
  }
  add('JOIN' + width, 'result')
  for (let i = 0; i < width; i += step) {
    const stage = 'stage' + i
    add(step === 1 ? 'FULL_ADDER' : 'ADD4', stage)
    nets.push(
      net(
        'carry' + i,
        i === 0 ? io('CARRY_IN') : pin('stage' + (i - step), 'CARRY_OUT'),
        pin(stage, 'CARRY_IN'),
      ),
    )
    for (const side of ['A', 'B']) {
      const group = side + i
      if (step === 1) nets.push(net(group, pin(side, 'B' + i), pin(stage, side)))
      else {
        add('JOIN4', group)
        for (let j = 0; j < step; j++)
          nets.push(net(group + '_' + j, pin(side, 'B' + (i + j)), pin(group, 'B' + j)))
        nets.push(net(group, pin(group, 'BUS'), pin(stage, side)))
      }
    }
    if (step === 1) nets.push(net('sum' + i, pin(stage, 'SUM'), pin('result', 'B' + i)))
    else {
      const group = 'partial' + i
      add('SPLIT4', group)
      nets.push(net(group, pin(stage, 'SUM'), pin(group, 'BUS')))
      for (let j = 0; j < step; j++)
        nets.push(net('sum' + (i + j), pin(group, 'B' + j), pin('result', 'B' + (i + j))))
    }
  }
  nets.push(
    net('sum', pin('result', 'BUS'), io('SUM')),
    net('carry', pin('stage' + (width - step), 'CARRY_OUT'), io('CARRY_OUT')),
  )
  registry.register({
    id: 'ADD' + width,
    version: 1,
    name: width + '-bit Adder',
    kind: 'composite',
    ports: [
      input('A', width),
      input('B', width),
      input('CARRY_IN'),
      output('SUM', width),
      output('CARRY_OUT'),
    ],
    circuit: { instances, nets },
  })
}

// Select addition, AND, OR or XOR per lane. Carry is meaningful only on addition.
function registerAlu(registry: ComponentRegistry) {
  const instances: ComponentInstance[] = []
  const nets: Net[] = []
  const add = (id: string, name: string) =>
    instances.push(registry.instantiate({ id, version: 1 }, name))
  add('ADD4', 'add')
  add('FIXED0', 'zero')
  add('SPLIT4', 'sum')
  add('JOIN4', 'result')
  add('SPLIT2', 'op')
  add('NOR', 'adding')
  add('AND', 'carry')
  nets.push(
    net('zero', pin('zero', 'Y'), pin('add', 'CARRY_IN')),
    net('sum', pin('add', 'SUM'), pin('sum', 'BUS')),
    net('op', io('OP'), pin('op', 'BUS')),
    net('enable', pin('adding', 'Y'), pin('carry', 'A')),
    net('raw', pin('add', 'CARRY_OUT'), pin('carry', 'B')),
    net('carry', pin('carry', 'Y'), io('CARRY')),
    net('result', pin('result', 'BUS'), io('Y')),
  )
  for (const side of ['A', 'B']) {
    add('SPLIT4', side)
    nets.push(net(side, io(side), pin('add', side), pin(side, 'BUS')))
  }
  const lanes = [0, 1, 2, 3]
  for (const i of [0, 1])
    nets.push(
      net(
        'op' + i,
        pin('op', 'B' + i),
        pin('adding', i ? 'B' : 'A'),
        ...lanes.map((j) => pin('mux' + j, 'S' + i)),
      ),
    )
  const logic = ['AND', 'OR', 'XOR']
  for (const i of lanes) {
    const mux = 'mux' + i
    add('MUX4', mux)
    for (const side of ['A', 'B'])
      nets.push(net(side + i, pin(side, 'B' + i), ...logic.map((g) => pin(g + i, side))))
    logic.forEach((g, j) => {
      add(g, g + i)
      nets.push(net(g + i, pin(g + i, 'Y'), pin(mux, 'D' + (j + 1))))
    })
    nets.push(
      net('sum' + i, pin('sum', 'B' + i), pin(mux, 'D0')),
      net(mux, pin(mux, 'Y'), pin('result', 'B' + i)),
    )
  }
  registry.register({
    id: 'ALU4',
    version: 1,
    name: '4-bit ALU',
    kind: 'composite',
    ports: [input('A', 4), input('B', 4), input('OP', 2), output('Y', 4), output('CARRY')],
    circuit: { instances, nets },
  })
}
