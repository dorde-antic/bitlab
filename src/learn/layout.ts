import {
  portsOf,
  type CompositeDefinition,
  type Connection,
  type ComponentDefinition,
} from '../engine/model'
import type { Resolver } from '../engine/registry'

// Presentation only. The session has already validated this topology.
export function layout(definition: CompositeDefinition, registry: Resolver) {
  const { instances, nets } = definition.circuit
  const columns = new Map<string, number>()
  function column(id: string): number {
    const cached = columns.get(id)
    if (cached !== undefined) return cached
    // A return wire through a storage element routes around the block row.
    columns.set(id, 0)
    let depth = 0
    for (const { driver, sinks } of nets) {
      if (driver.instanceId !== null && sinks.some((sink) => sink.instanceId === id))
        depth = Math.max(depth, column(driver.instanceId) + 1)
    }
    columns.set(id, depth)
    return depth
  }
  const groups: string[][] = []
  for (const { id } of instances) (groups[column(id)] ??= []).push(id)
  // Reserve independent vertical tracks for nets sharing a column gap.
  for (let i = 0; i < groups.length; i++) groups[i] ??= []
  const tracks = Array.from({ length: groups.length + 1 }, () => new Set<string>())
  let bypasses = 0
  for (const net of nets) {
    const from = net.driver.instanceId === null ? 0 : column(net.driver.instanceId) + 1
    tracks[from]!.add(net.id)
    for (const sink of net.sinks) {
      const to = sink.instanceId === null ? groups.length : column(sink.instanceId)
      if (from !== to) {
        tracks[to]!.add(net.id)
        bypasses++
      }
    }
  }
  const lanes = tracks.map((t) => [...t])
  const labelSize = (d: ComponentDefinition) =>
    Math.max(0, ...d.ports.map((p) => p.id.length + p.width))
  const blockWidth = Math.max(
    120,
    ...instances.map((i) => 32 + 16 * labelSize(registry.resolve(i.definition).definition)),
  )
  const gap = Math.max(44, ...lanes.map((l) => 16 + 7 * l.length))
  const edge = Math.max(80, 10 + 8 * labelSize(definition))
  const width = edge * 2 + gap + groups.length * (blockWidth + gap)
  const count = (d: ComponentDefinition) =>
    Math.max(portsOf(d, 'input').length, portsOf(d, 'output').length, 1)
  const items = instances.map((instance) => ({
    id: instance.id,
    component: registry.resolve(instance.definition).definition,
  }))
  const blockHeight = 52 + 26 * Math.max(1, ...items.map((item) => count(item.component)))
  const height = Math.max(
    300,
    72 + (count(definition) - 1) * 62,
    Math.max(84, 36 + bypasses * 20) +
      Math.max(1, ...groups.map((g) => g.length)) * (blockHeight + 30),
  )
  const blocks = items.map(({ id, component }) => {
    const level = column(id)
    const group = groups[level]!
    const x = edge + gap + level * (blockWidth + gap)
    const y =
      height / 2 +
      (group.indexOf(id) - (group.length - 1) / 2) * (blockHeight + 30) -
      blockHeight / 2
    return { id, component, x, y, width: blockWidth, height: blockHeight }
  })
  function position({ instanceId, portId }: Connection, source: boolean) {
    if (instanceId === null) {
      const ports = portsOf(definition, source ? 'input' : 'output')
      return {
        x: source ? edge : width - edge,
        y: height / 2 + (ports.findIndex((p) => p.id === portId) - (ports.length - 1) / 2) * 62,
      }
    }
    const block = blocks.find((b) => b.id === instanceId)!
    const index = portsOf(block.component, source ? 'output' : 'input').findIndex(
      (p) => p.id === portId,
    )
    return { x: block.x + (source ? blockWidth : 0), y: block.y + 52 + 26 * index }
  }
  let upper = 0,
    lower = 0
  const wires = nets.flatMap(({ id, driver, sinks }) =>
    sinks.map((sink, j) => {
      const from = position(driver, true)
      const to = position(sink, false)
      const startLane = driver.instanceId === null ? 0 : column(driver.instanceId) + 1
      const endLane = sink.instanceId === null ? groups.length : column(sink.instanceId)
      const start = from.x + 10 + lanes[startLane]!.indexOf(id) * 7
      const end = to.x - gap + 10 + lanes[endLane]!.indexOf(id) * 7
      const long = to.x - from.x > gap || to.x <= from.x
      const track = !long
        ? 0
        : from.y <= height / 2
          ? 20 + upper++ * 10
          : height - 20 - lower++ * 10
      const d = long
        ? `M${from.x} ${from.y}H${start}V${track}H${end}V${to.y}H${to.x}`
        : `M${from.x} ${from.y}H${start}V${to.y}H${to.x}`
      return { id: id + '/' + j, driver, sink, d, from, to }
    }),
  )
  return { blocks, wires, width, height, position }
}
