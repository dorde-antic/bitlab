import { describe, it, expect } from 'vitest'
import { createRegistry } from '../src/components/gates'
import { simulate, truthTable } from '../src/engine/simulate'
import type { Bit } from '../src/engine/model'

const registry = createRegistry()
// Independent expected vectors in ascending binary input order.
const expected = {
  AND: '0001',
  OR: '0111',
  NOT: '10',
  NAND: '1110',
  NOR: '1000',
  XOR: '0110',
  XNOR: '1001',
  BUFFER: '01',
}
for (const [id, vector] of Object.entries(expected)) {
  describe(id, () => {
    const instance = registry.instantiate({ id, version: 1 }, 'dut')
    const rows = truthTable(registry, instance)
    it('generates every input in binary order', () => {
      expect(rows.map((row) => Object.values(row.inputs).join(''))).toEqual(
        vector.length === 2 ? ['0', '1'] : ['00', '01', '10', '11'],
      )
    })
    Array.from(vector, (bit, index) => {
      const bits = index.toString(2).padStart(Math.log2(vector.length), '0')
      it(bits + ' → ' + bit, () => {
        const [a, b] = Array.from(bits, Number) as Bit[]
        const inputs = b === undefined ? { A: [a!] } : { A: [a!], B: [b] }
        expect(simulate(registry, instance, inputs).outputs).toEqual({ Y: [Number(bit)] })
        expect(rows[index]).toEqual({ inputs, outputs: { Y: [Number(bit)] } })
      })
    })
  })
}
