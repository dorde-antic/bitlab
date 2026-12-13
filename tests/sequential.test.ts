import { it, expect } from 'vitest'
import { library } from '../src/library/catalog'
import { Simulation, truthTable } from '../src/engine/simulate'
import { type Bit, portsOf, type Signals } from '../src/engine/model'
import { word } from '../src/components/buses'
import { layout } from '../src/learn/layout'
const { registry } = library()
const root = (id: string) => registry.instantiate({ id, version: 1 }, 'test')
function run(id: string, patch: Signals = {}) {
  const def = registry.resolve(root(id).definition).definition
  const inputs = Object.fromEntries(portsOf(def, 'input').map((p) => [p.id, word(0, p.width)]))
  return new Simulation(registry, root(id), { ...inputs, ...patch })
}
function pulse(s: Simulation, patch: Signals = {}) {
  s.update({ ...patch, CLK: [0] })
  return s.update({ CLK: [1] }).outputs
}
it('counts enabled rising edges, wraps, holds and synchronously resets', () => {
  const s = run('COUNT4', { CLK: [1], EN: [1] })
  expect(s.state.outputs.Q).toEqual(word(0, 4))
  for (let i = 1; i <= 17; i++) expect(pulse(s).Q).toEqual(word(i, 4))
  expect(pulse(s, { EN: [0] }).Q).toEqual(word(1, 4))
  expect(s.update({ RESET: [1] }).outputs.Q).toEqual(word(1, 4))
  expect(pulse(s).Q).toEqual(word(0, 4))
  expect(s.tick).toBe(39)
  s.reset()
  expect(s.tick).toBe(0)
  expect(() => truthTable(registry, root('COUNT4'))).toThrow(/timing/)
})
it('shifts one stage per edge and keeps old snapshots stable', () => {
  const s = run('SHIFT4')
  const first = pulse(s, { SERIAL: [1] })
  for (const i of [2, 4, 8, 0]) expect(pulse(s, { SERIAL: [0] }).Q).toEqual(word(i, 4))
  expect(first.Q).toEqual([1, 0, 0, 0])
})
it('loads parallel data and tracks odd parity', () => {
  const r = run('REG4'),
    f = run('PARITY')
  expect(pulse(r, { LOAD: [1], BUS: word(9, 4) }).Q).toEqual(word(9, 4))
  expect(pulse(r, { LOAD: [0], BUS: word(3, 4) }).Q).toEqual(word(9, 4))
  for (const [data, odd] of [
    [1, 1],
    [0, 1],
    [1, 0],
  ] as const)
    expect(pulse(f, { DATA: [data] }).ODD).toEqual([odd])
})
it('gates transparent latches and gives reset priority', () => {
  const s = run('D_LATCH', { D: [1], EN: [1] })
  expect(s.state.outputs.Q).toEqual([1])
  expect(s.update({ EN: [0], D: [0] }).outputs.Q).toEqual([1])
  expect(s.update({ RESET: [1] }).outputs.Q).toEqual([0])
})
it.each(['SR_LATCH', 'SRFF'])('rejects invalid %s samples atomically', (id) => {
  const s = run(id)
  const before = s.state
  expect(() => s.update({ S: [1], R: [1], ...(id === 'SRFF' ? { CLK: [1] } : {}) })).toThrow(
    /together/,
  )
  expect(s.state).toBe(before)
  expect(s.tick).toBe(0)
})
it('exhausts transition tables for each prior state', () => {
  const bits: Bit[] = [0, 1]
  for (const q of bits)
    for (const a of bits)
      for (const b of bits) {
        for (const [id, patch, expected] of [
          ['DFF', { D: [a] }, a],
          ['TFF', { T: [a] }, q ^ a],
          ['JKFF', { J: [a], K: [b] }, q ? 1 - b : a],
        ] as const) {
          const s = run(id)
          pulse(s, id === 'JKFF' ? { J: [q] } : id === 'DFF' ? { D: [q] } : { T: [q] })
          expect(pulse(s, patch).Q).toEqual([expected])
          expect(pulse(s, { RESET: [1] }).Q).toEqual([0])
        }
        if (a && b) continue
        for (const id of ['SR_LATCH', 'SRFF']) {
          const s = run(id)
          const set = (v: Signals) => (id === 'SRFF' ? pulse(s, v) : s.update(v).outputs)
          set({ S: [q] })
          expect(set({ S: [a], R: [b] }).Q).toEqual([a ? 1 : b ? 0 : q])
        }
      }
})
it('routes feedback around storage without recursive layout', () => {
  for (const id of ['COUNT4', 'REG4', 'PARITY']) {
    const d = registry.resolve(root(id).definition).definition
    if (d.kind === 'composite')
      expect(layout(d, registry).blocks).toHaveLength(d.circuit.instances.length)
  }
})
