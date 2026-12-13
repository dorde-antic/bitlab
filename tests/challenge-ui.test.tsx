import { it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { library } from '../src/library/catalog'
import { Builder } from '../src/editor/Builder'
import { circuits } from '../src/storage/circuits'
import { Results } from '../src/challenges/Panel'
import { course, starter } from '../src/challenges/course'
import { grade } from '../src/challenges/bench'
import { connect, pin } from '../src/editor/document'
it('renders challenges together with the existing live editor and accessible feedback', () => {
  const catalog = library()
  const html = renderToStaticMarkup(
    <Builder
      active
      libraryOpen={false}
      challengesOpen
      catalog={catalog}
      saveLibrary={async () => {}}
      goToBuilder={() => {}}
      store={circuits}
    />,
  )
  for (const target of [
    'Load starter',
    'Custom testbench',
    'Run tests',
    'needs C04',
    'Circuit canvas',
    'Save as Component',
  ])
    expect(html).toContain(target)
  const { challenges, resolver } = course(catalog.registry)
  const c = challenges[0]!
  const report = grade(
    c,
    connect(starter(c, resolver), pin(null, 'u1'), pin(null, 'u2'), resolver),
    resolver,
  )
  const failure = renderToStaticMarkup(<Results report={report} />)
  for (const target of ['Failed', 'Expected', 'Actual', 'A=0', 'Y=1', 'Y=0'])
    expect(failure).toContain(target)
})
