import {
  check,
  portsOf,
  type ComponentInstance,
  type CompositeDefinition,
  type Signals,
  type SimulationState,
} from './model'
import type { Resolver } from './registry'
import { indexCircuit } from './validation'

// Pull each dependency once per evaluation, independent of netlist order.
export function propagate(
  definition: CompositeDefinition,
  inputs: Signals,
  registry: Resolver,
  run: (instance: ComponentInstance, values: Signals) => SimulationState,
) {
  const { instances, driverFor } = indexCircuit(definition, registry)
  const children = new Map<string, SimulationState>()
  const visiting = new Set<string>()
  function collect(instanceId: string | null, ports: readonly { id: string }[]): Signals {
    return Object.fromEntries(
      ports.map(({ id }) => {
        const source = driverFor({ instanceId, portId: id })
        const values = source.instanceId === null ? inputs : visit(source.instanceId).outputs
        return [id, values[source.portId]!]
      }),
    )
  }
  function visit(id: string): SimulationState {
    const cached = children.get(id)
    if (cached) return cached
    check(!visiting.has(id), 'cycle', 'Combinational feedback at ' + id)
    visiting.add(id)
    const instance = instances.get(id)!
    const component = registry.resolve(instance.definition).definition
    const state = run(instance, collect(id, portsOf(component, 'input')))
    children.set(id, state)
    visiting.delete(id)
    return state
  }
  for (const id of instances.keys()) visit(id)
  return { inputs, outputs: collect(null, portsOf(definition, 'output')), children }
}
