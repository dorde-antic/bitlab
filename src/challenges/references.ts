import type { ComponentRegistry } from '../engine/registry'
import type { ComponentInstance, Net, Port } from '../engine/model'
import { boundary as io, pin as p, net, ports } from '../components/netlist'

// Teaching examples live in a private reference registry, outside the user's palette.
export function registerExamples(r: ComponentRegistry, parts: ComponentRegistry) {
  const use = (id: string, label: string) => parts.instantiate({ id, version: 1 }, label)
  function add(
    id: string,
    name: string,
    contract: Port[],
    instances: ComponentInstance[],
    nets: Net[],
  ) {
    r.register({
      id,
      name,
      version: 1,
      kind: 'composite',
      ports: contract,
      circuit: { instances, nets },
    })
  }
  add(
    'INVERT',
    'Tied NAND',
    ports(['A'], ['Y']),
    [use('NAND', 'n')],
    [net('in', io('A'), p('n', 'A'), p('n', 'B')), net('out', p('n', 'Y'), io('Y'))],
  )
  add(
    'DIFFER',
    'XOR from NAND',
    ports(['A', 'B'], ['Y']),
    ['both', 'left', 'right', 'out'].map((n) => use('NAND', n)),
    [
      net('a', io('A'), p('both', 'A'), p('left', 'A')),
      net('b', io('B'), p('both', 'B'), p('right', 'A')),
      net('both', p('both', 'Y'), p('left', 'B'), p('right', 'B')),
      net('l', p('left', 'Y'), p('out', 'A')),
      net('r', p('right', 'Y'), p('out', 'B')),
      net('result', p('out', 'Y'), io('Y')),
    ],
  )
  add(
    'GATED',
    'Gated SR latch',
    ports(['D', 'EN', 'RESET'], ['Q']),
    [use('SR_LATCH', 'state'), use('NOT', 'inv'), use('AND', 'set'), use('AND', 'clear')],
    [
      net('d', io('D'), p('inv', 'A'), p('set', 'A')),
      net('en', io('EN'), p('set', 'B'), p('clear', 'B')),
      net('inv', p('inv', 'Y'), p('clear', 'A')),
      net('s', p('set', 'Y'), p('state', 'S')),
      net('r', p('clear', 'Y'), p('state', 'R')),
      net('reset', io('RESET'), p('state', 'RESET')),
      net('q', p('state', 'Q'), io('Q')),
    ],
  )
  const lanes = [0, 1, 2, 3]
  add(
    'SHIFT',
    'Logical shifter',
    ports(['A', 'RIGHT'], ['Y']).map((q) => ({ ...q, width: q.id === 'RIGHT' ? 1 : 4 })),
    [
      use('SPLIT4', 'split'),
      use('JOIN4', 'join'),
      use('FIXED0', 'zero'),
      ...lanes.map((i) => use('MUX2', 'm' + i)),
    ],
    [
      net('a', io('A'), p('split', 'BUS')),
      net('y', p('join', 'BUS'), io('Y')),
      net('dir', io('RIGHT'), ...lanes.map((i) => p('m' + i, 'S'))),
      net('fill', p('zero', 'Y'), p('m0', 'D0'), p('m3', 'D1')),
      ...lanes.flatMap((i) => [
        net(
          'b' + i,
          p('split', 'B' + i),
          ...(i > 0 ? [p('m' + (i - 1), 'D1')] : []),
          ...(i < 3 ? [p('m' + (i + 1), 'D0')] : []),
        ),
        net('y' + i, p('m' + i, 'Y'), p('join', 'B' + i)),
      ]),
    ],
  )
}
