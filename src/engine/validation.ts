import {
  check,
  portsOf,
  type ComponentDefinition,
  type CompositeDefinition,
  type Connection,
  type Signals,
  type PortDirection,
} from './model'
import type { Resolver } from './registry'

export function validateSignals(
  definition: ComponentDefinition,
  direction: PortDirection,
  values: Signals,
) {
  const ports = portsOf(definition, direction)
  for (const port of ports) {
    const value = values[port.id]
    check(
      Array.isArray(value) &&
        value.length === port.width &&
        Array.from(value).every((bit) => bit === 0 || bit === 1),
      'signal',
      definition.id + '.' + port.id + ' expects ' + port.width + ' binary bit(s)',
    )
  }
  check(
    Object.keys(values).length === ports.length,
    'signal',
    'Unexpected ' + direction + ' on ' + definition.id,
  )
}

const pin = ({ instanceId, portId }: Connection) => JSON.stringify([instanceId, portId])

export function indexCircuit(definition: CompositeDefinition, registry: Resolver) {
  const { instances, nets } = definition.circuit
  const components = new Map<string | null, ComponentDefinition>([[null, definition]])
  for (const instance of instances) {
    check(
      instance.id && !components.has(instance.id),
      'topology',
      'Invalid or duplicate instance ' + instance.id,
    )
    components.set(instance.id, registry.resolve(instance.definition).definition)
  }
  function width(connection: Connection, driver: boolean) {
    const { instanceId, portId } = connection
    const port = components.get(instanceId)?.ports.find((p) => p.id === portId)
    const direction = driver === (instanceId === null) ? 'input' : 'output'
    check(port?.direction === direction, 'port', 'Expected ' + direction + ' at ' + pin(connection))
    return port.width
  }
  const drivers = new Map<string, Connection>()
  const ids = new Set<string>()
  for (const net of nets) {
    check(
      net.id && !ids.has(net.id) && net.sinks.length,
      'topology',
      'Empty or duplicate net ' + net.id,
    )
    ids.add(net.id)
    const bits = width(net.driver, true)
    for (const sink of net.sinks) {
      check(width(sink, false) === bits, 'signal', 'Width mismatch on ' + net.id)
      check(!drivers.has(pin(sink)), 'driver', 'Multiple drivers at ' + pin(sink))
      drivers.set(pin(sink), net.driver)
    }
  }
  function driverFor(sink: Connection) {
    const driver = drivers.get(pin(sink))
    check(driver, 'driver', 'Missing driver at ' + pin(sink))
    return driver
  }
  for (const [instanceId, component] of components) {
    for (const port of portsOf(component, instanceId === null ? 'output' : 'input')) {
      driverFor({ instanceId, portId: port.id })
    }
  }
  return { driverFor, instances: new Map(instances.map((instance) => [instance.id, instance])) }
}
