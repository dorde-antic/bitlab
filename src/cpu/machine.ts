import {
  check,
  type ComponentDefinition,
  type DefinitionRef,
  type SimulationState,
} from '../engine/model'
import type { Resolver } from '../engine/registry'
import { Simulation } from '../engine/simulate'
import { decode } from './isa'
import { cells, numberOf, registers, rom } from './parts'
import { compatible, cpuRef } from './processor'

export function withProgram(registry: Resolver, program: readonly number[]): Resolver {
  check(program.length > 0 && program.length <= 256, 'limit', 'Load between 1 and 256 words.')
  program.forEach(decode)
  const read = rom([...program])
  return {
    resolve: (r) => {
      const part = registry.resolve(r)
      return r.id === 'ROM256' && r.version === 1 && part.kind === 'primitive'
        ? { ...part, evaluate: read }
        : part
    },
  }
}

export class Machine {
  readonly resolver: Resolver
  readonly definition: ComponentDefinition
  private readonly simulation: Simulation
  private elapsed = 0
  constructor(registry: Resolver, program: readonly number[], ref: DefinitionRef = cpuRef) {
    this.resolver = withProgram(registry, program)
    this.definition = registry.resolve(ref).definition
    check(compatible(this.definition.ports), 'port', 'CPU port contract mismatch.')
    this.simulation = new Simulation(
      this.resolver,
      { id: 'cpu', definition: ref },
      { CLK: [0], RESET: [0] },
    )
    this.reset()
  }
  get state() {
    return this.simulation.state
  }
  get cycles() {
    return this.elapsed
  }
  private value(port: string) {
    return numberOf(this.state.outputs[port]!)
  }
  get pc() {
    return this.value('PC')
  }
  get halted() {
    return !!this.value('HALT')
  }
  get executing() {
    return !!this.value('EXEC')
  }
  get ir() {
    return this.value('IR')
  }
  get registers() {
    return registers.map((k) => this.value(k))
  }
  get flags() {
    return { z: this.value('Z'), c: this.value('C') }
  }
  get memory() {
    const find = (d: ComponentDefinition, state: SimulationState): number[] | undefined => {
      if (d.id === 'RAM16') return cells.map((k) => numberOf(state.outputs[k]!))
      if (d.kind === 'composite')
        for (const i of d.circuit.instances) {
          const result = find(
            this.resolver.resolve(i.definition).definition,
            state.children.get(i.id)!,
          )
          if (result) return result
        }
    }
    return find(this.definition, this.state)
  }
  reset() {
    this.simulation.reset()
    this.simulation.update({ RESET: [1], CLK: [1] })
    this.simulation.update({ RESET: [0], CLK: [0] })
    this.elapsed = 0
  }
  cycle() {
    if (this.halted) return
    this.simulation.update({ CLK: [1] })
    this.simulation.update({ CLK: [0] })
    this.elapsed++
  }
  step() {
    if (!this.executing) this.cycle()
    if (this.executing && !this.halted) this.cycle()
  }
  run(limit: number, breakpoints: ReadonlySet<number> = new Set()) {
    check(
      Number.isSafeInteger(limit) && limit > 0 && limit <= 10000,
      'limit',
      'Use an instruction budget of 1–10000.',
    )
    for (let i = 0; i < limit; i++) {
      if (this.halted) return 'halted'
      if (!this.executing && breakpoints.has(this.pc)) return 'breakpoint'
      this.step()
    }
    return this.halted ? 'halted' : 'limit'
  }
}
