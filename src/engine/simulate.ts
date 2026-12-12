import {
  check,
  portsOf,
  type ComponentInstance,
  type Signals,
  type SimulationState,
  type Bit,
} from './model'
import { definitionKey, type Resolver } from './registry'
import { propagate } from './propagation'
import { validateSignals } from './validation'

export function simulate(
  registry: Resolver,
  root: ComponentInstance,
  inputs: Signals,
): SimulationState {
  const active = new Set<string>()
  function run(instance: ComponentInstance, values: Signals): SimulationState {
    const entry = registry.resolve(instance.definition)
    const definition = entry.definition
    const key = definitionKey(definition)
    check(!active.has(key), 'cycle', 'Recursive component ' + key)
    validateSignals(definition, 'input', values)
    active.add(key)
    const state =
      entry.kind === 'primitive'
        ? {
            inputs: values,
            outputs: entry.evaluate(values),
            children: new Map<string, SimulationState>(),
          }
        : propagate(entry.definition, values, registry, run)
    active.delete(key)
    validateSignals(definition, 'output', state.outputs)
    return state
  }
  return run(
    root,
    Object.fromEntries(
      Object.entries(inputs).map(([id, bits]) => [id, Array.isArray(bits) ? [...bits] : bits]),
    ),
  )
}

export function truthTable(registry: Resolver, instance: ComponentInstance) {
  const ports = portsOf(registry.resolve(instance.definition).definition, 'input')
  check(
    ports.length <= 10 && ports.every((p) => p.width === 1),
    'port',
    'Truth tables support up to ten single-bit inputs',
  )
  return Array.from({ length: 2 ** ports.length }, (_, row) => {
    const inputs: Signals = Object.fromEntries(
      ports.map(({ id }, index) => [id, [(row >> (ports.length - index - 1)) & 1] as Bit[]]),
    )
    const { outputs } = simulate(registry, instance, inputs)
    return { inputs, outputs }
  })
}
