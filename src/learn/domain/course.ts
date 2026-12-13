import type { DefinitionRef } from '../../engine/model'
import type { ComponentRegistry } from '../../engine/registry'
import type { Operation, Radix } from './numbers'

export type Difficulty = 'Beginner' | 'Intermediate'
export type ExerciseSpec =
  | {
      kind: 'choice'
      question: string
      choices: string[]
      answer: number
      hint: string
      explanation: string
    }
  | { kind: 'convert'; from: Radix; to: Radix; signed?: boolean }
  | { kind: 'arithmetic'; operation: Operation }
  | { kind: 'predict' | 'table'; component: DefinitionRef; oneHot?: boolean }
export type Block =
  | { kind: 'word'; initial: number }
  | { kind: 'arithmetic'; operation: Operation; a: number; b: number }
  | { kind: 'circuit'; component: DefinitionRef; oneHot?: boolean }
export interface Lesson {
  id: string
  title: string
  objective: string
  prerequisites: string[]
  difficulty: Difficulty
  explanation: string
  example: string
  blocks: Block[]
  exercises: ExerciseSpec[]
  related: string[]
  component?: DefinitionRef
  expression?: string
}
export interface LearningModule {
  id: string
  title: string
  lessons: Lesson[]
}
export function organize(modules: LearningModule[], registry: ComponentRegistry) {
  const lessons = modules.flatMap((m) => m.lessons)
  const index = new Map(lessons.map((l) => [l.id, l]))
  if (index.size !== lessons.length || new Set(modules.map((m) => m.id)).size !== modules.length)
    throw new Error('Duplicate lesson or module ID')
  for (const lesson of lessons) {
    for (const id of [...lesson.prerequisites, ...lesson.related])
      if (!index.has(id)) throw new Error('Unknown lesson ' + id)
    for (const item of [...lesson.blocks, ...lesson.exercises])
      if ('component' in item) registry.resolve(item.component)
  }
  return { modules, lessons, index }
}
export type Course = ReturnType<typeof organize>
export function neighbors(course: Course, id: string) {
  const i = course.lessons.findIndex((l) => l.id === id)
  return { previous: course.lessons[i - 1], next: course.lessons[i + 1] }
}
export function catalog(course: Course, query = '', category = '') {
  const terms = query.trim().toLowerCase().split(/\s+/)
  return course.modules
    .filter((m) => !category || m.id === category)
    .map((m) => ({
      ...m,
      lessons: m.lessons.filter(
        (l) =>
          l.component &&
          terms.every((t) =>
            [l.title, l.objective, l.explanation, l.id, m.title]
              .join(' ')
              .toLowerCase()
              .includes(t),
          ),
      ),
    }))
    .filter((m) => m.lessons.length)
}
