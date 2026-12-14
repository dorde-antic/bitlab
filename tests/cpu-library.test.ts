import { expect, it } from 'vitest'
import { library, bundle, readLibrary } from '../src/library/catalog'
import { publish } from '../src/library/revisions'
import { expand } from '../src/editor/expand'
import { cpuRef, compatible } from '../src/cpu/processor'
import { Machine } from '../src/cpu/machine'
import { programs, assemble } from '../src/cpu/isa'
import { layout } from '../src/learn/layout'
it('builds a CPU from editor parts including a custom ALU, reloads the bundle and executes a loop', () => {
  const { registry } = library()
  const alu = expand(registry.resolve({ id: 'ALU8', version: 1 }).definition, registry)
  const custom = publish([], alu, 'CPU', 'custom:alu')
  const d = expand(registry.resolve(cpuRef).definition, registry)
  const doc = {
    ...d,
    nodes: d.nodes.map((n) =>
      typeof n.part !== 'string' && n.part.id === 'ALU8'
        ? { ...n, part: { id: 'custom:alu', version: 1 } }
        : n,
    ),
  }
  const ref = { id: 'custom:core', version: 1 }
  const built = publish(custom.entries, doc, 'CPU', ref.id)
  const fresh = readLibrary(bundle(built.entries, ref))
  const m = new Machine(
    fresh.registry,
    assemble(programs[0]!.source).map((l) => l.value),
    ref,
  )
  expect(compatible(m.definition.ports)).toBe(true)
  expect(m.run(30)).toBe('halted')
  expect(m.registers).toEqual([15, 0, 1, 15])
  expect(m.memory?.[3]).toBe(15)
  const id = doc.nodes.find((n) => typeof n.part !== 'string' && n.part.id === 'custom:alu')!.id
  expect(m.state.children.get(id)?.children.size).toBe(3)
  if (m.definition.kind === 'composite')
    expect(layout(m.definition, m.resolver).blocks.length).toBeGreaterThan(10)
  expect(() => new Machine(registry, [0], { id: 'ALU8', version: 1 })).toThrow(/contract/)
})
