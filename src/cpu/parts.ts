import { word, binary } from '../components/buses'
import type { ComponentRegistry } from '../engine/registry'
import type { Port, Signals, Evaluator, Signal } from '../engine/model'
import { decode, haltWord } from './isa'

type Widths = Record<string, number>
export function contract(inputs: Widths, outputs: Widths): Port[] {
  const side = (w: Widths, direction: Port['direction']) =>
    Object.entries(w).map(([id, width]) => ({ id, width, direction }))
  return [...side(inputs, 'input'), ...side(outputs, 'output')]
}
export const numberOf = (bits: Signal) => parseInt(binary(bits), 2)
const n = (s: Signals, k: string) => numberOf(s[k]!)
const flag = (v: unknown) => word(v ? 1 : 0, 1)
export const rom =
  (image: readonly number[]): Evaluator =>
  (s) => ({ DATA: word(image[n(s, 'ADDR')] ?? haltWord, 16) })
export const registers = ['R0', 'R1', 'R2', 'R3']
export const cells = Array.from({ length: 16 }, (_, i) => 'M' + i)
export function registerParts(r: ComponentRegistry) {
  function logic(id: string, name: string, inputs: Widths, outputs: Widths, evaluate: Evaluator) {
    r.register(
      { id, version: 1, kind: 'primitive', name, ports: contract(inputs, outputs) },
      evaluate,
    )
  }
  function edge(
    id: string,
    name: string,
    inputs: Widths,
    outputs: Widths,
    next: (s: Signals, q: Signals) => Signals,
  ) {
    const clear = () => Object.fromEntries(Object.entries(outputs).map(([k, w]) => [k, word(0, w)]))
    r.register(
      {
        id,
        version: 1,
        kind: 'primitive',
        timing: 'edge',
        name,
        ports: contract({ ...inputs, CLK: 1, RESET: 1 }, outputs),
      },
      clear,
      (s, before) =>
        !before
          ? clear()
          : n(before.inputs, 'CLK') || !n(s, 'CLK')
            ? before.outputs
            : n(s, 'RESET')
              ? clear()
              : next(s, before.outputs),
    )
  }
  logic('ROM256', 'Program ROM', { ADDR: 8 }, { DATA: 16 }, rom([]))
  edge('PC8', 'Program counter', { EN: 1, JUMP: 1, TARGET: 8 }, { PC: 8 }, (s, q) =>
    n(s, 'EN') ? { PC: n(s, 'JUMP') ? s.TARGET! : word(n(q, 'PC') + 1, 8) } : q,
  )
  edge('IR16', 'Instruction register', { EN: 1, DATA: 16 }, { IR: 16 }, (s, q) =>
    n(s, 'EN') ? { IR: s.DATA! } : q,
  )
  edge('FLAGS', 'Flags register', { EN: 1, ZERO: 1, CARRY: 1 }, { Z: 1, C: 1 }, (s, q) =>
    n(s, 'EN') ? { Z: s.ZERO!, C: s.CARRY! } : q,
  )
  function bank(id: string, name: string, keys: string[], width: number) {
    const columns = Object.fromEntries(keys.map((k) => [k, 8]))
    edge(id, name, { WE: 1, ADDR: width, DATA: 8 }, columns, (s, q) =>
      n(s, 'WE') ? { ...q, [keys[n(s, 'ADDR')]!]: s.DATA! } : q,
    )
    logic(id + '_READ', name + ' read port', { ADDR: width, ...columns }, { Y: 8 }, (s) => ({
      Y: s[keys[n(s, 'ADDR')]!]!,
    }))
  }
  bank('RF4', 'Register file', registers, 2)
  bank('RAM16', 'Data RAM', cells, 4)
  const controlOutputs = {
    RD: 2,
    RS: 2,
    IMM: 8,
    ADDR: 4,
    OP: 4,
    SEL: 2,
    WE: 1,
    STORE: 1,
    FLAGS: 1,
    JUMP: 1,
    ADV: 1,
    HALT: 1,
  }
  const control: Evaluator = (s) => {
    const { op, rd, rs, imm } = decode(n(s, 'IR'))
    const active = n(s, 'EXEC')
    const branch = { always: true, zero: !!n(s, 'Z'), nonzero: !n(s, 'Z'), carry: !!n(s, 'C') }
    return {
      RD: word(rd, 2),
      RS: word(rs, 2),
      IMM: word(imm, 8),
      ADDR: word(imm, 4),
      OP: word(op.operation ?? 0, 4),
      SEL: word(op.write ? { alu: 0, imm: 1, memory: 2, source: 3 }[op.write] : 0, 2),
      WE: flag(active && op.write),
      STORE: flag(active && op.store),
      FLAGS: flag(active && op.operation !== undefined),
      JUMP: flag(active && op.branch && branch[op.branch]),
      ADV: flag(active && !op.halt),
      HALT: flag(active && op.halt),
    }
  }

  logic('CONTROL', 'Instruction decoder', { IR: 16, EXEC: 1, Z: 1, C: 1 }, controlOutputs, control)
  logic('DECODE16', 'Ungated instruction decoder', { IR: 16, Z: 1, C: 1 }, controlOutputs, (s) =>
    control({ ...s, EXEC: [1] }),
  )
  logic(
    'WRITEBACK',
    'Writeback MUX',
    { ALU: 8, IMM: 8, MEM: 8, SRC: 8, SEL: 2 },
    { Y: 8 },
    (s) => ({ Y: [s.ALU!, s.IMM!, s.MEM!, s.SRC!][n(s, 'SEL')]! }),
  )
  logic('NEGATE_B', 'Subtract input', { B: 8, OP: 4 }, { Y: 8, SUB: 1 }, (s) => {
    const sub = n(s, 'OP') === 1
    return { Y: sub ? word(~n(s, 'B'), 8) : s.B!, SUB: flag(sub) }
  })
  logic(
    'RESULT8',
    'ALU result selector',
    { A: 8, B: 8, OP: 4, SUM: 8, CIN: 1 },
    { Y: 8, Z: 1, C: 1 },
    (s) => {
      const a = n(s, 'A'),
        b = n(s, 'B'),
        op = n(s, 'OP')
      const result = [n(s, 'SUM'), n(s, 'SUM'), a & b, a | b, a ^ b][op] ?? 0
      return { Y: word(result, 8), Z: flag(result === 0), C: flag(op <= 1 && n(s, 'CIN')) }
    },
  )
}
