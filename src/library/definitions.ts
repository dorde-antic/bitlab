import {
  check,
  type CompositeDefinition,
  type Connection,
  type DefinitionRef,
  type Port,
} from '../engine/model'
import { definitionKey, type Resolver } from '../engine/registry'
import type { Drawing } from '../editor/document'

export interface Revision extends DefinitionRef {
  category: string
  drawing: Drawing
}
export function dependencies(doc: Drawing) {
  return doc.nodes.flatMap((n) => (typeof n.part === 'string' ? [] : [n.part]))
}
export function definition({ id, version, drawing }: Revision): CompositeDefinition {
  const terminals = new Map<string, Connection>()
  const ports: Port[] = []
  const instances = drawing.nodes.flatMap((n) => {
    if (typeof n.part !== 'string') return [{ id: n.id, definition: n.part }]
    if (n.part === 'switch' || n.part === 'probe') {
      const name = n.label.trim()
      check(
        name && name.length <= 32 && !ports.some((p) => p.id === name),
        'port',
        'Give each input and probe a unique name of up to 32 characters. Check ' + name,
      )
      ports.push({
        id: name,
        direction: n.part === 'switch' ? 'input' : 'output',
        width: n.width ?? 1,
      })
      terminals.set(n.id, { instanceId: null, portId: name })
      return []
    }
    terminals.set(n.id, { instanceId: n.id, portId: 'Y' })
    return [{ id: n.id, definition: { id: n.part === 'one' ? 'FIXED1' : 'FIXED0', version: 1 } }]
  })
  check(
    ports.some((p) => p.direction === 'output'),
    'port',
    'Add an output probe before saving a component.',
  )
  const map = (p: Connection) => (p.instanceId === null ? terminals.get(p.portId)! : p)
  const nets = drawing.nets.map((n) => ({
    id: n.id,
    driver: map(n.driver),
    sinks: n.sinks.map(map),
  }))
  return { id, version, name: drawing.name, kind: 'composite', ports, circuit: { instances, nets } }
}

export function upgrade(
  doc: Drawing,
  nodeId: string,
  next: DefinitionRef,
  registry: Resolver,
): Drawing {
  const nodes = doc.nodes.map((node) => {
    if (node.id !== nodeId) return node
    check(
      typeof node.part !== 'string' && node.part.id === next.id && next.version > node.part.version,
      'definition',
      'Choose a newer version of this part.',
    )
    const old = registry.resolve(node.part).definition.ports
    const ports = registry.resolve(next).definition.ports
    check(
      old.length === ports.length &&
        old.every((p) =>
          ports.some((q) => p.id === q.id && p.width === q.width && p.direction === q.direction),
        ),
      'port',
      'Incompatible ports on ' + definitionKey(next) + '. Replace the block and rewire explicitly.',
    )
    return { ...node, part: { id: next.id, version: next.version } }
  })
  return { ...doc, nodes }
}
