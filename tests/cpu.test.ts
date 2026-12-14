import { it, expect } from 'vitest'
import { library } from '../src/library/catalog'
import { assemble, programs, hex } from '../src/cpu/isa'
import { Machine } from '../src/cpu/machine'
const { registry } = library()
const image = (src: string) => assemble(src).map((l) => l.value)
const cpu = (src: string) => new Machine(registry, image(src))
it('assembles forward and backward labels and reloads exact binary words', () => {
  const words = image('JMP end\nstart: LDI R1, 0xFE ; comment\nend: JNZ start\nHALT')
  expect(words).toEqual([0xb002, 0x14fe, 0xd001, 0xf000])
  expect(assemble(words.map((n) => hex(n, 4)).join(' '), true).map((l) => l.value)).toEqual(words)
})
it('fetches, breaks before execution, loops, writes and reads RAM, then halts', () => {
  const m = cpu(programs[0]!.source)
  m.cycle()
  expect([m.executing, m.ir, m.pc]).toEqual([true, 0x1000, 0])
  m.step()
  expect(m.pc).toBe(1)
  expect(m.run(50, new Set([6]))).toBe('breakpoint')
  expect(m.registers).toEqual([15, 0, 1, 0])
  expect(m.memory?.[3]).toBe(0)
  m.cycle()
  expect(m.memory?.[3]).toBe(0)
  m.cycle()
  expect(m.memory?.[3]).toBe(15)
  expect(m.run(5)).toBe('halted')
  expect(m.registers[3]).toBe(15)
  const state = m.state
  m.step()
  expect(m.state).toBe(state)
  m.reset()
  expect(m.memory).toEqual(Array(16).fill(0))
  expect(m.registers).toEqual([0, 0, 0, 0])
})
it.each([
  'ADD R4, R1',
  'LDI R0, -1',
  'LDI R1, 256',
  'LOAD R2, 16',
  'STORE R1, 1.5',
  'JMP missing',
  'a: NOP\nA: NOP',
  'HALT 0',
  'BAD',
  'NOP\n'.repeat(257),
])('diagnoses invalid assembly %#', (src) => {
  expect(() => image(src)).toThrow(/Line/)
})
it('rejects invalid images and fills empty ROM with HALT', () => {
  for (const bad of ['F001', '3AFF', '0x1', 'xyz'])
    expect(() => assemble(bad, true)).toThrow(/Line/)
  expect(() => new Machine(registry, [])).toThrow()
  expect(() => new Machine(registry, [65536])).toThrow()
  const m = cpu('NOP')
  expect(m.run(4)).toBe('halted')
  expect(m.pc).toBe(1)
})
it('supports independent ROMs and custom programs without mutating earlier snapshots', () => {
  const a = cpu(programs[1]!.source),
    b = cpu(programs[2]!.source)
  const state = a.state
  expect(b.run(20)).toBe('halted')
  expect(a.run(20)).toBe('halted')
  expect(a.flags).toEqual({ z: 1, c: 1 })
  expect(a.registers[2]).toBe(0)
  expect(b.memory?.[15]).toBe(10)
  expect(a.memory?.[15]).toBe(0)
  expect(state.outputs.R1).toEqual(Array(8).fill(0))
})
it('executes logic, unsigned comparisons and jumps without writing back CMP', () => {
  const m = cpu(
    'LDI R0, 3\nLDI R1, 5\nSUB R0, R1\nMOV R2, R0\nOR R2, R1\nXOR R2, R1\nCMP R2, R2\nJZ end\nLDI R3, 5\nend: HALT',
  )
  m.run(3)
  expect(m.flags).toEqual({ z: 0, c: 0 })
  expect(m.registers[0]).toBe(254)
  expect(m.run(20)).toBe('halted')
  expect(m.registers).toEqual([254, 5, 250, 0])
  expect(m.flags).toEqual({ z: 1, c: 1 })
})
it('limits infinite loops and wraps the PC', () => {
  const m = cpu('loop: JMP loop')
  expect(m.run(5)).toBe('limit')
  expect(m.cycles).toBe(10)
  const a = new Machine(registry, [0xb0ff, ...Array(255).fill(0)])
  a.run(2)
  expect(a.pc).toBe(0)
})
