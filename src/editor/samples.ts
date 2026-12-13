import type { Resolver } from '../engine/registry'
import { connect, empty, pin, place, type Drawing, type Part } from './document'

// Sample documents exercise the same placement and wiring operations as a blank canvas.
export function sample(registry: Resolver, full = false): Drawing {
  let doc = { ...empty(), name: full ? 'Full adder' : 'Half adder' }
  const ids = new Map<string, string>()
  function add(label: string, part: Part, x: number, y: number) {
    doc = place(doc, part, { x, y }, registry, label)
    ids.set(label, doc.nodes.at(-1)!.id)
  }
  const gate = (label: string, id: string, x: number, y: number) =>
    add(label, { id, version: 1 }, x, y)
  function link(source: string, target: string, input?: string) {
    const from = ids.get(source)!,
      to = ids.get(target)!
    const driver =
      doc.nodes.find((n) => n.id === from)!.part === 'switch' ? pin(null, from) : pin(from, 'Y')
    doc = connect(doc, driver, input ? pin(to, input) : pin(null, to), registry)
  }
  add('A', 'switch', 0, 0)
  add('B', 'switch', 0, 150)
  gate('XOR 1', 'XOR', 240, 0)
  gate('AND 1', 'AND', 240, 190)
  for (const target of ['XOR 1', 'AND 1']) {
    link('A', target, 'A')
    link('B', target, 'B')
  }
  if (full) {
    add('Carry in', 'switch', 240, 110)
    gate('XOR 2', 'XOR', 480, 0)
    gate('AND 2', 'AND', 480, 110)
    gate('OR 1', 'OR', 710, 190)
    for (const target of ['XOR 2', 'AND 2']) {
      link('XOR 1', target, 'A')
      link('Carry in', target, 'B')
    }
    link('AND 1', 'OR 1', 'A')
    link('AND 2', 'OR 1', 'B')
  }
  add('Sum', 'probe', full ? 930 : 490, 0)
  add('Carry', 'probe', full ? 930 : 490, 190)
  link(full ? 'XOR 2' : 'XOR 1', 'Sum')
  link(full ? 'OR 1' : 'AND 1', 'Carry')
  return doc
}
