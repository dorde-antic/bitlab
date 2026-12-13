import { widths } from '../components/buses'
import {
  check,
  type ComponentDefinition,
  type Connection,
  type DefinitionRef,
  type Net,
  type Port,
} from '../engine/model'
import type { Resolver } from '../engine/registry'

export interface Point {
  x: number
  y: number
}
export type Part = DefinitionRef | 'switch' | 'zero' | 'one' | 'probe'
export interface Node {
  id: string
  part: Part
  width?: number
  label: string
}
export interface Drawing {
  version: 1
  name: string
  nodes: readonly Node[]
  nets: readonly Net[]
  positions: Readonly<Record<string, Point>>
  switches: Readonly<Record<string, number>>
}
export const empty = (): Drawing => ({
  version: 1,
  name: 'Untitled circuit',
  nodes: [],
  nets: [],
  positions: {},
  switches: {},
})
export const pads = { switch: 'Input', zero: 'Constant 0', one: 'Constant 1', probe: 'Probe' }
export const pin = (instanceId: string | null, portId: string): Connection => ({
  instanceId,
  portId,
})
export const pinKey = (p: Connection) => JSON.stringify([p.instanceId, p.portId])
export const owner = (p: Connection) => p.instanceId ?? p.portId
export const snap = (n: number) => Math.round(n / 10) * 10
export const offset = (point: Point, x: number, y: number) => ({
  x: snap(point.x + x),
  y: snap(point.y + y),
})
export function component(node: Node, registry: Resolver): ComponentDefinition | undefined {
  return typeof node.part === 'string' ? undefined : registry.resolve(node.part).definition
}
export function ports(node: Node, registry: Resolver): Port[] {
  const definition = component(node, registry)
  return definition
    ? [...definition.ports]
    : [
        {
          id: node.id,
          direction: node.part === 'probe' ? 'input' : 'output',
          width: node.width ?? 1,
        },
      ]
}
export const endpoint = (node: Node, port: Port) =>
  pin(typeof node.part === 'string' ? null : node.id, port.id)

function unique(prefix: string, ids: string[]) {
  const used = new Set(ids)
  let n = 1
  while (used.has(prefix + n)) n++
  return prefix + n
}
export function place(doc: Drawing, part: Part, point: Point, registry: Resolver, label?: string) {
  const id = unique(
    'u',
    doc.nodes.map((n) => n.id),
  )
  const name = typeof part === 'string' ? pads[part] : registry.resolve(part).definition.name
  const node = {
    id,
    part,
    label:
      label ??
      unique(
        name + ' ',
        doc.nodes.map((n) => n.label),
      ),
  }
  return {
    ...doc,
    nodes: [...doc.nodes, node],
    positions: { ...doc.positions, [id]: point },
    switches: part === 'switch' ? { ...doc.switches, [id]: 0 as const } : doc.switches,
  }
}
export function move(doc: Drawing, id: string, point: Point): Drawing {
  return { ...doc, positions: { ...doc.positions, [id]: point } }
}
export function removeNode(doc: Drawing, id: string): Drawing {
  const positions = { ...doc.positions },
    switches = { ...doc.switches }
  delete positions[id]
  delete switches[id]
  const nets = doc.nets
    .filter((n) => owner(n.driver) !== id)
    .map((n) => ({ ...n, sinks: n.sinks.filter((s) => owner(s) !== id) }))
    .filter((n) => n.sinks.length)
  return { ...doc, nodes: doc.nodes.filter((n) => n.id !== id), positions, switches, nets }
}
export function disconnect(doc: Drawing, sink: Connection): Drawing {
  const nets = doc.nets
    .map((n) => ({ ...n, sinks: n.sinks.filter((s) => pinKey(s) !== pinKey(sink)) }))
    .filter((n) => n.sinks.length)
  return { ...doc, nets }
}
export function socket(doc: Drawing, p: Connection, registry: Resolver) {
  const node = doc.nodes.find((n) => n.id === owner(p))
  check(node, 'port', 'Unknown component ' + owner(p))
  const port = ports(node, registry).find((port) => pinKey(endpoint(node, port)) === pinKey(p))
  check(port, 'port', 'Unknown port on ' + node.label)
  return port
}
export function connect(doc: Drawing, a: Connection, b: Connection, registry: Resolver): Drawing {
  const first = socket(doc, a, registry),
    second = socket(doc, b, registry)
  check(first.direction !== second.direction, 'port', 'Choose one output and one input.')
  check(first.width === second.width, 'signal', 'The port widths must match.')
  const [driver, sink] = first.direction === 'output' ? [a, b] : [b, a]
  check(
    !doc.nets.some((n) => n.sinks.some((s) => pinKey(s) === pinKey(sink))),
    'driver',
    'Input already connected. Select the wire and disconnect it first.',
  )
  const existing = doc.nets.find((n) => pinKey(n.driver) === pinKey(driver))
  const nets = existing
    ? doc.nets.map((n) => (n === existing ? { ...n, sinks: [...n.sinks, sink] } : n))
    : [
        ...doc.nets,
        {
          id: unique(
            'n',
            doc.nets.map((n) => n.id),
          ),
          driver,
          sinks: [sink],
        },
      ]
  return { ...doc, nets }
}
export function resetInputs(doc: Drawing): Drawing {
  return {
    ...doc,
    switches: Object.fromEntries(Object.keys(doc.switches).map((id) => [id, 0 as const])),
  }
}
export function toggle(doc: Drawing, id: string, bit = 0): Drawing {
  check(Object.hasOwn(doc.switches, id), 'port', 'Only switches can change.')
  const width = doc.nodes.find((n) => n.id === id)?.width ?? 1
  check(Number.isInteger(bit) && bit >= 0 && bit < width, 'signal', 'Bit outside switch width.')
  return { ...doc, switches: { ...doc.switches, [id]: doc.switches[id]! ^ (1 << bit) } }
}

export function resize(doc: Drawing, id: string, width: number): Drawing {
  const node = doc.nodes.find((n) => n.id === id)
  check(
    node && (node.part === 'switch' || node.part === 'probe') && widths.some((w) => w === width),
    'port',
    'Choose a supported input or probe width.',
  )
  check(
    !doc.nets.some((n) => [n.driver, ...n.sinks].some((p) => owner(p) === id)),
    'port',
    'Disconnect this terminal before changing width.',
  )
  return {
    ...doc,
    nodes: doc.nodes.map((n) => (n === node ? { ...n, width } : n)),
    switches: node.part === 'switch' ? { ...doc.switches, [id]: 0 } : doc.switches,
  }
}
