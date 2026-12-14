import { word } from '../components/buses'
import { Machine } from '../cpu/machine'
import { assemble, decode } from '../cpu/isa'
import { check, type DefinitionRef, type Signal, type Signals } from '../engine/model'
import type { Resolver } from '../engine/registry'
import type { Report } from './bench'

interface ProgramCase {
  initial: Record<string, number>
  expected: Record<string, number>
  loop?: boolean
}
export interface AssemblySuite {
  kind: 'assembly'
  starter: string
  solution: string
  budget: number
  rows: ProgramCase[]
}

function bytes(values: Record<string, number>): Signals {
  return Object.fromEntries(Object.entries(values).map(([id, value]) => [id, word(value, 8)]))
}

export function gradeAssembly(
  suite: AssemblySuite,
  source: string,
  registry: Resolver,
  ref: DefinitionRef,
): Report {
  const report: Report = { total: suite.rows.length, passed: 0, failures: [] }
  for (const [index, row] of suite.rows.entries()) {
    const setup = Object.entries(row.initial).map(([reg, value]) => 'LDI ' + reg + ', ' + value)
    // Reserve addresses before resolving labels so the learner's line numbers stay intact.
    const prefix = setup.map((line) => assemble(line)[0]!.value)
    const lines = assemble(source, false, prefix.length)
    const image = [...prefix, ...lines.map((l) => l.value)]
    check(
      lines.some((l) => decode(l.value).op.halt),
      'signal',
      'Include an explicit HALT instruction.',
    )
    const cpu = new Machine(registry, image, ref)
    for (let i = 0; i < prefix.length; i++) cpu.step()
    check(
      cpu.pc === prefix.length &&
        Object.entries(row.initial).every(
          ([reg, value]) => cpu.registers[Number(reg.slice(1))] === value,
        ),
      'signal',
      'CPU failed to load test inputs. Check the processor wiring.',
    )
    let loop = false
    for (let i = 0; i < suite.budget && !cpu.halted; i++) {
      const pc = cpu.pc
      if (pc < prefix.length || pc >= image.length) break
      const op = image[pc]
      cpu.step()
      if (op !== undefined && decode(op).op.branch && cpu.pc < pc && cpu.pc >= prefix.length)
        loop = true
    }
    const expected: Record<string, Signal> = { ...bytes(row.expected), HALT: [1] }
    const actual: Record<string, Signal> = {}
    for (const id of Object.keys(row.expected)) {
      const value = id.startsWith('RAM') ? cpu.memory?.[Number(id.slice(3))] : cpu.state.outputs[id]
      check(value !== undefined, 'signal', 'Cannot inspect ' + id + ' on this processor.')
      actual[id] = typeof value === 'number' ? word(value, 8) : value
    }
    actual.HALT = [
      cpu.halted && image[cpu.pc] !== undefined && decode(image[cpu.pc]!).op.halt ? 1 : 0,
    ]
    if (row.loop) {
      expected.LOOP = [1]
      actual.LOOP = [loop ? 1 : 0]
    }
    const outputs = Object.keys(expected).filter(
      (k) => expected[k]!.join('') !== actual[k]!.join(''),
    )
    if (!outputs.length) report.passed++
    else if (report.failures.length < 20)
      report.failures.push({
        row: index + 1,
        inputs: bytes(row.initial),
        expected,
        actual,
        outputs,
      })
  }
  return report
}
