import {
  check,
  portsOf,
  type ComponentInstance,
  type Signals,
  type SimulationState,
  type Bit,
} from './model'
import { hasStorage, type Resolver } from './registry'
import { sequentialRunner } from './sequential'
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
  private readonly advance?: ReturnType<typeof sequentialRunner>
  private time = 0
  get sequential() {
    return this.plan.sequential
  }
  get tick() {
    return this.time
  }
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
    if (this.plan.sequential) this.advance = sequentialRunner(this.plan, this.limit)
    this.current = this.settle(inputs)
  }
  get state() {
    return this.current
  }
  private settle(inputs: Signals, previous?: SimulationState) {
    const snapshot = Object.fromEntries(
      Object.entries(inputs).map(([id, value]) => [id, [...value]]),
    )
    if (this.advance) return this.advance(snapshot, previous)
    return propagate(this.plan, snapshot, previous, this.limit)
  }
  update(patch: Signals) {
    const inputs = { ...this.current.inputs, ...patch }
    validateSignals(this.plan.definition, 'input', inputs)
    this.current = this.settle(inputs, this.current)
    this.time++
    return this.current
  }
  reset() {
    const zeros = Object.fromEntries(
      portsOf(this.plan.definition, 'input').map((p) => [p.id, Array<Bit>(p.width).fill(0)]),
    )
    this.current = this.settle(zeros)
    this.time = 0
    return this.current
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
  const definition = registry.resolve(instance.definition).definition
  check(
    !hasStorage(registry, definition),
    'definition',
    'Sequential circuits require a timing trace.',
  )
  const ports = portsOf(definition, 'input')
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
