import {
  check,
  portsOf,
  SimulationError,
  type ComponentInstance,
  type ComponentDefinition,
  type Connection,
  type Evaluator,
} from './model'
import { definitionKey, type Resolver } from './registry'
import { indexCircuit } from './validation'

export type Plan = {
  definition: ComponentDefinition
  path: readonly string[]
} & (
  | { kind: 'primitive'; evaluate: Evaluator }
  | {
      kind: 'composite'
      children: Map<string, Plan>
      rank: Map<string, number>
      routes: Map<string | null, Map<string, Connection[]>>
    }
)

export function compile(registry: Resolver, root: ComponentInstance): Plan {
  const active = new Set<string>()
  function build(instance: ComponentInstance, path: string[]): Plan {
    try {
      const entry = registry.resolve(instance.definition)
      const definition = entry.definition
      if (entry.kind === 'primitive') return { ...entry, path }
      const key = definitionKey(definition)
      check(!active.has(key), 'cycle', 'Recursive component ' + key)
      active.add(key)
      const { instances, driverFor } = indexCircuit(entry.definition, registry)
      const children = new Map<string, Plan>()
      for (const [id, child] of instances) children.set(id, build(child, [...path, id]))
      active.delete(key)

      // A stable dependency order lets one event absorb all upstream changes.
      const rank = new Map<string, number>()
      const visiting = new Set<string>()
      function visit(id: string) {
        if (rank.has(id)) return
        check(
          !visiting.has(id),
          'cycle',
          'Combinational feedback: ' + [...visiting, id].join(' → ') + '. Break the loop.',
        )
        visiting.add(id)
        for (const port of portsOf(children.get(id)!.definition, 'input')) {
          const source = driverFor({ instanceId: id, portId: port.id })
          if (source.instanceId !== null) visit(source.instanceId)
        }
        visiting.delete(id)
        rank.set(id, rank.size)
      }
      for (const id of children.keys()) visit(id)
      const routes = new Map<string | null, Map<string, Connection[]>>()
      for (const { driver, sinks } of entry.definition.circuit.nets) {
        const outputs = routes.get(driver.instanceId) ?? new Map<string, Connection[]>()
        const targets = outputs.get(driver.portId) ?? []
        targets.push(...sinks)
        outputs.set(driver.portId, targets)
        routes.set(driver.instanceId, outputs)
      }
      return { kind: 'composite', path, definition, children, rank, routes }
    } catch (error) {
      if (error instanceof SimulationError && !error.diagnostic.path)
        throw new SimulationError({
          ...error.diagnostic,
          path,
          message: path.join('/') + ': ' + error.message,
        })
      throw error
    }
  }
  return build(root, [root.id])
}
