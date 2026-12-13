import { it, expect } from 'vitest'
import { word, parseWord, calculate, widths, resize } from '../src/learn/domain/numbers'
for (const width of widths) {
  it('round trips signed boundaries and unsigned patterns at ' + width + ' bits', () => {
    const m = 2 ** width
    for (const n of [0, 1, m / 2 - 1, m / 2, m - 1]) {
      const w = word(n, width)
      expect(w.signed).toBe(n < m / 2 ? n : n - m)
      expect(parseWord(w.binary, 2, width)).toBe(n)
      expect(parseWord(w.hex.toLowerCase(), 16, width)).toBe(n)
      expect(parseWord(String(w.signed), 10, width, true)).toBe(n)
      expect(w.bits.reduce((sum, b) => sum + b.weight * Number(b.digit), 0)).toBe(n)
    }
    for (const n of [-m / 2 - 1, m / 2]) expect(parseWord(String(n), 10, width, true)).toBeNull()
    expect(parseWord(String(m), 10, width)).toBeNull()
  })
}
it('rejects invalid digits and narrows to the low bits', () => {
  for (const bad of ['', '2', '011x', '1.0', '-1']) expect(parseWord(bad, 2, 4)).toBeNull()
  expect(parseWord('FG', 16, 8)).toBeNull()
  expect(resize(250, 4)).toBe(10)
  expect(word(0, 4).bits[0]!.toggled).toBe(8)
  expect(() => word(16, 4)).toThrow()
})
for (const op of ['add', 'subtract'] as const)
  it('checks all four-bit ' + op + ' results, flags and overflow', () => {
    for (let a = 0; a < 16; a++)
      for (let b = 0; b < 16; b++) {
        const r = calculate(a, b, 4, op)
        const sign = op === 'add' ? 1 : -1
        const signed = (a > 7 ? a - 16 : a) + sign * (b > 7 ? b - 16 : b)
        expect(r.result.unsigned).toBe((a + sign * b + 16) % 16)
        expect(r.flag).toBe(Number(op === 'add' ? a + b >= 16 : a < b))
        expect(r.overflow).toBe(signed < -8 || signed > 7)
        expect(
          r.steps
            .map((s) => s.digit)
            .reverse()
            .join(''),
        ).toBe(r.result.binary)
      }
  })
