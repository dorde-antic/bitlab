import { type ComponentRegistry } from '../engine/registry'
import type { Connection, Net, Port } from '../engine/model'
import { cells, registers, contract, registerParts } from './parts'
import { pin, boundary as io } from '../components/netlist'

export const cpuRef = { id: 'CPU8', version: 1 }
export const cpuPorts = contract(
  { CLK: 1, RESET: 1 },
  { PC: 8, IR: 16, EXEC: 1, HALT: 1, R0: 8, R1: 8, R2: 8, R3: 8, Z: 1, C: 1 },
)
export function compatible(ports: readonly Port[]) {
  return (
    ports.length === cpuPorts.length &&
    cpuPorts.every((p) =>
      ports.some((q) => p.id === q.id && p.direction === q.direction && p.width === q.width),
    )
  )
}
export function compose(
  r: ComponentRegistry,
  partsRegistry: ComponentRegistry,
  id: string,
  name: string,
  ports: Port[],
  parts: Record<string, string>,
  wiring: Record<string, string[]>,
) {
  const endpoint = (spec: string): Connection => {
    const [part, port] = spec.split('.')
    return port ? pin(part!, port) : io(part!)
  }
  const nets: Net[] = Object.entries(wiring).map(([source, targets]) => ({
    id: source,
    driver: endpoint(source),
    sinks: targets.map(endpoint),
  }))
  const instances = Object.entries(parts).map(([label, type]) =>
    partsRegistry.instantiate({ id: type, version: 1 }, label),
  )
  r.register({ id, name, version: 1, kind: 'composite', ports, circuit: { instances, nets } })
}
export function registerProcessor(r: ComponentRegistry) {
  registerParts(r)
  compose(
    r,
    r,
    'ALU8',
    '8-bit ALU',
    contract({ A: 8, B: 8, OP: 4 }, { Y: 8, Z: 1, C: 1 }),
    { prepare: 'NEGATE_B', adder: 'ADD8', select: 'RESULT8' },
    {
      A: ['adder.A', 'select.A'],
      B: ['prepare.B', 'select.B'],
      OP: ['prepare.OP', 'select.OP'],
      'prepare.Y': ['adder.B'],
      'prepare.SUB': ['adder.CARRY_IN'],
      'adder.SUM': ['select.SUM'],
      'adder.CARRY_OUT': ['select.CIN'],
      'select.Y': ['Y'],
      'select.Z': ['Z'],
      'select.C': ['C'],
    },
  )
  const clock = ['phase', 'pc', 'ir', 'flags', 'rf', 'ram']
  compose(
    r,
    r,
    cpuRef.id,
    'BitLab 8-bit CPU',
    cpuPorts,
    {
      phase: 'TFF',
      fetch: 'NOT',
      running: 'NOT',
      pc: 'PC8',
      rom: 'ROM256',
      ir: 'IR16',
      control: 'CONTROL',
      rf: 'RF4',
      left: 'RF4_READ',
      right: 'RF4_READ',
      alu: 'ALU8',
      flags: 'FLAGS',
      ram: 'RAM16',
      read: 'RAM16_READ',
      write: 'WRITEBACK',
    },
    {
      CLK: clock.map((k) => k + '.CLK'),
      RESET: clock.map((k) => k + '.RESET'),
      'phase.Q': ['EXEC', 'fetch.A', 'control.EXEC'],
      'fetch.Y': ['ir.EN'],
      'running.Y': ['phase.T'],
      'pc.PC': ['PC', 'rom.ADDR'],
      'rom.DATA': ['ir.DATA'],
      'ir.IR': ['IR', 'control.IR'],
      'control.RD': ['rf.ADDR', 'left.ADDR'],
      'control.RS': ['right.ADDR'],
      'control.WE': ['rf.WE'],
      'control.IMM': ['pc.TARGET', 'write.IMM'],
      'control.OP': ['alu.OP'],
      'control.SEL': ['write.SEL'],
      'control.ADDR': ['ram.ADDR', 'read.ADDR'],
      'control.STORE': ['ram.WE'],
      'control.FLAGS': ['flags.EN'],
      'control.JUMP': ['pc.JUMP'],
      'control.ADV': ['pc.EN'],
      'control.HALT': ['HALT', 'running.A'],
      ...Object.fromEntries(registers.map((k) => ['rf.' + k, [k, 'left.' + k, 'right.' + k]])),
      'left.Y': ['alu.A', 'ram.DATA'],
      'right.Y': ['alu.B', 'write.SRC'],
      'alu.Y': ['write.ALU'],
      'alu.Z': ['flags.ZERO'],
      'alu.C': ['flags.CARRY'],
      'flags.Z': ['Z', 'control.Z'],
      'flags.C': ['C', 'control.C'],
      ...Object.fromEntries(cells.map((k) => ['ram.' + k, ['read.' + k]])),
      'read.Y': ['write.MEM'],
      'write.Y': ['rf.DATA'],
    },
  )
}
