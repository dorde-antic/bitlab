import type { DefinitionRef } from '../engine/model'
import type { ComponentRegistry } from '../engine/registry'
import { assemble, decode, hex, programs } from './isa'
import { Machine } from './machine'
import { cpuRef, compatible } from './processor'

export function processors(registry: ComponentRegistry) {
  return registry.list().filter((d) => d.kind === 'composite' && compatible(d.ports))
}

export class DebugSession {
  readonly lines
  readonly machine: Machine
  readonly points = new Set<number>()
  private remaining = 0
  status = 'Ready'
  constructor(
    registry: ComponentRegistry,
    readonly source = programs[0]!.source,
    readonly raw = false,
    ref: DefinitionRef = cpuRef,
  ) {
    this.lines = assemble(source, raw)
    this.machine = new Machine(
      registry,
      this.lines.map((l) => l.value),
      ref,
    )
  }
  get hexSource() {
    return this.lines.map((l) => hex(l.value, 4)).join('\n')
  }
  get instruction() {
    if (!this.machine.executing) return this.lines[this.machine.pc]?.text ?? 'HALT (padding)'
    try {
      return decode(this.machine.ir).text
    } catch {
      return 'Invalid instruction'
    }
  }
  get running() {
    return this.remaining > 0
  }
  toggle(address: number) {
    if (this.points.has(address)) this.points.delete(address)
    else this.points.add(address)
  }
  pause(reason = 'Paused') {
    this.remaining = 0
    this.status = reason
  }
  reset() {
    this.pause('Ready')
    this.machine.reset()
  }
  step(cycle = false) {
    this.pause()
    if (cycle) this.machine.cycle()
    else this.machine.step()
    if (this.machine.halted) this.pause('Halted')
  }
  start() {
    if (this.machine.halted) return
    this.remaining = 1000
    this.status = 'Running'
  }
  advance() {
    if (!this.running) return
    const result = this.machine.run(1, this.points)
    if (result === 'breakpoint') this.pause('Breakpoint · Step to continue')
    else if (result === 'halted') this.pause('Halted')
    else if (--this.remaining === 0) this.pause('Paused after 1,000 instructions')
  }
}
