import { compose } from '../cpu/processor'
import { contract, registers } from '../cpu/parts'
import type { ComponentRegistry } from '../engine/registry'

export function processorExamples(r: ComponentRegistry, parts: ComponentRegistry) {
  const ports = (id: string) => [...parts.resolve({ id, version: 1 }).definition.ports]
  compose(
    r,
    parts,
    'DUAL_READ',
    'Dual-read register file',
    contract(
      { WE: 1, ADDR: 2, DATA: 8, LEFT: 2, RIGHT: 2, CLK: 1, RESET: 1 },
      { A: 8, B: 8, ...Object.fromEntries(registers.map((k) => [k, 8])) },
    ),
    { bank: 'RF4', left: 'RF4_READ', right: 'RF4_READ' },
    {
      WE: ['bank.WE'],
      ADDR: ['bank.ADDR'],
      DATA: ['bank.DATA'],
      CLK: ['bank.CLK'],
      RESET: ['bank.RESET'],
      LEFT: ['left.ADDR'],
      RIGHT: ['right.ADDR'],
      'left.Y': ['A'],
      'right.Y': ['B'],
      ...Object.fromEntries(registers.map((k) => ['bank.' + k, [k, 'left.' + k, 'right.' + k]])),
    },
  )
  compose(
    r,
    parts,
    'NEXT_PC',
    'Program counter from register',
    ports('PC8'),
    {
      state: 'REG8',
      increment: 'ADD8',
      zero: 'JOIN8',
      low: 'FIXED0',
      high: 'FIXED1',
      select: 'JOIN2',
      mux: 'WRITEBACK',
    },
    {
      CLK: ['state.CLK'],
      RESET: ['state.RESET'],
      EN: ['state.LOAD'],
      JUMP: ['select.B0'],
      TARGET: ['mux.IMM', 'mux.MEM', 'mux.SRC'],
      'low.Y': ['select.B1', ...Array.from({ length: 8 }, (_, i) => 'zero.B' + i)],
      'zero.BUS': ['increment.B'],
      'high.Y': ['increment.CARRY_IN'],
      'state.Q': ['PC', 'increment.A'],
      'increment.SUM': ['mux.ALU'],
      'select.BUS': ['mux.SEL'],
      'mux.Y': ['state.BUS'],
    },
  )
  compose(
    r,
    parts,
    'FETCH16',
    'Instruction fetch',
    contract({ ADDR: 8, EN: 1, CLK: 1, RESET: 1 }, { IR: 16 }),
    { rom: 'ROM256', ir: 'IR16' },
    {
      ADDR: ['rom.ADDR'],
      EN: ['ir.EN'],
      CLK: ['ir.CLK'],
      RESET: ['ir.RESET'],
      'rom.DATA': ['ir.DATA'],
      'ir.IR': ['IR'],
    },
  )
  const gated = ['WE', 'STORE', 'FLAGS', 'JUMP', 'ADV', 'HALT']
  const control = ports('CONTROL')
  compose(
    r,
    parts,
    'STROBES',
    'Execute control',
    control,
    { decoder: 'DECODE16', ...Object.fromEntries(gated.map((k) => ['enable' + k, 'AND'])) },
    {
      IR: ['decoder.IR'],
      Z: ['decoder.Z'],
      C: ['decoder.C'],
      EXEC: gated.map((k) => 'enable' + k + '.B'),
      ...Object.fromEntries(
        control
          .filter((p) => p.direction === 'output')
          .map(({ id }) => ['decoder.' + id, [gated.includes(id) ? 'enable' + id + '.A' : id]]),
      ),
      ...Object.fromEntries(gated.map((k) => ['enable' + k + '.Y', [k]])),
    },
  )
}
