import { it, expect } from 'vitest'
import { library, bundle, readLibrary } from '../src/library/catalog'
import { publish } from '../src/library/revisions'
import { connect, pin, place, empty, type Drawing } from '../src/editor/document'
import { expand } from '../src/editor/expand'
import { encodeDrawing, decodeDrawing } from '../src/editor/codec'
import { evaluateJob } from '../src/challenges/job'
import { DebugSession, processors } from '../src/cpu/debugger'
import { cpuRef } from '../src/cpu/processor'

it('wires a half adder from scratch, reloads it and runs a CPU using eight nested full adders', () => {
  let catalog = library()
  const { registry } = catalog
  let doc: Drawing = { ...empty(), name: 'My half adder' }
  for (const [label, part, x, y] of [
    ['A', 'switch', 0, 0],
    ['B', 'switch', 0, 150],
    ['Sum gate', { id: 'XOR', version: 1 }, 240, 0],
    ['Carry gate', { id: 'AND', version: 1 }, 240, 150],
    ['SUM', 'probe', 500, 0],
    ['CARRY', 'probe', 500, 150],
  ] as const)
    doc = place(doc, part, { x, y }, registry, label)
  for (const [gate, probe] of [
    ['u3', 'u5'],
    ['u4', 'u6'],
  ] as const) {
    doc = connect(doc, pin(null, 'u1'), pin(gate, 'A'), registry)
    doc = connect(doc, pin(null, 'u2'), pin(gate, 'B'), registry)
    doc = connect(doc, pin(gate, 'Y'), pin(null, probe), registry)
  }
  const saved = decodeDrawing(encodeDrawing(doc), registry)
  let child = 'HALF_ADDER'
  let ref = { id: 'custom:half', version: 1 }
  catalog = publish([], saved, 'Lab', ref.id)
  for (const [id, count] of [
    ['FULL_ADDER', 2],
    ['ADD4', 4],
    ['ADD8', 2],
    ['ALU8', 1],
    [cpuRef.id, 1],
  ] as const) {
    const base = expand(registry.resolve({ id, version: 1 }).definition, registry)
    const nodes = base.nodes.map((n) =>
      typeof n.part !== 'string' && n.part.id === child ? { ...n, part: ref } : n,
    )
    expect(nodes.filter((n) => n.part === ref)).toHaveLength(count)
    const drawing = { ...base, nodes }
    if (id === 'FULL_ADDER') {
      const job = { entries: catalog.entries, doc: drawing, id: 'C04', text: '' }
      expect(evaluateJob(structuredClone(job))).toMatchObject({ report: { passed: 8, total: 8 } })
    }
    child = id
    ref = { id: 'custom:' + id, version: 1 }
    catalog = publish(catalog.entries, drawing, 'Lab', ref.id)
  }
  const restored = readLibrary(bundle(catalog.entries, ref))
  expect(restored.entries).toHaveLength(6)
  expect(processors(restored.registry).some((p) => p.id === ref.id)).toBe(true)
  const session = new DebugSession(restored.registry, undefined, false, ref)
  session.start()
  for (let i = 0; i < 30 && session.running; i++) session.advance()
  expect(session.status).toBe('Halted')
  expect(session.machine.memory?.[3]).toBe(15)
  expect(session.machine.registers).toEqual([15, 0, 1, 15])
})
