import type { ComponentRegistry } from '../engine/registry'
import { portsOf } from '../engine/model'
import { neighbors, type Course, type Lesson } from './domain/course'
import { record, type Progress } from './domain/progress'
import { WordLab, ArithmeticLab } from './NumberLab'
import { Playground } from './Playground'
import { Practice } from './Practice'

interface Props {
  lesson: Lesson
  registry: ComponentRegistry
  course: Course
  progress: Progress
  save: (p: Progress) => void
  open: (l: Lesson) => void
}
export function LessonPage({ lesson, course, registry, progress, save, open }: Props) {
  const { previous, next } = neighbors(course, lesson.id)
  const complete = progress.completed.includes(lesson.id)
  const component = lesson.component && registry.resolve(lesson.component).definition
  const preferences = {
    width: progress.width,
    onWidth: (width: Progress['width']) => save({ ...progress, width }),
  }
  function links(label: string, ids: string[]) {
    return (
      ids.length > 0 && (
        <div className="links">
          {label}
          {ids.map((id) => {
            const item = course.index.get(id)!
            return (
              <button key={id} onClick={() => open(item)}>
                {item.title}
              </button>
            )
          })}
        </div>
      )
    )
  }
  return (
    <article>
      <div className="lesson-top">
        <div className="kicker">
          {course.modules.find((m) => m.lessons.includes(lesson))?.title} / {lesson.difficulty}
        </div>
        <select
          aria-label="Jump to lesson"
          value={lesson.id}
          onChange={(e) => open(course.index.get(e.target.value)!)}
        >
          {course.modules.map((m) => (
            <optgroup key={m.id} label={m.title}>
              {m.lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <h1>{lesson.title}</h1>
      <p className="objective">{lesson.objective}</p>
      {links('Helpful first', lesson.prerequisites)}
      <div className="notes">
        <p>{lesson.explanation}</p>
        <p>
          <strong>In practice</strong> {lesson.example}
        </p>
      </div>
      {component && (
        <div className="contract">
          {(['input', 'output'] as const).map((direction) => (
            <span key={direction}>
              {direction}s ·{' '}
              {portsOf(component, direction)
                .map((p) => p.id)
                .join(', ')}
            </span>
          ))}
          {lesson.expression && <strong>{lesson.expression}</strong>}
        </div>
      )}
      {lesson.blocks.map((block, i) => {
        if (block.kind === 'word')
          return <WordLab key={i} {...preferences} initial={block.initial} />
        if (block.kind === 'arithmetic')
          return <ArithmeticLab key={i} {...preferences} {...block} />
        return (
          <Playground
            key={i}
            registry={registry}
            fixed={registry.resolve(block.component).definition}
          />
        )
      })}
      {lesson.exercises.map((spec, index) => {
        const key = lesson.id + '/' + index
        return (
          <Practice
            key={key}
            {...{ registry, index, spec }}
            score={progress.exercises[key]}
            submit={(correct, seed) => save(record(progress, key, correct, seed))}
          />
        )
      })}
      {links('Related', lesson.related)}
      <div className="lesson-end">
        <button disabled={!previous} onClick={() => previous && open(previous)}>
          ← {previous?.title ?? 'Previous'}
        </button>
        <button
          className="primary"
          aria-pressed={complete}
          onClick={() =>
            save({
              ...progress,
              completed: complete
                ? progress.completed.filter((id) => id !== lesson.id)
                : [...progress.completed, lesson.id],
            })
          }
        >
          {complete ? '✓ Completed' : 'Mark complete'}
        </button>
        <button disabled={!next} onClick={() => next && open(next)}>
          {next?.title ?? 'Next'} →
        </button>
      </div>
    </article>
  )
}
