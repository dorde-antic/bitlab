import { useState, useRef } from 'react'
import { isGate } from '../components/gates'
import type { ComponentRegistry } from '../engine/registry'
import { buildCourse } from './content/components'
import { catalog, type Lesson, type Course } from './domain/course'
import { emptyProgress, resume, type ProgressStore, type Progress } from './domain/progress'
import { SymbolIcon } from './Diagram'
import { Playground } from './Playground'
import { LessonPage } from './LessonPage'

interface BrowseProps {
  course: Course
  progress: Progress
  open: (lesson: Lesson) => void
  registry: ComponentRegistry
}
function Rows({
  lessons,
  progress,
  open,
  registry,
}: Omit<BrowseProps, 'course'> & { lessons: Lesson[] }) {
  return (
    <div className="lesson-rows">
      {lessons.map((lesson, index) => {
        const component = lesson.component && registry.resolve(lesson.component).definition
        return (
          <button key={lesson.id} onClick={() => open(lesson)}>
            <span className="lesson-id">
              {component && isGate(component) ? (
                <SymbolIcon gate={component} />
              ) : (
                String(index + 1).padStart(2, '0')
              )}
            </span>
            <span>
              <strong>{lesson.title}</strong>
              <span>{lesson.objective}</span>
            </span>
            <span className="row-status">
              {progress.completed.includes(lesson.id) ? <span aria-label="Completed">✓</span> : '→'}
            </span>
          </button>
        )
      })}
    </div>
  )
}
function Overview(props: BrowseProps & { reset: () => void }) {
  const { course, progress, open } = props
  const target = resume(course, progress)
  const [topic, select] = useState(() => course.modules.find((m) => m.lessons.includes(target))!)
  const [confirm, ask] = useState(false)
  return (
    <>
      <div className="intro">
        <div>
          <h1>Digital logic</h1>
          <p>Start with a single bit, then follow signals through real circuits.</p>
        </div>
        <button className="primary" onClick={() => open(target)}>
          {progress.last ? 'Continue' : 'Start learning'} · {target.title} →
        </button>
      </div>
      <div className="path">
        <aside>
          <div className="kicker">Topics</div>
          {course.modules.map((m) => (
            <button key={m.id} aria-pressed={m === topic} onClick={() => select(m)}>
              {m.title}
              <small>
                {m.lessons.filter((l) => progress.completed.includes(l.id)).length}/
                {m.lessons.length}
              </small>
            </button>
          ))}
        </aside>
        <div>
          <div className="topic-head">
            <h2>{topic.title}</h2>
            <small>{topic.lessons.length} lessons</small>
          </div>
          <Rows {...props} lessons={topic.lessons} />
        </div>
      </div>
      <div className="progress-controls">
        {confirm ? (
          <>
            <span>Clear completed lessons, attempts and word size on this device?</span>
            <button onClick={() => ask(false)}>Cancel</button>
            <button
              onClick={() => {
                props.reset()
                select(course.modules[0]!)
                ask(false)
              }}
            >
              Confirm reset
            </button>
          </>
        ) : (
          <>
            <span>Progress on this device</span>
            <button onClick={() => ask(true)}>Reset progress</button>
          </>
        )}
      </div>
    </>
  )
}
function Catalog(props: BrowseProps) {
  const [query, search] = useState('')
  const [category, filter] = useState('')
  const results = catalog(props.course, query, category)
  return (
    <>
      <h1>Component catalog</h1>
      <div className="filters">
        <input
          type="search"
          aria-label="Search components"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder="Search gates, circuits or functions"
        />
        <select aria-label="Category" value={category} onChange={(e) => filter(e.target.value)}>
          <option value="">All categories</option>
          {catalog(props.course).map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
      </div>
      {!results.length && <p>No components match. Try a shorter search or another category.</p>}
      {results.map((m) => (
        <div key={m.id} className="catalog-group">
          <h2>{m.title}</h2>
          <Rows {...props} lessons={m.lessons} />
        </div>
      ))}
    </>
  )
}
const pages = ['Learning path', 'Component catalog', 'Playground'] as const
export function Learn({ registry, store }: { registry: ComponentRegistry; store: ProgressStore }) {
  const [course] = useState(() => buildCourse(registry))
  const [progress, setProgress] = useState(() => store.load())
  const [failed, setFailed] = useState(false)
  const [page, setPage] = useState<(typeof pages)[number] | Lesson>(pages[0])
  const top = useRef<HTMLDivElement>(null)
  function save(next: Progress) {
    setProgress(next)
    setFailed(!store.save(next))
  }
  function navigate(next: typeof page) {
    setPage(next)
    top.current?.focus({ preventScroll: true })
    top.current?.scrollIntoView({ block: 'start' })
  }
  function open(lesson: Lesson) {
    save({ ...progress, last: lesson.id })
    navigate(lesson)
  }
  const props = { registry, course, progress, open }
  const done = course.lessons.filter((l) => progress.completed.includes(l.id)).length
  return (
    <div className="learn" ref={top} tabIndex={-1}>
      <div className="learn-menu">
        {pages.map((name) => (
          <button
            key={name}
            onClick={() => navigate(name)}
            aria-current={page === name ? 'page' : undefined}
          >
            {name}
          </button>
        ))}
        <div className="meter">
          <progress value={done} max={course.lessons.length} aria-label="Completed lessons" />
          {done} / {course.lessons.length}
        </div>
      </div>
      {failed && <p role="alert">Storage unavailable. Progress will only last for this session.</p>}
      {typeof page !== 'string' ? (
        <LessonPage key={page.id} {...props} lesson={page} save={save} />
      ) : page === pages[0] ? (
        <Overview {...props} reset={() => save(emptyProgress())} />
      ) : page === pages[1] ? (
        <Catalog {...props} />
      ) : (
        <Playground registry={registry} />
      )}
    </div>
  )
}
