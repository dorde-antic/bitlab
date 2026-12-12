import {
  check,
  portsOf,
  type ComponentInstance,
  type Signals,
  type SimulationState,
  type Bit,
} from './model'
import type { Resolver } from './registry'
import { propagate } from './propagation'
import { validateSignals } from './validation'
import { compile, type Plan } from './compile'

export interface SimulationOptions {
  readonly maxIterations?: number
}

export class Simulation {
  private readonly plan: Plan
  private readonly limit: number
  private current: SimulationState
  constructor(
    registry: Resolver,
    root: ComponentInstance,
    inputs: Signals,
    options: SimulationOptions = {},
  ) {
    this.limit = options.maxIterations ?? 100000
    check(
      Number.isSafeInteger(this.limit) && this.limit > 0,
      'limit',
      'maxIterations must be a positive safe integer',
    )
    validateSignals(registry.resolve(root.definition).definition, 'input', inputs)
    this.plan = compile(registry, root)
    this.current = this.settle(inputs)
  }
  get state() {
    return this.current
  }
  private settle(inputs: Signals, previous?: SimulationState) {
    const snapshot = Object.fromEntries(
      Object.entries(inputs).map(([id, value]) => [id, [...value]]),
    )
    return propagate(this.plan, snapshot, previous, this.limit)
  }
  update(patch: Signals) {
    const inputs = { ...this.current.inputs, ...patch }
    validateSignals(this.plan.definition, 'input', inputs)
    return (this.current = this.settle(inputs, this.current))
  }
  reset() {
    const zeros = Object.fromEntries(
      portsOf(this.plan.definition, 'input').map((p) => [p.id, Array<Bit>(p.width).fill(0)]),
    )
    return (this.current = this.settle(zeros))
  }
}
export function simulate(
  registry: Resolver,
  root: ComponentInstance,
  inputs: Signals,
  options?: SimulationOptions,
): SimulationState {
  return new Simulation(registry, root, inputs, options).state
}

export function truthTable(registry: Resolver, instance: ComponentInstance) {
  const ports = portsOf(registry.resolve(instance.definition).definition, 'input')
  check(
    ports.length <= 10 && ports.every((p) => p.width === 1),
    'port',
    'Truth tables support up to ten single-bit inputs',
  )
  let session: Simulation | undefined
  return Array.from({ length: 2 ** ports.length }, (_, row) => {
    const inputs: Signals = Object.fromEntries(
      ports.map(({ id }, index) => [id, [(row >> (ports.length - index - 1)) & 1] as Bit[]]),
    )
    if (session) session.update(inputs)
    else session = new Simulation(registry, instance, inputs)
    const { outputs } = session.state
    return { inputs, outputs }
  })
}
