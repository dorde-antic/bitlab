import { course, example } from '../src/challenges/course'
import { grade } from '../src/challenges/bench'

import { expect, it } from 'vitest'
import { library } from '../src/library/catalog'
import { connect, empty, pin, place, toggle, type Drawing } from '../src/editor/document'
import { buildSession, sources } from '../src/editor/runtime'
import { scene } from '../src/editor/geometry'
import { DebugSession } from '../src/cpu/debugger'

const { registry } = library()
function chain() {
  let doc: Drawing = place(empty(), 'switch', { x: 0, y: 0 }, registry)
  let driver = pin(null, 'u1')
  for (let i = 1; i <= 499; i++) {
    const probe = i === 499
    doc = place(doc, probe ? 'probe' : { id: 'NOT', version: 1 }, { x: i * 220, y: 0 }, registry)
    const id = doc.nodes.at(-1)!.id
    doc = connect(doc, driver, probe ? pin(null, id) : pin(id, 'A'), registry)
    driver = pin(id, 'Y')
  }
  return doc
}
const profiling = import.meta.env.MODE === 'benchmark'
function measure(label: string, run: () => void) {
  for (let i = 0; i < (profiling ? 5 : 0); i++) run()
  const times = Array.from({ length: profiling ? 40 : 3 }, () => {
    const start = performance.now()
    run()
    return performance.now() - start
  }).sort((a, b) => a - b)
  if (profiling)
    console.log(label, 'median / p95 (ms)', times[19]!.toFixed(2), times[37]!.toFixed(2))
}

it('benchmark covers 500 editor parts, full propagation and a processor instruction', () => {
  const doc = chain()
  const inputs = [sources(doc), sources(toggle(doc, 'u1'))]
  let simulation = buildSession(doc, registry)
  let size = 0
  measure('Geometry', () => {
    size = scene(doc, registry).wires.length
  })
  expect(size).toBe(499)
  measure('Initialization', () => {
    simulation = buildSession(doc, registry)
  })
  let bit = 0
  measure('Input change', () => {
    bit = 1 - bit
    simulation.update(inputs[bit]!)
    if (simulation.state.outputs.u500?.[0] !== bit) throw Error('Incorrect propagation')
  })
  const cpu = new DebugSession(registry, 'loop: JMP loop')
  measure('Instruction', () => cpu.step())
  expect(cpu.machine.cycles).toBe(profiling ? 90 : 6)
})

it('benchmark covers exhaustive ALU grading', () => {
  const { challenges, resolver } = course(registry)
  const c = challenges.find((c) => c.id === 'C09')!
  const doc = example(c, resolver)
  const start = performance.now()
  const report = grade(c, doc, resolver)
  if (profiling) console.log('1024 vectors (ms)', (performance.now() - start).toFixed(2))
  expect(report.passed).toBe(1024)
})
