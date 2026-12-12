import { SimulationError, type Signals, type Signal, type SimulationState } from './model'
import type { Plan } from './compile'
import { validateSignals } from './validation'

const equal = (a: Signal | undefined, b: Signal) =>
  a?.length === b.length && b.every((bit, index) => a[index] === bit)

export function propagate(
  root: Plan,
  inputs: Signals,
  previous: SimulationState | undefined,
  maxIterations: number,
) {
  let iterations = 0
  function run(plan: Plan, values: Signals, before?: SimulationState): SimulationState {
    if (before && Object.entries(values).every(([id, value]) => equal(before.inputs[id], value)))
      return before
    if (plan.kind === 'primitive') {
      if (++iterations > maxIterations)
        throw new SimulationError({
          code: 'non-convergence',
          path: plan.path,
          message:
            'Propagation exceeded ' +
            maxIterations +
            ' primitive evaluations at ' +
            plan.path.join('/') +
            '. Increase maxIterations for larger circuits.',
        })
      const outputs = plan.evaluate(values)
      validateSignals(plan.definition, 'output', outputs)
      return { inputs: values, outputs, children: new Map() }
    }
    const children = new Map(before?.children)
    const outputs: Record<string, Signal> = Object.assign(
      Object.create(null) as Record<string, Signal>,
      before?.outputs,
    )
    const ranks = plan.rank
    const pending = new Map<string, Record<string, Signal>>()
    const queue: string[] = []
    function enqueue(id: string) {
      let patch = pending.get(id)
      if (!patch) {
        patch = Object.create(null) as Record<string, Signal>
        pending.set(id, patch)
        const rank = ranks.get(id)!
        const index = queue.findIndex((other) => ranks.get(other)! < rank)
        if (index === -1) queue.push(id)
        else queue.splice(index, 0, id)
      }
      return patch
    }
    const routes = plan.routes
    function dispatch(source: string | null, next: Signals, prior?: Signals) {
      for (const [port, value] of Object.entries(next)) {
        if (equal(prior?.[port], value)) continue
        for (const sink of routes.get(source)?.get(port) ?? []) {
          if (sink.instanceId === null) outputs[sink.portId] = value
          else enqueue(sink.instanceId)[sink.portId] = value
        }
      }
    }
    // Seed all children once, including sources with no input ports.
    if (!before) {
      for (const id of ranks.keys()) {
        queue.push(id)
        pending.set(id, Object.create(null) as Record<string, Signal>)
      }
      queue.reverse()
    }
    dispatch(null, values, before?.inputs)
    while (queue.length) {
      const id = queue.pop()!
      const old = children.get(id)
      const child = run(plan.children.get(id)!, { ...old?.inputs, ...pending.get(id) }, old)
      children.set(id, child)
      dispatch(id, child.outputs, old?.outputs)
    }
    return { inputs: values, outputs, children }
  }
  return run(root, inputs, previous)
}
