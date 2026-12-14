import { check, type Bit, type ComponentInstance, type Net, type Signals } from '../engine/model'
import type { ComponentRegistry } from '../engine/registry'
import { ports, net, pin, boundary as io } from './netlist'

export function registerSequential(registry: ComponentRegistry) {
  type Next = (values: Signals, q: Bit) => Bit
  const bit = (v: Signals, k: string) => v[k]![0]!
  function storage(id: string, name: string, data: string[], next: Next, level = false) {
    const timing = level ? 'level' : 'edge'
    registry.register(
      {
        id,
        name,
        kind: 'primitive',
        timing,
        version: 1,
        ports: ports([...data, ...(level ? [] : ['CLK']), 'RESET'], ['Q']),
      },
      () => ({ Q: [0] }),
      (v, before) => {
        const q = before ? bit(before.outputs, 'Q') : 0
        const sample = level || (before && bit(before.inputs, 'CLK') === 0 && bit(v, 'CLK') === 1)
        return { Q: [sample ? (bit(v, 'RESET') ? 0 : next(v, q)) : q] }
      },
    )
  }
  storage(
    'SR_LATCH',
    'SR Latch',
    ['S', 'R'],
    (v, q) => {
      check(
        !bit(v, 'S') || !bit(v, 'R'),
        'signal',
        'SR latch cannot set and reset together. Lower S or R.',
      )
      return bit(v, 'S') ? 1 : bit(v, 'R') ? 0 : q
    },
    true,
  )
  storage('D_LATCH', 'D Latch', ['D', 'EN'], (v, q) => (bit(v, 'EN') ? bit(v, 'D') : q), true)
  storage('DFF', 'D Flip-Flop', ['D'], (v) => bit(v, 'D'))
  storage('SRFF', 'SR Flip-Flop', ['S', 'R'], (v, q) => {
    check(
      !bit(v, 'S') || !bit(v, 'R'),
      'signal',
      'SR flip-flop cannot sample S and R high together.',
    )
    return bit(v, 'S') ? 1 : bit(v, 'R') ? 0 : q
  })
  storage('TFF', 'T Flip-Flop', ['T'], (v, q) => (bit(v, 'T') ? (q ? 0 : 1) : q))
  storage('JKFF', 'JK Flip-Flop', ['J', 'K'], (v, q) => (q ? (bit(v, 'K') ? 0 : 1) : bit(v, 'J')))

  const part = (id: string, label: string) => registry.instantiate({ id, version: 1 }, label)
  function block(
    id: string,
    name: string,
    inputs: string[],
    output: string,
    instances: ComponentInstance[],
    nets: Net[],
  ) {
    registry.register({
      id,
      name,
      kind: 'composite',
      version: 1,
      ports: ports([...inputs, 'CLK', 'RESET'], [output]).map((p) => ({
        ...p,
        width: p.id === 'BUS' || p.id === 'Q' ? 4 : 1,
      })),
      circuit: { instances, nets },
    })
  }
  const lanes = [0, 1, 2, 3]
  const cells = lanes.map((i) => part('DFF', 'q' + i))
  const control = ['CLK', 'RESET'].map((k) => net(k, io(k), ...cells.map((c) => pin(c.id, k))))
  const bus = part('JOIN4', 'bus')
  block(
    'SHIFT4',
    '4-bit Shift Register',
    ['SERIAL'],
    'Q',
    [...cells, bus],
    [
      ...control,
      net('serial', io('SERIAL'), pin('q0', 'D')),
      ...lanes.map((i) =>
        net(
          'lane' + i,
          pin('q' + i, 'Q'),
          pin('bus', 'B' + i),
          ...(i < 3 ? [pin('q' + (i + 1), 'D')] : []),
        ),
      ),
      net('out', pin('bus', 'BUS'), io('Q')),
    ],
  )
  block(
    'REG4',
    '4-bit Register',
    ['BUS', 'LOAD'],
    'Q',
    [...cells, bus, part('SPLIT4', 'split'), ...lanes.map((i) => part('MUX2', 'load' + i))],
    [
      ...control,
      net('input', io('BUS'), pin('split', 'BUS')),
      net('load', io('LOAD'), ...lanes.map((i) => pin('load' + i, 'S'))),
      ...lanes.flatMap((i) => [
        net('lane' + i, pin('q' + i, 'Q'), pin('bus', 'B' + i), pin('load' + i, 'D0')),
        net('new' + i, pin('split', 'B' + i), pin('load' + i, 'D1')),
        net('next' + i, pin('load' + i, 'Y'), pin('q' + i, 'D')),
      ]),
      net('out', pin('bus', 'BUS'), io('Q')),
    ],
  )
  block(
    'COUNT4',
    '4-bit Counter',
    ['EN'],
    'Q',
    [
      part('REG4', 'state'),
      part('ADD4', 'increment'),
      part('JOIN4', 'zero'),
      part('FIXED0', 'low'),
      part('FIXED1', 'high'),
    ],
    [
      net('zero', pin('low', 'Y'), ...lanes.map((i) => pin('zero', 'B' + i))),
      net('B', pin('zero', 'BUS'), pin('increment', 'B')),
      net('one', pin('high', 'Y'), pin('increment', 'CARRY_IN')),
      net('current', pin('state', 'Q'), io('Q'), pin('increment', 'A')),
      net('next', pin('increment', 'SUM'), pin('state', 'BUS')),
      net('enable', io('EN'), pin('state', 'LOAD')),
      ...['CLK', 'RESET'].map((k) => net(k, io(k), pin('state', k))),
    ],
  )
  block(
    'PARITY',
    'Parity FSM',
    ['DATA'],
    'ODD',
    [part('DFF', 'state'), part('XOR', 'next')],
    [
      net('data', io('DATA'), pin('next', 'A')),
      net('odd', pin('state', 'Q'), pin('next', 'B'), io('ODD')),
      net('next', pin('next', 'Y'), pin('state', 'D')),
      ...['CLK', 'RESET'].map((k) => net(k, io(k), pin('state', k))),
    ],
  )
  const halves = ['low', 'high']
  registry.register({
    kind: 'composite',
    version: 1,
    id: 'REG8',
    name: '8-bit register',
    ports: ports(['BUS', 'LOAD', 'CLK', 'RESET'], ['Q']).map((q) => ({
      ...q,
      width: q.id === 'BUS' || q.id === 'Q' ? 8 : 1,
    })),
    circuit: {
      instances: [
        part('SPLIT8', 'split'),
        part('JOIN8', 'join'),
        ...halves.flatMap((h) => [
          part('JOIN4', h + 'In'),
          part('REG4', h),
          part('SPLIT4', h + 'Out'),
        ]),
      ],
      nets: [
        net('bus', io('BUS'), pin('split', 'BUS')),
        net('out', pin('join', 'BUS'), io('Q')),
        ...['LOAD', 'CLK', 'RESET'].map((k) => net(k, io(k), ...halves.map((h) => pin(h, k)))),
        ...halves.flatMap((h, j) => [
          net(h + 'in', pin(h + 'In', 'BUS'), pin(h, 'BUS')),
          net(h + 'out', pin(h, 'Q'), pin(h + 'Out', 'BUS')),
          ...lanes.flatMap((i) => [
            net(h + 'a' + i, pin('split', 'B' + (4 * j + i)), pin(h + 'In', 'B' + i)),
            net(h + 'q' + i, pin(h + 'Out', 'B' + i), pin('join', 'B' + (4 * j + i))),
          ]),
        ]),
      ],
    },
  })
}
