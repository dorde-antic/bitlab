import type { Plan } from './compile'
import { check, portsOf, type Signals, type Signal, type SimulationState } from './model'
import { validateSignals } from './validation'

// Compile aliases through nested boundaries. Only edge-triggered outputs break dependency cycles.
export function sequentialRunner(root: Plan, limit: number) {
  type Leaf = Extract<Plan, { kind: 'primitive' }>
  type Source = { node: Plan; port: string; input: boolean }
  const links = new Map<Plan, Map<string, Source>>()
  const leaves: Leaf[] = []
  const nodes: Plan[] = []
  function collect(node: Plan) {
    nodes.push(node)
    if (node.kind === 'primitive') {
      leaves.push(node)
      return
    }
    for (const [id, outputs] of node.routes)
      for (const [port, targets] of outputs) {
        const source = {
          node: id === null ? node : node.children.get(id)!,
          port,
          input: id === null,
        }
        for (const target of targets) {
          const sink = target.instanceId === null ? node : node.children.get(target.instanceId)!
          const pins = links.get(sink) ?? new Map<string, Source>()
          pins.set(target.portId, source)
          links.set(sink, pins)
        }
      }
    node.children.forEach(collect)
  }
  collect(root)
  function resolve(node: Plan, port: string): Source {
    let src = links.get(node)?.get(port)
    const seen = new Set<Source>()
    while (src && (src.input ? src.node !== root : src.node.kind === 'composite')) {
      check(!seen.has(src), 'cycle', 'Combinational feedback through ' + node.path.join('/'))
      seen.add(src)
      src = links.get(src.node)?.get(src.port)
    }
    check(src, 'driver', 'Missing source for ' + port)
    return src
  }
  const pins = new Map<Plan, [string, Source][]>()
  for (const n of nodes) {
    const ports = n.definition.ports.filter((p) =>
      p.direction === 'input' ? n !== root : n.kind === 'composite',
    )
    pins.set(
      n,
      ports.map((p) => [p.id, resolve(n, p.id)]),
    )
  }
  const sources = new Map([...pins].map(([n, entries]) => [n, new Map(entries)]))
  const edges = leaves.filter(
    (n) => n.definition.kind === 'primitive' && n.definition.timing === 'edge',
  )
  const ready = new Set<Plan>(edges),
    visiting = new Set<Plan>(),
    order: Leaf[] = []
  function visit(n: Leaf) {
    if (ready.has(n)) return
    check(!visiting.has(n), 'cycle', 'Combinational feedback at ' + n.path.join('/'))
    visiting.add(n)
    for (const [, s] of pins.get(n)!) if (!s.input && s.node.kind === 'primitive') visit(s.node)
    visiting.delete(n)
    order.push(n)
    ready.add(n)
  }
  leaves.forEach(visit)
  return (inputs: Signals, previous?: SimulationState): SimulationState => {
    const old = new Map<Plan, SimulationState>()
    function index(n: Plan, state: SimulationState) {
      old.set(n, state)
      if (n.kind === 'composite') n.children.forEach((c, id) => index(c, state.children.get(id)!))
    }
    if (previous) index(root, previous)
    const values = new Map<Plan, Signals>()
    const read = (s: Source): Signal => (s.input ? inputs : values.get(s.node)!)[s.port]!
    function ports(n: Plan, direction: 'input' | 'output'): Signals {
      if (n === root && direction === 'input') return inputs
      if (n.kind === 'primitive' && direction === 'output') return values.get(n)!
      return Object.fromEntries(
        portsOf(n.definition, direction).map((p) => [p.id, read(sources.get(n)!.get(p.id)!)]),
      )
    }
    let count = 0
    function evaluate(n: Leaf) {
      check(
        ++count <= limit,
        'non-convergence',
        'Sequential circuit did not settle at ' + n.path.join('/'),
      )
      const data = ports(n, 'input')
      const outputs = n.transition ? n.transition(data, old.get(n)) : n.evaluate(data)
      validateSignals(n.definition, 'output', outputs)
      old.set(n, { inputs: data, outputs, children: new Map() })
      return outputs
    }
    for (const n of edges) values.set(n, old.get(n)?.outputs ?? n.evaluate({}))
    // Stage all transitions before exposing any new Q. Repeat for derived clock edges.
    for (;;) {
      for (const n of order) values.set(n, evaluate(n))
      const staged = edges.map((n) => evaluate(n))
      let changed = false
      edges.forEach((n, i) => {
        const next = staged[i]!
        if (
          Object.entries(next).some(([id, bits]) =>
            bits.some((b, j) => values.get(n)![id]![j] !== b),
          )
        )
          changed = true
        values.set(n, next)
      })
      if (!changed) break
    }
    function snapshot(n: Plan): SimulationState {
      const children = new Map<string, SimulationState>()
      if (n.kind === 'composite') n.children.forEach((c, id) => children.set(id, snapshot(c)))
      return { inputs: ports(n, 'input'), outputs: ports(n, 'output'), children }
    }
    return snapshot(root)
  }
}
