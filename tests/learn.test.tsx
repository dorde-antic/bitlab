import { renderToStaticMarkup } from 'react-dom/server'
import { it, expect } from 'vitest'
import { createRegistry } from '../src/components/gates'
import { Learn } from '../src/learn/Learn'
import { buildCourse } from '../src/learn/content/components'
import { LessonPage } from '../src/learn/LessonPage'
import { emptyProgress } from '../src/learn/domain/progress'
const registry = createRegistry()
const course = buildCourse(registry)
it('shows the saved location, topic and progress in the overview', () => {
  const html = renderToStaticMarkup(
    <Learn
      registry={registry}
      store={{
        load: () => ({ ...emptyProgress(), last: 'hex', completed: ['bit'] }),
        save: () => true,
      }}
    />,
  )
  expect(html).toContain('Continue')
  expect(html).toContain('Hexadecimal')
  expect(html).toContain('Reset progress')
  expect(html).toContain('Component catalog')
})
for (const lesson of course.lessons) {
  it('renders the interactive lesson ' + lesson.id, () => {
    const html = renderToStaticMarkup(
      <LessonPage
        registry={registry}
        course={course}
        lesson={lesson}
        progress={emptyProgress()}
        save={() => {}}
        open={() => {}}
      />,
    )
    expect(html).toContain('Mark complete')
    expect(html).toContain('Jump to lesson')
    expect(html.match(/class="practice"/g)).toHaveLength(lesson.exercises.length)
    expect(html).toContain('Check answer')
    if (lesson.component) expect(html).toContain('truth table')
  })
}
