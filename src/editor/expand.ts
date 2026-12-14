import { portsOf, type ComponentDefinition } from '../engine/model'
import type { Resolver } from '../engine/registry'
import { empty, place, resize, connect, pin, type Drawing } from './document'
import { layout } from '../learn/layout'
export function terminals(target: ComponentDefinition, title: string, r: Resolver): Drawing {
  let doc: Drawing = { ...empty(), name: title }
  for (const direction of ['input', 'output'] as const) {
    for (const [i, p] of portsOf(target, direction).entries()) {
      doc = place(
        doc,
        direction === 'input' ? 'switch' : 'probe',
        { x: direction === 'input' ? 0 : 920, y: i * 135 },
        r,
        p.id,
      )
      if (p.width > 1) doc = resize(doc, doc.nodes.at(-1)!.id, p.width)
    }
  }
  return doc
}

// Expand one level into normal editable parts. No reference block is placed on the canvas.
export function expand(target: ComponentDefinition, r: Resolver, title = target.name): Drawing {
  if (target.kind !== 'composite') throw new Error('Expected a composite example.')
  const scene = layout(target, r)
  let doc = terminals(target, title, r)
  const ids = new Map<string, string>()
  for (const n of doc.nodes) {
    ids.set(n.label, n.id)
    if (n.part === 'probe')
      doc = {
        ...doc,
        positions: {
          ...doc.positions,
          [n.id]: { x: scene.width * 2 + 340, y: doc.positions[n.id]!.y },
        },
      }
  }
  const parts = new Map<string, string>()
  for (const b of scene.blocks) {
    const { id, version } = b.component
    doc = place(doc, { id, version }, { x: 240 + 2 * b.x, y: Math.round(b.y * 1.4) }, r)
    parts.set(b.id, doc.nodes.at(-1)!.id)
  }
  const endpoint = (p: ReturnType<typeof pin>) =>
    p.instanceId === null ? pin(null, ids.get(p.portId)!) : pin(parts.get(p.instanceId)!, p.portId)
  for (const n of target.circuit.nets)
    for (const sink of n.sinks) doc = connect(doc, endpoint(n.driver), endpoint(sink), r)
  return doc
}
