import { fit, scene, zoom, local } from '../src/editor/geometry'
import { expect, it } from 'vitest'
import { createRegistry } from '../src/components/gates'
import { sample } from '../src/editor/samples'
import {
  connect,
  disconnect,
  empty,
  move,
  pin,
  place,
  removeNode,
  resetInputs,
  toggle,
} from '../src/editor/document'
import { edit, start } from '../src/editor/history'
import { decodeDrawing, encodeDrawing } from '../src/editor/codec'
import { Monitor } from '../src/editor/runtime'
const registry = createRegistry()
const full = sample(registry, true)
const reload = (doc: unknown) => decodeDrawing(JSON.stringify(doc), registry)
it('round trips a full adder made from primitives and runs all eight vectors', () => {
  const doc = decodeDrawing(encodeDrawing(full), registry)
  expect(doc).toEqual(full)
  expect(doc.nodes.flatMap((n) => (typeof n.part === 'string' ? [] : [n.part.id]))).toEqual([
    'XOR',
    'AND',
    'XOR',
    'AND',
    'OR',
  ])
  const monitor = new Monitor(registry)
  const id = (name: string) => doc.nodes.find((n) => n.label === name)!.id
  for (let i = 0; i < 8; i++) {
    const a = i & 1,
      b = (i >> 1) & 1,
      c = i >> 2
    let draft = doc
    if (a) draft = toggle(draft, id('A'))
    if (b) draft = toggle(draft, id('B'))
    if (c) draft = toggle(draft, id('Carry in'))
    const { state, error } = monitor.read(draft)
    expect(error).toBeUndefined()
    expect(state?.outputs).toEqual({
      [id('Sum')]: [(a + b + c) % 2],
      [id('Carry')]: [Math.floor((a + b + c) / 2)],
    })
  }
})
it('disconnects one branch, restores fan-out and removes incident edges', () => {
  const net = full.nets[0]!,
    sink = net.sinks[0]!
  const partial = reload(disconnect(full, sink))
  expect(partial.nets[0]!.sinks).toHaveLength(1)
  expect(new Monitor(registry).read(partial).error).toMatch(/Connect/)
  const repaired = connect(partial, sink, net.driver, registry)
  expect(new Monitor(registry).read(repaired).state).toBeDefined()
  const deleted = removeNode(repaired, sink.instanceId!)
  expect(reload(deleted)).toEqual(deleted)
  expect(() => connect(full, sink, net.driver, registry)).toThrow(/already/)
  expect(() => connect(full, sink, sink, registry)).toThrow(/output/)
})
it('resets switches while preserving constants', () => {
  let doc = empty()
  for (const part of ['switch', 'one', 'probe'] as const)
    doc = place(doc, part, { x: 0, y: 0 }, registry)
  doc = connect(doc, pin(null, 'u2'), pin(null, 'u3'), registry)
  const reset = resetInputs(toggle(doc, 'u1'))
  expect(reset.switches.u1).toBe(0)
  expect(new Monitor(registry).read(reset).state?.outputs.u3).toEqual([1])
})
it('reports feedback through the engine', () => {
  const doc = place(empty(), { id: 'NOT', version: 1 }, { x: 0, y: 0 }, registry)
  expect(
    new Monitor(registry).read(connect(doc, pin('u1', 'Y'), pin('u1', 'A'), registry)).error,
  ).toMatch(/feedback/)
})
it('restores moves and drops redo after a new edit', () => {
  const first = start(full)
  const moved = edit(first, move(full, 'u1', { x: 80, y: 90 }))
  const undone = edit(moved, 'undo')
  expect(undone.current).toBe(full)
  expect(edit(undone, 'redo').current).toBe(moved.current)
  expect(edit(undone, empty()).future).toEqual([])
})
it('rejects invalid files without polluting the catalog', () => {
  for (const bad of [
    { version: 2 },
    { nodes: [null] },
    { positions: {} },
    { switches: {} },
    { nets: [...full.nets, full.nets[0]] },
    { nodes: [{ ...full.nodes[0], part: { id: 'FAKE', version: 1 } }] },
    { nets: [{ ...full.nets[0], driver: pin('u99', 'Q') }] },
  ])
    expect(() => reload({ ...full, ...bad })).toThrow()
  expect(registry.list()).toHaveLength(19)
})

it('fits the adder at phone and desktop widths and keeps zoom centered on the pointer', () => {
  const { blocks } = scene(full, registry)
  for (const width of [374, 1200]) {
    const camera = fit(blocks, width, 460)
    for (const block of blocks) {
      expect(block.x * camera.scale + camera.x).toBeGreaterThanOrEqual(31)
      expect((block.x + block.width) * camera.scale + camera.x).toBeLessThan(width)
    }
    const pivot = { x: 156, y: 123 }
    const before = local(pivot, camera)
    const after = local(pivot, zoom(camera, 1.3, pivot))
    expect(after.x).toBeCloseTo(before.x)
    expect(after.y).toBeCloseTo(before.y)
  }
})
it('marks actual forks, excluding ordinary bends and crossings', () => {
  const { wires, at } = scene(sample(registry), registry)
  const forks = wires.flatMap((w) => (w.junction ? [w.junction] : []))
  expect(forks).toHaveLength(2)
  expect(scene(full, registry).wires.filter((w) => w.junction)).toHaveLength(4)
  expect(forks[0]?.y).toBe(at(wires[0]!.sink).y)
  expect(forks[1]?.y).toBe(at(wires[2]!.driver).y)
})
it('retains the last 100 edits and discards redo when branching', () => {
  let h = start(full)
  for (let i = 0; i < 110; i++) h = edit(h, { ...full, name: String(i) })
  expect(h.past).toHaveLength(100)
  expect(edit(edit(h, 'undo'), empty()).future).toEqual([])
})
