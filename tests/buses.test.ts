import { expect, it } from 'vitest'
import { createRegistry } from '../src/components/gates'
import { registerBuses, word, widths } from '../src/components/buses'
import { Simulation, simulate } from '../src/engine/simulate'
const registry = createRegistry()
registerBuses(registry)
const root = (id: string) => registry.instantiate({ id, version: 1 }, 'test')
it('connects each B0 to the least significant bit', () => {
  for (const w of widths.slice(1))
    for (let i = 0; i < w; i++) {
      const BUS = word(2 ** i, w)
      const bits = simulate(registry, root('SPLIT' + w), { BUS }).outputs
      expect(bits['B' + i]).toEqual([1])
      expect(simulate(registry, root('JOIN' + w), bits).outputs.BUS).toEqual(BUS)
    }
})
it.each([4, 8])('propagates carries across %i bits', (w) => {
  const session = new Simulation(registry, root('ADD' + w), {
    A: word(0, w),
    B: word(0, w),
    CARRY_IN: [0],
  })
  const values =
    w === 4 ? Array.from({ length: 16 }, (_, i) => i) : [0, 1, 15, 16, 63, 127, 128, 240, 254, 255]
  for (const a of values)
    for (const b of values)
      for (const c of [0, 1] as const) {
        const sum = a + b + c
        expect(session.update({ A: word(a, w), B: word(b, w), CARRY_IN: [c] }).outputs).toEqual({
          SUM: word(sum, w),
          CARRY_OUT: [sum >> w],
        })
      }
})
it('checks every ALU vector and masks carry for logic operations', () => {
  const session = new Simulation(registry, root('ALU4'), {
    A: word(0, 4),
    B: word(0, 4),
    OP: word(0, 2),
  })
  for (let a = 0; a < 16; a++)
    for (let b = 0; b < 16; b++)
      for (let op = 0; op < 4; op++) {
        const result = [a + b, a & b, a | b, a ^ b][op]!
        expect(session.update({ A: word(a, 4), B: word(b, 4), OP: word(op, 2) }).outputs).toEqual({
          Y: word(result, 4),
          CARRY: [result >> 4],
        })
      }
})
