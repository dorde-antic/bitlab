import { widths } from '../components/buses'
import { check, type Connection } from '../engine/model'
import type { Resolver } from '../engine/registry'
import { pads, ports, socket, pinKey, type Drawing, type Node, type Point } from './document'

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
const label = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= 80
const coordinate = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1000000
function connection(v: unknown): Connection {
  check(
    object(v) && (v.instanceId === null || label(v.instanceId)) && label(v.portId),
    'port',
    'Malformed wire endpoint.',
  )
  return { instanceId: v.instanceId, portId: v.portId }
}

export function decodeDrawing(text: string, registry: Resolver): Drawing {
  check(new TextEncoder().encode(text).length <= 2000000, 'topology', 'Circuit file is too large.')
  const data: unknown = JSON.parse(text)
  check(
    object(data) &&
      (data.version === 1 || (data.version === 2 && data.format === 'bitlab.drawing')),
    'definition',
    'Unsupported BitLab drawing version.',
  )
  const { nodes, nets, positions, switches, name } = data
  check(
    label(name) &&
      Array.isArray(nodes) &&
      Array.isArray(nets) &&
      object(positions) &&
      object(switches),
    'topology',
    'Malformed circuit document.',
  )
  check(nodes.length <= 500 && nets.length <= 3000, 'topology', 'Circuit exceeds editor limits.')
  const ids = new Set<string>()
  const points: Record<string, Point> = {}
  const values: Record<string, number> = {}
  const result: Drawing = {
    name,
    version: 1,
    nodes: nodes.map((node: unknown): Node => {
      check(
        object(node) &&
          label(node.id) &&
          /^u[1-9]\d*$/.test(node.id) &&
          !ids.has(node.id) &&
          label(node.label),
        'topology',
        'Malformed or duplicate component.',
      )
      const { id, part } = node
      ids.add(id)
      const pos = positions[id]
      check(
        object(pos) && coordinate(pos.x) && coordinate(pos.y),
        'topology',
        'Missing or invalid position for ' + id,
      )
      points[id] = { x: pos.x, y: pos.y }
      if (typeof part === 'string') {
        check(Object.hasOwn(pads, part), 'definition', 'Unknown terminal ' + part)
        const width = node.width ?? 1
        check(
          typeof width === 'number' &&
            widths.some((w) => w === width) &&
            (node.width === undefined ||
              (data.version === 2 && (part === 'switch' || part === 'probe'))),
          'port',
          'Invalid terminal width.',
        )
        if (part === 'switch') {
          const value = switches[id]
          check(
            typeof value === 'number' &&
              Number.isInteger(value) &&
              value >= 0 &&
              value < 2 ** width,
            'signal',
            'Missing switch value for ' + id,
          )
          values[id] = value
        }
        return {
          id,
          label: node.label,
          part: part as keyof typeof pads,
          ...(node.width === undefined ? {} : { width }),
        }
      }
      check(
        object(part) &&
          label(part.id) &&
          typeof part.version === 'number' &&
          Number.isSafeInteger(part.version),
        'definition',
        'Invalid component reference.',
      )
      const item = { id, label: node.label, part: { id: part.id, version: part.version } }
      check(
        ports(item, registry).every((p) => data.version === 2 || p.width === 1),
        'port',
        'Version 1 requires single-bit ports.',
      )
      return item
    }),
    positions: points,
    switches: values,
    nets: [],
  }
  const netIds = new Set<string>(),
    drivers = new Set<string>(),
    sinks = new Set<string>()
  return {
    ...result,
    nets: nets.map((raw: unknown) => {
      check(
        object(raw) &&
          label(raw.id) &&
          !netIds.has(raw.id) &&
          Array.isArray(raw.sinks) &&
          raw.sinks.length,
        'topology',
        'Empty or duplicate wire.',
      )
      netIds.add(raw.id)
      const driver = connection(raw.driver)
      check(
        socket(result, driver, registry).direction === 'output' && !drivers.has(pinKey(driver)),
        'driver',
        'Invalid or repeated wire source.',
      )
      drivers.add(pinKey(driver))
      return {
        id: raw.id,
        driver,
        sinks: raw.sinks.map((target: unknown) => {
          const sink = connection(target)
          check(
            socket(result, sink, registry).direction === 'input' && !sinks.has(pinKey(sink)),
            'driver',
            'Invalid or multiply driven input.',
          )
          check(
            socket(result, driver, registry).width === socket(result, sink, registry).width,
            'signal',
            'Width mismatch on ' + raw.id,
          )
          sinks.add(pinKey(sink))
          return sink
        }),
      }
    }),
  }
}
export const encodeDrawing = (doc: Drawing) =>
  JSON.stringify({ ...doc, version: 2, format: 'bitlab.drawing' }, null, 2)
