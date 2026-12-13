import { it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { library, readLibrary, bundle, serialize, removeRevision } from '../src/library/catalog'
import { publish } from '../src/library/revisions'
import { upgrade } from '../src/library/definitions'
import { sample } from '../src/editor/samples'
import { word } from '../src/components/buses'
import { definitionKey } from '../src/engine/registry'
import { Simulation } from '../src/engine/simulate'
import {
  empty,
  place,
  resize,
  pin,
  connect,
  toggle,
  type Drawing,
  type Part,
} from '../src/editor/document'
import { encodeDrawing, decodeDrawing } from '../src/editor/codec'
import { Monitor } from '../src/editor/runtime'
import { LibraryPanel } from '../src/library/LibraryPanel'
import { CircuitView } from '../src/learn/CircuitView'
const base = library()
const full = sample(base.registry, true)
const fa = { id: 'custom:fa', version: 1 }
const four = { id: 'custom:four', version: 1 }
const single = publish([], full, 'Arithmetic', fa.id)
function build() {
  const reg = single.registry
  let d = empty()
  function add(label: string, part: Part, width = 1) {
    d = place(d, part, { x: 0, y: 0 }, reg, label)
    const id = d.nodes.at(-1)!.id
    if (width > 1) d = resize(d, id, width)
    return (port?: string) => (port ? pin(id, port) : pin(null, id))
  }
  const join = add('join', { id: 'JOIN4', version: 1 })
  const sum = add('SUM', 'probe', 4)
  d = connect(d, join('BUS'), sum(), reg)
  const sides = ['A', 'B'].map((label) => {
    const source = add(label, 'switch', 4)
    const split = add('split' + label, { id: 'SPLIT4', version: 1 })
    d = connect(d, source(), split('BUS'), reg)
    return split
  })
  let carry = add('Cin', 'switch')()
  for (let i = 0; i < 4; i++) {
    const stage = add('stage' + i, fa)
    d = connect(d, stage('Carry in'), carry, reg)
    d = connect(d, sides[0]!('B' + i), stage('A'), reg)
    d = connect(d, sides[1]!('B' + i), stage('B'), reg)
    d = connect(d, stage('Sum'), join('B' + i), reg)
    carry = stage('Carry')
  }
  const probe = add('Cout', 'probe')
  return connect(d, carry, probe(), reg)
}
const ripple = build()
const nested = publish(single.entries, { ...ripple, name: 'My four' }, 'Arithmetic', four.id)
it('packages a gate full adder, wires four independent copies, reloads and reuses the result', () => {
  const fresh = readLibrary(bundle(nested.entries, four))
  expect(fresh.entries.map(definitionKey)).toEqual(['custom:fa@1', 'custom:four@1'])
  const reg = fresh.registry
  const session = new Simulation(reg, reg.instantiate(four, 'test'), {
    A: word(0, 4),
    B: word(0, 4),
    Cin: [0],
  })
  for (let i = 0; i < 512; i++) {
    const a = i & 15,
      b = (i >> 4) & 15,
      c = i >> 8
    expect(session.update({ A: word(a, 4), B: word(b, 4), Cin: word(c, 1) }).outputs).toEqual({
      SUM: word(a + b + c, 4),
      Cout: [(a + b + c) >> 4],
    })
  }
  const ids = ripple.nodes.filter((n) => n.part === fa).map((n) => n.id)
  expect(ids).toHaveLength(4)
  expect(new Set(ids.map((id) => session.state.children.get(id))).size).toBe(4)
  let d: Drawing = place(empty(), four, { x: 0, y: 0 }, reg)
  for (const p of reg.resolve(four).definition.ports) {
    d = place(d, p.direction === 'input' ? 'switch' : 'probe', { x: 0, y: 0 }, reg, p.id)
    const id = d.nodes.at(-1)!.id
    d = resize(d, id, p.width)
    if (p.direction === 'input') d = toggle(d, id)
    d = connect(d, pin('u1', p.id), pin(null, id), reg)
  }
  const restored = decodeDrawing(encodeDrawing(d), reg)
  const snap = new Monitor(reg).read(restored).state!.children.get('u1')!
  expect(snap.outputs.SUM).toEqual([1, 1, 0, 0])
  expect(
    renderToStaticMarkup(
      <CircuitView definition={reg.resolve(four).definition} registry={reg} state={snap} />,
    ),
  ).toContain('0011')
})
it('protects pinned versions, allows explicit compatible upgrades and rejects contract drift', () => {
  const updated = publish(nested.entries, { ...full, name: 'Renamed' }, 'Arithmetic', fa.id)
  const stage = ripple.nodes.find((n) => n.part === fa)!
  const next = upgrade(ripple, stage.id, { ...fa, version: 2 }, updated.registry)
  expect(next.nodes.find((n) => n.id === stage.id)?.part).toEqual({ ...fa, version: 2 })
  expect(stage.part).toEqual(fa)
  const changed = publish(updated.entries, sample(base.registry), 'Arithmetic', fa.id)
  expect(() => upgrade(next, stage.id, { ...fa, version: 3 }, changed.registry)).toThrow(
    /Incompatible/,
  )
  expect(() => removeRevision(changed.entries, fa, [])).toThrow(/Used by/)
  expect(() => removeRevision(single.entries, fa, [ripple])).toThrow(/Used by/)
  expect(removeRevision(single.entries, fa, [])).toEqual([])
  expect(readLibrary(bundle(changed.entries, four)).entries).toHaveLength(2)
})
it('rejects broken, recursive and conflicting bundles without mutating the installed library', () => {
  const entry = nested.entries[1]!
  expect(() => library([entry])).toThrow(/Unregistered/)
  const recursive = {
    ...entry,
    drawing: {
      ...ripple,
      nodes: ripple.nodes.map((n) => (n.part === fa ? { ...n, part: four } : n)),
    },
  }
  expect(() => library([recursive])).toThrow(/Recursive/)
  expect(() =>
    readLibrary(serialize([{ ...single.entries[0]!, category: 'Conflict' }]), single.entries),
  ).toThrow(/Conflicting/)
  expect(
    readLibrary(serialize([...nested.entries].reverse()), single.entries).entries,
  ).toHaveLength(2)
  expect(() => readLibrary('{"version":4}')).toThrow()
  expect(() => publish([], empty(), 'Test', 'custom:empty')).toThrow(/probe/)
  expect(() =>
    publish(
      [],
      { ...full, nodes: full.nodes.map((n) => ({ ...n, label: 'same' })) },
      'Test',
      'custom:duplicate',
    ),
  ).toThrow(/unique/)
  expect(single.entries).toHaveLength(1)
})
it('handles legacy drawings, forbids mismatched buses and validates saved switch values', () => {
  const reg = base.registry
  expect(decodeDrawing(JSON.stringify(full), reg)).toEqual(full)
  const d = resize(
    place(place(empty(), 'switch', { x: 0, y: 0 }, reg), 'probe', { x: 0, y: 0 }, reg),
    'u1',
    4,
  )
  expect(() => connect(d, pin(null, 'u1'), pin(null, 'u2'), reg)).toThrow(/width/)
  expect(() => decodeDrawing(encodeDrawing({ ...d, switches: { u1: 16 } }), reg)).toThrow()
  const wired = connect(resize(d, 'u2', 4), pin(null, 'u1'), pin(null, 'u2'), reg)
  expect(() => resize(wired, 'u1', 8)).toThrow(/Disconnect/)
  expect(() => decodeDrawing(encodeDrawing({ ...wired, nodes: d.nodes }), reg)).toThrow(/Width/)
})
it('renders versioned catalog entries and bus contracts without browser APIs', () => {
  const noop = async () => {}
  const html = renderToStaticMarkup(
    <LibraryPanel catalog={nested} save={noop} remove={noop} edit={noop} insert={noop} />,
  )
  expect(html).toContain('My four')
  expect(html).toContain('SUM[4]')
  expect(html).toContain('Export bundle')
})

it('keeps constant terminals internal and rejects floating probes', () => {
  const reg = base.registry
  const draft = place(
    place(empty(), 'one', { x: 0, y: 0 }, reg),
    'probe',
    { x: 150, y: 0 },
    reg,
    'Y',
  )
  expect(() => publish([], draft, 'Test', 'custom:fixed')).toThrow(/Missing driver/)
  const { registry } = publish(
    [],
    connect(draft, pin(null, 'u1'), pin(null, 'u2'), reg),
    'Test',
    'custom:fixed',
  )
  const instance = registry.instantiate({ id: 'custom:fixed', version: 1 }, 'fixed')
  expect(new Simulation(registry, instance, {}).state.outputs).toEqual({ Y: [1] })
})
it('activates Circuit Builder on initial render and exposes custom parts in its palette', async () => {
  const { App } = await import('../src/App')
  const { Builder } = await import('../src/editor/Builder')
  const { circuits } = await import('../src/storage/circuits')
  expect(renderToStaticMarkup(<App />)).toMatch(
    /aria-current="page">[^]*?<\/svg>Circuit Builder<\/button>/,
  )
  const html = renderToStaticMarkup(
    <Builder
      active
      libraryOpen={false}
      catalog={nested}
      store={circuits}
      saveLibrary={async () => {}}
      goToBuilder={() => {}}
    />,
  )
  expect(html).toContain('Add My four v1')
  expect(html).toContain('Simulation live')
})
