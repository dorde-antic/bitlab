import { Simulation } from '../engine/simulate'
import type { CompositeDefinition, Signals, SimulationState, Connection } from '../engine/model'
import type { Resolver } from '../engine/registry'
import { endpoint, pinKey, ports, type Drawing } from './document'

export function sources(doc: Drawing): Signals {
  return Object.fromEntries(
    doc.nodes
      .filter((n) => typeof n.part === 'string' && n.part !== 'probe')
      .map((n) => [n.id, [n.part === 'one' ? 1 : n.part === 'zero' ? 0 : doc.switches[n.id]!]]),
  )
}
export function buildSession(doc: Drawing, registry: Resolver) {
  const root: CompositeDefinition = {
    id: '$drawing',
    version: 1,
    kind: 'composite',
    name: doc.name,
    ports: doc.nodes
      .filter((n) => typeof n.part === 'string')
      .map((n) => ({ id: n.id, direction: n.part === 'probe' ? 'output' : 'input', width: 1 })),
    circuit: {
      instances: doc.nodes.flatMap((n) =>
        typeof n.part === 'string' ? [] : [{ id: n.id, definition: n.part }],
      ),
      nets: doc.nets,
    },
  }
  // Scope the draft to this run. Editing must never mutate the shared catalog.
  const resolver: Resolver = {
    resolve: (ref) =>
      ref === root ? { kind: 'composite', definition: root } : registry.resolve(ref),
  }
  return new Simulation(resolver, { id: 'canvas', definition: root }, sources(doc))
}
export interface Reading {
  state?: SimulationState
  error?: string
}
export class Monitor {
  private last: Drawing | undefined
  private session: Simulation | undefined
  constructor(private registry: Resolver) {}
  read(doc: Drawing): Reading {
    try {
      if (!this.session || this.last?.nodes !== doc.nodes || this.last.nets !== doc.nets) {
        const driven = new Set(doc.nets.flatMap((n) => n.sinks.map(pinKey)))
        const missing = doc.nodes.flatMap((node) =>
          ports(node, this.registry)
            .filter((p) => p.direction === 'input' && !driven.has(pinKey(endpoint(node, p))))
            .map((p) => node.label + (node.part === 'probe' ? '' : '.' + p.id)),
        )
        if (missing.length)
          return {
            error:
              'Connect ' +
              missing.slice(0, 3).join(', ') +
              (missing.length > 3 ? ' and ' + (missing.length - 3) + ' more inputs.' : '.'),
          }
        this.session = buildSession(doc, this.registry)
      } else if (this.last.switches !== doc.switches) this.session.update(sources(doc))
      this.last = doc
      return { state: this.session.state }
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) }
    }
  }
}
export function signal(state: SimulationState | undefined, p: Connection) {
  const scope = p.instanceId === null ? state : state?.children.get(p.instanceId)
  return scope?.outputs[p.portId]?.[0] ?? scope?.inputs[p.portId]?.[0]
}
