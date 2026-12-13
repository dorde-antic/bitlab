import type { Connection } from '../engine/model'
import type { Resolver } from '../engine/registry'
import { component, endpoint, pinKey, ports, type Drawing, type Point } from './document'
export interface Camera extends Point {
  scale: number
}
export function local(point: Point, camera: Camera) {
  return { x: (point.x - camera.x) / camera.scale, y: (point.y - camera.y) / camera.scale }
}
export function zoom(camera: Camera, factor: number, pivot: Point) {
  const scale = Math.min(2, Math.max(0.25, camera.scale * factor))
  const world = local(pivot, camera)
  return { x: pivot.x - world.x * scale, y: pivot.y - world.y * scale, scale }
}
export function scene(doc: Drawing, registry: Resolver) {
  const anchors = new Map<string, Point>()
  const blocks = doc.nodes.map((node) => {
    const { x, y } = doc.positions[node.id]!
    const definition = component(node, registry)
    const all = ports(node, registry)
    const inputs = all.filter((p) => p.direction === 'input'),
      outputs = all.filter((p) => p.direction === 'output')
    const width = definition
      ? Math.max(
          definition.kind === 'primitive' ? 150 : 192,
          ...all.map((p) => 32 + 16 * (p.id.length + p.width)),
        )
      : 136 + Math.max(0, (node.width ?? 1) - 1) * 19
    const height = definition ? 42 + Math.max(inputs.length, outputs.length) * 26 : 64
    const pins = all.map((port) => {
      const source = port.direction === 'output'
      const top = definition ? 52 + (source ? outputs : inputs).indexOf(port) * 26 : height / 2
      const point = endpoint(node, port)
      anchors.set(pinKey(point), { x: x + (source ? width : 0), y: y + top })
      return { point, port, top, source }
    })
    return { node, x, y, width, height, definition, pins }
  })
  const at = (p: Connection) => anchors.get(pinKey(p))!
  const wires = doc.nets.flatMap((net) => {
    const from = at(net.driver)
    const sinks = net.sinks.map(at)
    const lane = from.x + 24 + (Math.abs(Math.floor(from.y / 24)) % 4) * 10
    // A bend is not a junction. Mark only branches inside the shared vertical run.
    const levels = [
      from.y,
      ...sinks.map((to) => (to.x > lane + 8 ? to.y : Math.max(from.y, to.y) + 52)),
    ]
    const sorted = [...new Set(levels)].sort((a, b) => a - b)
    const junctions = sorted.filter(
      (y, index) =>
        (index > 0 && index < sorted.length - 1) ||
        (sorted.length > 1 && y === from.y && levels.includes(y, 1)),
    )
    return net.sinks.map((sink, index) => {
      const to = sinks[index]!
      const detour = Math.max(from.y, to.y) + 52
      const path =
        to.x > lane + 8
          ? `M${from.x} ${from.y}H${lane}V${to.y}H${to.x}`
          : `M${from.x} ${from.y}H${lane}V${detour}H${to.x - 22}V${to.y}H${to.x}`
      return {
        sink,
        driver: net.driver,
        path,
        junction: junctions[index] === undefined ? null : { x: lane, y: junctions[index] },
      }
    })
  })
  return { blocks, wires, at }
}
export function fit(blocks: ReturnType<typeof scene>['blocks'], w: number, h: number): Camera {
  if (!blocks.length) return { x: 0, y: 0, scale: 1 }
  const x = Math.min(...blocks.map((b) => b.x)),
    y = Math.min(...blocks.map((b) => b.y))
  const width = Math.max(...blocks.map((b) => b.x + b.width)) - x,
    height = Math.max(...blocks.map((b) => b.y + b.height)) - y
  const scale = Math.max(0.25, Math.min(1, (w - 64) / width, (h - 64) / height))
  return { scale, x: (w - width * scale) / 2 - x * scale, y: (h - height * scale) / 2 - y * scale }
}
