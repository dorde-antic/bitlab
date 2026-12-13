import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { library, bundle, readLibrary } from '../src/library/catalog'
import { publish } from '../src/library/revisions'
import { Monitor } from '../src/editor/runtime'
import { timingSample } from '../src/editor/samples'
import { Timing } from '../src/editor/Timing'
import { connect, empty, move, pin, place, toggle } from '../src/editor/document'
import { encodeDrawing, decodeDrawing } from '../src/editor/codec'
import { Simulation } from '../src/engine/simulate'
import { word } from '../src/components/buses'
import { ports, net, pin as at, boundary as io } from '../src/components/netlist'
import { hasStorage } from '../src/engine/registry'
import { buildCourse } from '../src/learn/content/components'
const base = library()
it.each(['COUNT4', 'SHIFT4'])(
  'captures settled %s probe history and resets without persisting runtime',
  (id) => {
    const monitor = new Monitor(base.registry)
    let d = timingSample(base.registry, id)
    const clock = d.nodes.find((n) => n.label === 'CLK')!.id
    const probe = d.nodes.find((n) => n.label === 'Q')!.id
    const before = monitor.read(d)
    expect(before.sequential).toBe(true)
    for (let i = 0; i < 4; i++) {
      d = toggle(d, clock)
      monitor.read(d)
    }
    const reading = monitor.read(move(d, clock, { x: 10, y: 30 }))
    expect(reading.frames?.map((f) => f.signals[probe])).toEqual(
      [0, 1, 1, id === 'COUNT4' ? 2 : 3, id === 'COUNT4' ? 2 : 3].map((n) => word(n, 4)),
    )
    expect(before.frames).toHaveLength(1)
    const html = renderToStaticMarkup(<Timing active reading={reading} doc={d} apply={() => {}} />)
    expect(html).toContain('Inspect tick 4')
    expect(html).toContain('Step ↑')
    expect(
      monitor.read(decodeDrawing(encodeDrawing(d), base.registry)).state?.outputs[probe],
    ).toEqual(word(0, 4))
    for (let i = 0; i < 130; i++) {
      d = toggle(d, clock)
      monitor.read(d)
    }
    expect(monitor.read(d).frames).toHaveLength(128)
    expect(monitor.read(d, true).frames).toHaveLength(1)
  },
)
it('reloads a user-defined sequential block and keeps sibling instances independent', () => {
  const ref = { id: 'custom:timer', version: 1 }
  const saved = publish([], timingSample(base.registry, 'COUNT4'), 'Timers', ref.id)
  const { registry } = readLibrary(bundle(saved.entries, ref))
  registry.register({
    id: 'pair',
    name: 'Pair',
    version: 1,
    kind: 'composite',
    ports: ports(['A', 'B', 'CLK', 'RESET'], ['X', 'Y']).map((p) =>
      p.direction === 'output' ? { ...p, width: 4 } : p,
    ),
    circuit: {
      instances: ['a', 'b'].map((id) => registry.instantiate(ref, id)),
      nets: [
        ...['CLK', 'RESET'].map((k) => net(k, io(k), at('a', k), at('b', k))),
        net('a', io('A'), at('a', 'EN')),
        net('b', io('B'), at('b', 'EN')),
        net('x', at('a', 'Q'), io('X')),
        net('y', at('b', 'Q'), io('Y')),
      ],
    },
  })
  const root = registry.instantiate({ id: 'pair', version: 1 }, 'top')
  const s = new Simulation(registry, root, { A: [1], B: [0], CLK: [0], RESET: [0] })
  expect(s.update({ CLK: [1] }).outputs).toEqual({ X: word(1, 4), Y: word(0, 4) })
  s.update({ CLK: [0], B: [1] })
  expect(s.update({ CLK: [1] }).outputs).toEqual({ X: word(2, 4), Y: word(1, 4) })
  expect(s.reset().outputs).toEqual({ X: word(0, 4), Y: word(0, 4) })
  expect(hasStorage(registry, registry.resolve(ref).definition)).toBe(true)
  expect(JSON.stringify(buildCourse(registry))).not.toContain('custom:timer')
})
it('rejects a combinational loop even when a counter exists in the same graph', () => {
  let d = timingSample(base.registry, 'COUNT4')
  d = place(d, { id: 'NOT', version: 1 }, { x: 0, y: 0 }, base.registry)
  const id = d.nodes.at(-1)!.id
  d = connect(d, pin(id, 'Y'), pin(id, 'A'), base.registry)
  expect(new Monitor(base.registry).read(d).error).toMatch(/feedback/)
  expect(() => publish([], d, 'Test', 'custom:bad')).toThrow(/feedback/)
})
it('rejects transparent latch feedback and permits DFF feedback', () => {
  for (const id of ['D_LATCH', 'DFF']) {
    let d: import('../src/editor/document').Drawing = place(
      empty(),
      { id, version: 1 },
      { x: 0, y: 0 },
      base.registry,
    )
    d = place(d, 'zero', { x: 0, y: 0 }, base.registry)
    for (const k of ['RESET', id === 'DFF' ? 'CLK' : 'EN'])
      d = connect(d, pin(null, 'u2'), pin('u1', k), base.registry)
    d = connect(d, pin('u1', 'Q'), pin('u1', 'D'), base.registry)
    const r = new Monitor(base.registry).read(d)
    if (id === 'DFF') expect(r.state?.children.get('u1')?.outputs.Q).toEqual([0])
    else expect(r.error).toMatch(/feedback/)
  }
})
