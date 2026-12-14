import { expect, it } from 'vitest'
import { assemble } from '../src/cpu/isa'
import { numberOf } from '../src/cpu/parts'
import { library, bundle, readLibrary } from '../src/library/catalog'
import { publish } from '../src/library/revisions'
import { course, example } from '../src/challenges/course'
import { grade, vectors } from '../src/challenges/bench'
import { evaluateJob } from '../src/challenges/job'
import { blank, record, unlocked } from '../src/challenges/progress'
import { challengeStore } from '../src/storage/challenges'

const { challenges, resolver } = course(library().registry)
const get = (id: string) => challenges.find((c) => c.id === id)!
const cpu = example(get('C18'), resolver)
const run = (id: string, text: string) => evaluateJob({ doc: cpu, entries: [], id, text })

it('unlocks a separate processor track and retains assembly alongside custom vectors', () => {
  let p = blank()
  expect(challenges.map((c) => c.id)).toEqual(
    Array.from({ length: 20 }, (_, i) => 'C' + String(i + 1).padStart(2, '0')),
  )
  for (const c of challenges.slice(13)) {
    expect(unlocked(c, p)).toBe(true)
    p = record(p, c, true)
  }
  p.benches = { 'assembly:C20': 'loop: NOP', '[]': '0 -> 1' }
  let data = ''
  const store = challengeStore(() => ({
    getItem: () => data,
    setItem: (_, v) => {
      data = v
    },
  }))
  expect(store.save(p)).toBe(true)
  expect(store.load()).toEqual(p)
})

it('checks independent read addresses, disabled writes and wraparound', () => {
  const rf = vectors(get('C14'), resolver)
  expect(
    rf
      .slice(12, 60)
      .every(({ inputs, expected }) =>
        ['LEFT', 'RIGHT'].every(
          (name, i) =>
            numberOf(expected[i ? 'B' : 'A']!) === [17, 66, 165, 255][numberOf(inputs[name]!)],
        ),
      ),
  ).toBe(true)
  const pc = vectors(get('C15'), resolver)
  expect(pc.filter((_, i) => i % 3 === 1).map((row) => numberOf(row.expected.PC!))).toEqual([
    0, 1, 1, 254, 255, 0, 85, 85, 0, 1, 0,
  ])
})
it('loads non-empty instruction words only for the test session and gates control signals', () => {
  const rom = vectors(get('C16'), resolver)
  expect(
    rom
      .slice(0, 12)
      .filter((_, i) => i % 3 === 1)
      .map((row) => numberOf(row.expected.IR!)),
  ).toEqual([0x1000, 0x1000, 0x5100, 0xf000])
  const control = vectors(get('C17'), resolver)
  expect(new Set(control.map((v) => numberOf(v.inputs.IR!) >> 12)).size).toBe(16)
  for (const v of control.filter((v) => !v.inputs.EXEC![0])) {
    expect(
      ['WE', 'STORE', 'FLAGS', 'JUMP', 'ADV', 'HALT'].every((k) => v.expected[k]![0] === 0),
    ).toBe(true)
  }
})
it('reuses saved counter and control under a CPU and executes the learner program after import', () => {
  let catalog = library()
  let doc = cpu
  for (const [challenge, part] of [
    ['C15', 'PC8'],
    ['C17', 'CONTROL'],
  ] as const) {
    const ref = { id: 'custom:' + part, version: 1 }
    catalog = publish(catalog.entries, example(get(challenge), resolver), 'CPU', ref.id)
    doc = {
      ...doc,
      nodes: doc.nodes.map((n) =>
        typeof n.part !== 'string' && n.part.id === part ? { ...n, part: ref } : n,
      ),
    }
  }
  expect(grade(get('C18'), doc, course(catalog.registry).resolver).failures).toEqual([])
  const ref = { id: 'custom:assembled', version: 1 }
  catalog = publish(catalog.entries, doc, 'CPU', ref.id)
  const fresh = readLibrary(bundle(catalog.entries, ref))
  const text = 'ADD R1, R0\nMOV R0, R1\nSTORE R0, 3\nLOAD R3, 3\nHALT'
  expect(
    evaluateJob({
      id: 'C19',
      text,
      entries: fresh.entries,
      doc: fresh.entries.find((e) => e.id === ref.id)!.drawing,
    }),
  ).toMatchObject({ report: { passed: 4 } })
})
it('rejects constant answers, invalid assembly, padded halts and nontermination', () => {
  expect(run('C19', 'LDI R0, 8\nSTORE R0, 3\nLOAD R3, 3\nHALT')).toMatchObject({
    report: { passed: 1 },
  })
  expect(run('C19', 'NOP\nBAD')).toMatchObject({ error: expect.stringMatching(/Line 2/) })
  expect(run('C19', 'NOP')).toMatchObject({ error: expect.stringMatching(/HALT/) })
  expect(run('C19', 'JMP 200\nHALT')).toMatchObject({ report: { passed: 0 } })
  const result = run('C20', 'repeat: JMP repeat\nHALT')
  if ('error' in result) throw Error(result.error)
  expect(result.report.passed).toBe(0)
  expect(result.report.failures[1]?.outputs).toEqual(
    expect.arrayContaining(['HALT', 'LOOP', 'R1', 'RAM3']),
  )
})
it('relocates labels while preserving raw addresses and bounds', () => {
  expect(assemble('loop: NOP\nJNZ loop\nJMP 7', false, 2).map((l) => l.value)).toEqual([
    0, 0xd002, 0xb007,
  ])
  expect(() => assemble('NOP\nHALT', false, 255)).toThrow(/256/)
  expect(() => assemble('NOP', false, -1)).toThrow(/origin/)
})
