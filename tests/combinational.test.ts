import { portsOf } from '../src/engine/model'
import { it, expect } from 'vitest'
import { createRegistry } from '../src/components/gates'
import { truthTable } from '../src/engine/simulate'
const registry = createRegistry()
const cases: Record<string, (...bits: number[]) => number[]> = {
  MUX2: (a, b, s) => [s ? b : a],
  MUX4: (a, b, c, d, h, l) => [[a, b, c, d][2 * h + l]!],
  DEMUX2: (d, s) => (s ? [0, d] : [d, 0]),
  DECODER2: (h, l) => [0, 1, 2, 3].map((i) => Number(i === 2 * h + l)),
  ENCODER4: (_, a, b, c) => [Number(b + c > 0), Number(a + c > 0)],
  EQUAL1: (a, b) => [Number(a === b)],
  COMPARE1: (a, b) => [Number(a < b), Number(a === b), Number(a > b)],
  HALF_SUB: (a, b) => [Math.abs(a - b), Number(a < b)],
  FULL_SUB: (a, b, c) => [(a - b - c + 2) % 2, Number(a < b + c)],
}
for (const [id, expected] of Object.entries(cases)) {
  const instance = registry.instantiate({ id, version: 1 }, id)
  const rows = truthTable(registry, instance)
  it(id + ' exhaustively implements its specification', () => {
    expect(rows.length).toBe(2 ** expected.length)
    const outputs = portsOf(registry.resolve(instance.definition).definition, 'output')
    for (const row of rows)
      expect(outputs.map((p) => row.outputs[p.id]![0])).toEqual(
        expected(...Object.values(row.inputs).flat()),
      )
  })
}
it('builds a 4-way selector from three registered selectors', () => {
  const d = registry.resolve({ id: 'MUX4', version: 1 }).definition
  expect(d.kind === 'composite' && d.circuit.instances.map((i) => i.definition.id)).toEqual([
    'MUX2',
    'MUX2',
    'MUX2',
  ])
})
