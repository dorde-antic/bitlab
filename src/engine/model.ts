export type Bit = 0 | 1
export type Signal = readonly Bit[]
export type Signals = Readonly<Record<string, Signal>>
export type PortDirection = 'input' | 'output'
export interface Port {
  readonly id: string
  readonly direction: PortDirection
  readonly width: number
}
export interface DefinitionRef {
  readonly id: string
  readonly version: number
}
export interface ComponentInstance {
  readonly id: string
  readonly definition: DefinitionRef
}
// null refers to a boundary port on the enclosing component.
export interface Connection {
  readonly instanceId: string | null
  readonly portId: string
}
export interface Net {
  readonly id: string
  readonly driver: Connection
  readonly sinks: readonly Connection[]
}
export interface Circuit {
  readonly instances: readonly ComponentInstance[]
  readonly nets: readonly Net[]
}
interface Contract extends DefinitionRef {
  readonly name: string
  readonly ports: readonly Port[]
}
export type PrimitiveDefinition = Contract & {
  readonly kind: 'primitive'
  readonly timing?: 'edge' | 'level'
}
export type CompositeDefinition = Contract & {
  readonly kind: 'composite'
  readonly circuit: Circuit
}
export type ComponentDefinition = PrimitiveDefinition | CompositeDefinition
export type Evaluator = (inputs: Signals) => Signals

export interface SimulationState {
  readonly inputs: Signals
  readonly outputs: Signals
  readonly children: ReadonlyMap<string, SimulationState>
}
export interface Diagnostic {
  readonly code:
    'definition' | 'port' | 'signal' | 'driver' | 'cycle' | 'topology' | 'non-convergence' | 'limit'
  readonly path?: readonly string[]
  readonly message: string
}
export class SimulationError extends Error {
  constructor(readonly diagnostic: Diagnostic) {
    super(diagnostic.message)
  }
}
export function check(
  condition: unknown,
  code: Diagnostic['code'],
  message: string,
): asserts condition {
  if (!condition) throw new SimulationError({ code, message })
}
export function portsOf(definition: ComponentDefinition, direction: PortDirection) {
  return definition.ports.filter((port) => port.direction === direction)
}

export type Transition = (inputs: Signals, previous: SimulationState | undefined) => Signals
