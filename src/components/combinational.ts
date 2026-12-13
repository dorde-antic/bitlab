import type { ComponentRegistry } from '../engine/registry'
import type { ComponentInstance, Net } from '../engine/model'
import { pin, net, ports, boundary as io } from './netlist'

export function registerCombinational(registry: ComponentRegistry) {
  const use = (id: string, name: string) => registry.instantiate({ id, version: 1 }, name)
  function add(
    id: string,
    name: string,
    inputs: string[],
    outputs: string[],
    instances: ComponentInstance[],
    nets: Net[],
  ) {
    registry.register({
      id,
      name,
      version: 1,
      kind: 'composite',
      ports: ports(inputs, outputs),
      circuit: { instances, nets },
    })
  }
  const y = (id: string) => pin(id, 'Y')
  const split = [use('NOT', 'invert'), use('AND', 'low'), use('AND', 'high')]
  const select = [
    net('select', io('S'), pin('invert', 'A'), pin('high', 'B')),
    net('inverse', y('invert'), pin('low', 'B')),
  ]
  add(
    'MUX2',
    '2-to-1 MUX',
    ['D0', 'D1', 'S'],
    ['Y'],
    [...split, use('OR', 'join')],
    [
      ...select,
      net('d0', io('D0'), pin('low', 'A')),
      net('d1', io('D1'), pin('high', 'A')),
      net('low', y('low'), pin('join', 'A')),
      net('high', y('high'), pin('join', 'B')),
      net('out', y('join'), io('Y')),
    ],
  )
  add(
    'MUX4',
    '4-to-1 MUX',
    ['D0', 'D1', 'D2', 'D3', 'S1', 'S0'],
    ['Y'],
    ['low', 'high', 'final'].map((id) => use('MUX2', id)),
    [
      net('d0', io('D0'), pin('low', 'D0')),
      net('d1', io('D1'), pin('low', 'D1')),
      net('d2', io('D2'), pin('high', 'D0')),
      net('d3', io('D3'), pin('high', 'D1')),
      net('pair', io('S0'), pin('low', 'S'), pin('high', 'S')),
      net('bank', io('S1'), pin('final', 'S')),
      net('low', y('low'), pin('final', 'D0')),
      net('high', y('high'), pin('final', 'D1')),
      net('out', y('final'), io('Y')),
    ],
  )
  add('DEMUX2', '1-to-2 DEMUX', ['D', 'S'], ['Y0', 'Y1'], split, [
    ...select,
    net('data', io('D'), pin('low', 'A'), pin('high', 'A')),
    net('low', y('low'), io('Y0')),
    net('high', y('high'), io('Y1')),
  ])
  add(
    'DECODER2',
    '2-to-4 Decoder',
    ['A1', 'A0'],
    ['Y0', 'Y1', 'Y2', 'Y3'],
    [use('NOT', 'invert'), use('DEMUX2', 'low'), use('DEMUX2', 'high')],
    [
      net('bank', io('A1'), pin('invert', 'A'), pin('high', 'D')),
      net('inverse', y('invert'), pin('low', 'D')),
      net('pair', io('A0'), pin('low', 'S'), pin('high', 'S')),
      net('y0', pin('low', 'Y0'), io('Y0')),
      net('y1', pin('low', 'Y1'), io('Y1')),
      net('y2', pin('high', 'Y0'), io('Y2')),
      net('y3', pin('high', 'Y1'), io('Y3')),
    ],
  )
  // D0 encodes zero and contributes to neither OR output.
  add(
    'ENCODER4',
    '4-to-2 Encoder',
    ['D0', 'D1', 'D2', 'D3'],
    ['Y1', 'Y0'],
    [use('OR', 'upper'), use('OR', 'lower')],
    [
      net('d1', io('D1'), pin('lower', 'A')),
      net('d2', io('D2'), pin('upper', 'A')),
      net('d3', io('D3'), pin('upper', 'B'), pin('lower', 'B')),
      net('upper', y('upper'), io('Y1')),
      net('lower', y('lower'), io('Y0')),
    ],
  )
  add(
    'EQUAL1',
    '1-bit Equality',
    ['A', 'B'],
    ['EQ'],
    [use('XNOR', 'match')],
    [
      net('a', io('A'), pin('match', 'A')),
      net('b', io('B'), pin('match', 'B')),
      net('match', y('match'), io('EQ')),
    ],
  )
  add(
    'COMPARE1',
    '1-bit Magnitude',
    ['A', 'B'],
    ['LT', 'EQ', 'GT'],
    [
      use('EQUAL1', 'match'),
      use('NOT', 'notA'),
      use('NOT', 'notB'),
      use('AND', 'less'),
      use('AND', 'greater'),
    ],
    [
      net('a', io('A'), pin('match', 'A'), pin('notA', 'A'), pin('greater', 'A')),
      net('b', io('B'), pin('match', 'B'), pin('notB', 'A'), pin('less', 'B')),
      net('notA', y('notA'), pin('less', 'A')),
      net('notB', y('notB'), pin('greater', 'B')),
      net('lt', y('less'), io('LT')),
      net('eq', pin('match', 'EQ'), io('EQ')),
      net('gt', y('greater'), io('GT')),
    ],
  )
  add(
    'HALF_SUB',
    'Half Subtractor',
    ['A', 'B'],
    ['DIFF', 'BORROW'],
    [use('XOR', 'difference'), use('NOT', 'invert'), use('AND', 'borrow')],
    [
      net('a', io('A'), pin('difference', 'A'), pin('invert', 'A')),
      net('b', io('B'), pin('difference', 'B'), pin('borrow', 'B')),
      net('inverse', y('invert'), pin('borrow', 'A')),
      net('diff', y('difference'), io('DIFF')),
      net('borrow', y('borrow'), io('BORROW')),
    ],
  )
  add(
    'FULL_SUB',
    'Full Subtractor',
    ['A', 'B', 'BORROW_IN'],
    ['DIFF', 'BORROW_OUT'],
    [use('HALF_SUB', 'first'), use('HALF_SUB', 'second'), use('OR', 'merge')],
    [
      net('a', io('A'), pin('first', 'A')),
      net('b', io('B'), pin('first', 'B')),
      net('partial', pin('first', 'DIFF'), pin('second', 'A')),
      net('incoming', io('BORROW_IN'), pin('second', 'B')),
      net('first', pin('first', 'BORROW'), pin('merge', 'A')),
      net('second', pin('second', 'BORROW'), pin('merge', 'B')),
      net('diff', pin('second', 'DIFF'), io('DIFF')),
      net('borrow', y('merge'), io('BORROW_OUT')),
    ],
  )
}
