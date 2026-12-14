import { expect, it } from 'vitest'
import { library, bundle, readLibrary } from '../src/library/catalog'
import { publish } from '../src/library/revisions'
import { course, starter, example } from '../src/challenges/course'
import { asComponent, grade, parseBench, runBench, signals, vectors } from '../src/challenges/bench'
import { record, unlocked, blank } from '../src/challenges/progress'
import { challengeStore } from '../src/storage/challenges'
import { connect, place, pin, disconnect } from '../src/editor/document'
import { timingSample } from '../src/editor/samples'
const { registry } = library()
const { challenges, resolver } = course(registry)
const get = (id: string) => challenges.find((c) => c.id === id)!
it.each(challenges)(
  '$id validates the expanded example and rejects the unfinished starter',
  (c) => {
    const doc = example(c, resolver)
    const source = c.suite.kind === 'assembly' ? c.suite.solution : undefined
    expect(() => grade(c, starter(c, resolver), resolver, source)).toThrow(/driver/)
    const report = grade(c, doc, resolver, source)
    expect(report.total).toBeGreaterThan(1)
    expect(report.passed).toBe(report.total)
    expect(report.failures).toEqual([])
  },
)
it('saves a full adder, reloads it and passes every four-bit vector with four independent copies', () => {
  const fa = get('C04'),
    multi = get('C05')
  const full = example(fa, resolver)
  expect(grade(fa, full, resolver).passed).toBe(8)
  const part = { id: 'custom:learner', version: 1 }
  const saved = publish([], full, 'Course', part.id)
  const fresh = readLibrary(bundle(saved.entries, part))
  const r = course(fresh.registry).resolver
  const d = example(multi, r)
  const nodes = d.nodes.map((n) =>
    typeof n.part !== 'string' && n.part.id === 'FULL_ADDER' ? { ...n, part } : n,
  )
  expect(nodes.filter((n) => n.part === part)).toHaveLength(4)
  expect(grade(multi, { ...d, nodes }, r).passed).toBe(512)
  expect(vectors(get('C09'), r)).toHaveLength(1024)
})
it('checks behavior rather than requiring the same topology and identifies failing pins', () => {
  const c = get('C01')
  const d = starter(c, resolver)
  const wire = connect(d, pin(null, 'u1'), pin(null, 'u2'), resolver)
  const fail = grade(c, wire, resolver)
  expect(fail.failures[0]).toMatchObject({
    row: 1,
    inputs: { A: [0] },
    expected: { Y: [1] },
    actual: { Y: [0] },
    outputs: ['Y'],
  })
  let alt = example(c, resolver)
  for (let i = 0; i < 2; i++) {
    const net = alt.nets.find((n) => n.sinks.some((s) => s.portId === 'u2'))!
    alt = disconnect(alt, pin(null, 'u2'))
    alt = place(alt, { id: 'NAND', version: 1 }, { x: 0, y: 0 }, registry)
    const id = alt.nodes.at(-1)!.id
    for (const port of ['A', 'B']) alt = connect(alt, net.driver, pin(id, port), registry)
    alt = connect(alt, pin(id, 'Y'), pin(null, 'u2'), registry)
  }
  expect(grade(c, alt, resolver).passed).toBe(2)
  expect(() =>
    grade(c, place(wire, { id: 'NOT', version: 1 }, { x: 0, y: 0 }, registry), resolver),
  ).toThrow(/allowed/)
  expect(() =>
    grade(c, { ...wire, nodes: wire.nodes.map((n) => ({ ...n, label: 'X' })) }, resolver),
  ).toThrow(/unique/)
})
it('parses MSB-first custom vectors, samples clock edges in order and isolates each run', () => {
  const d = timingSample(registry, 'COUNT4'),
    part = asComponent(d)
  const rows = parseBench(
    '1 0 0 -> 0000\n1 1 0 -> 0001\n1 1 0 -> 0001\n1 0 0 -> 0001\n1 1 0 -> 0010',
    part,
  )
  for (let i = 0; i < 2; i++) expect(runBench(d, registry, rows).passed).toBe(5)
  for (const line of ['1 1 0 -> 1', '0 0 0 -> 0x11', '0 0 -> 0000', '1'])
    expect(() => parseBench(line, part)).toThrow(/Line 1/)
  expect(() => runBench(d, registry, [])).toThrow()
  expect(() => signals(part.ports, [2, 0, 0, 0])).toThrow()
})
it('persists unlocks, attempts and custom suites, tolerating corrupt or denied storage', () => {
  let data = 'broken'
  const store = challengeStore(() => ({
    getItem: () => data,
    setItem: (_, s) => {
      data = s
    },
  }))
  expect(store.load()).toEqual(blank())
  const p = record(blank(), get('C04'), false)
  expect(unlocked(get('C05'), p)).toBe(false)
  expect(record(p, get('C05'), true)).toBe(p)
  const done = record(p, get('C04'), true)
  done.benches.adder = '1 1 -> 0 1'
  expect(store.save(done)).toBe(true)
  expect(store.load()).toEqual(done)
  expect(unlocked(get('C05'), store.load())).toBe(true)
  expect(done.attempts.C04).toBe(2)
  expect(
    challengeStore(() => {
      throw Error()
    }).save(done),
  ).toBe(false)
})
it('disallows a forbidden gate hidden inside a saved component', () => {
  const c = get('C01')
  const d = starter(c, resolver)
  const ref = { id: 'custom:wrapper', version: 1 }
  let wrapped: typeof d = place(d, { id: 'NOT', version: 1 }, { x: 20, y: 20 }, registry)
  wrapped = connect(wrapped, pin(null, 'u1'), pin('u3', 'A'), registry)
  wrapped = connect(wrapped, pin('u3', 'Y'), pin(null, 'u2'), registry)
  const fresh = publish([], wrapped, 'Test', ref.id)
  const submission = {
    ...wrapped,
    nodes: wrapped.nodes.map((n) => (n.id === 'u3' ? { ...n, part: ref } : n)),
  }
  expect(() => grade(c, submission, course(fresh.registry).resolver)).toThrow(/allowed/)
})
it('reports the exact row of invalid programmatic vectors and limits the failure log', () => {
  const d = timingSample(registry, 'COUNT4')
  const row = parseBench('0 0 0 -> 1111', asComponent(d))[0]!
  expect(() => runBench(d, registry, [row, { ...row, inputs: {} }])).toThrow(/Row 2/)
  expect(() => runBench(d, registry, [{ ...row, expected: {} }])).toThrow(/Row 1/)
  const report = runBench(d, registry, Array(30).fill(row))
  expect(report).toMatchObject({ total: 30, passed: 0 })
  expect(report.failures).toHaveLength(20)
})
it('uses independent known vectors for shifts, carry overflow and register edges', () => {
  const sh = vectors(get('C08'), resolver)
  expect(
    sh.find((v) => v.inputs.A!.join('') === '1001' && v.inputs.RIGHT![0] === 1)?.expected.Y,
  ).toEqual([0, 0, 1, 0])
  expect(vectors(get('C05'), resolver).at(-1)?.expected).toEqual({
    SUM: [1, 1, 1, 1],
    CARRY_OUT: [1],
  })
  const reg = vectors(get('C11'), resolver)
  expect(reg[3]!.expected.Q).toEqual(Array(8).fill(0))
  expect(reg[4]!.expected.Q).toEqual([1, 0, 1, 0, 0, 1, 0, 1])
  expect(reg[7]!.expected).toEqual(reg[4]!.expected)
})
