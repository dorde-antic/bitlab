import { it, expect } from 'vitest'
import { createRegistry } from '../src/components/gates'
import { buildCourse } from '../src/learn/content/components'
import { organize, catalog, neighbors } from '../src/learn/domain/course'
import { generate, validateAnswer } from '../src/learn/domain/exercises'
import { emptyProgress, record, resume } from '../src/learn/domain/progress'
import { progressStore, decode } from '../src/storage/progress'
const registry = createRegistry()
const course = buildCourse(registry)
it('indexes every component once and searches across topics', () => {
  expect(catalog(course).flatMap((m) => m.lessons)).toHaveLength(registry.list().length)
  expect(catalog(course, 'multiplexer', 'routing')[0]!.lessons.length).toBeGreaterThanOrEqual(2)
  expect(catalog(course, 'XOR', 'routing')).toEqual([])
  expect(() => organize([...course.modules, course.modules[0]!], registry)).toThrow(/Duplicate/)
  const first = course.lessons[0]!
  expect(() =>
    organize(
      [{ id: 'new', title: 'New', lessons: [{ ...first, prerequisites: ['missing'] }] }],
      registry,
    ),
  ).toThrow(/Unknown/)
})
it('navigates across topics and resumes unfinished lessons', () => {
  expect(neighbors(course, 'bit').previous).toBeUndefined()
  expect(neighbors(course, 'signed').next?.id).toBe('addition')
  expect(neighbors(course, course.lessons.at(-1)!.id).next).toBeUndefined()
  expect(resume(course, { ...emptyProgress(), last: 'hex' }).id).toBe('hex')
  expect(resume(course, { ...emptyProgress(), last: 'bit', completed: ['bit'] }).id).toBe('binary')
})
it('generates reproducible, checkable questions across every lesson', () => {
  for (const lesson of course.lessons)
    for (const exercise of lesson.exercises) {
      const q = generate(exercise, 123, registry)
      expect(q).toEqual(generate(exercise, 123, registry))
      expect(
        validateAnswer(
          q,
          q.rows.flatMap((row) => row.expected),
        ).correct,
      ).toBe(true)
      expect(validateAnswer(q, ['']).correct).toBe(false)
      if ('oneHot' in exercise && exercise.oneHot)
        for (const row of q.rows) expect(row.given.filter((v) => v === '1')).toHaveLength(1)
    }
})
it('accepts equivalent radix answers and rejects invalid text', () => {
  const spec = { kind: 'convert', from: 10, to: 16 } as const
  const q = generate(spec, 123, registry)
  expect(generate(spec, 124, registry)).not.toEqual(q)
  expect(validateAnswer(q, ['00' + q.rows[0]!.expected[0]!.toLowerCase()]).correct).toBe(true)
  expect(validateAnswer(q, ['0z']).correct).toBe(false)
})
it('round trips exercise attempts, completion, location and preferences', () => {
  let data = ''
  const store = progressStore(() => ({
    getItem: () => data,
    setItem: (_, text) => {
      data = text
    },
  }))
  const p = record(
    { ...emptyProgress(), width: 16, completed: ['bit'], last: 'hex' },
    'hex/0',
    true,
    4,
  )
  expect(store.save(p)).toBe(true)
  expect(store.load()).toEqual(p)
  expect(record(p, 'hex/0', false, 5).exercises['hex/0']).toEqual({
    attempts: 2,
    solved: true,
    seed: 5,
  })
  store.save(emptyProgress())
  expect(store.load()).toEqual(emptyProgress())
})
it('recovers from blocked, invalid or incompatible storage', () => {
  const broken = progressStore(() => {
    throw Error()
  })
  expect(broken.load()).toEqual(emptyProgress())
  expect(broken.save(emptyProgress())).toBe(false)
  for (const value of [
    null,
    '',
    '{',
    '[]',
    'null',
    '{"version":0,"width":16}',
    '{"version":1,"width":3,"completed":[4],"exercises":{"x":{}}}',
  ])
    expect(decode(value)).toEqual(emptyProgress())
})
