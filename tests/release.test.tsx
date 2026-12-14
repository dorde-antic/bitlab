import { afterEach, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { App } from '../src/App'
import { Builder } from '../src/editor/Builder'
import { sample } from '../src/editor/samples'
import { library } from '../src/library/catalog'
import { circuits } from '../src/storage/circuits'
import { dispatch } from '../src/challenges/dispatch'
import { evaluateJob, type Job, type Outcome } from '../src/challenges/job'

const catalog = library()
const job: Job = { doc: sample(catalog.registry), entries: [], id: 'custom', text: '1 1 -> 0 1' }
afterEach(() => {
  vi.unstubAllGlobals()
})

it('keeps the builder first, with optional instructions and keyboard-accessible live wires', () => {
  const shell = renderToStaticMarkup(<App />)
  expect(shell).toMatch(/aria-current="page"><svg[^]*?<\/svg>Circuit Builder/)
  for (const text of [
    'href="#workspace"',
    'aria-controls="quick-start"',
    '1 1 -&gt; 0 1',
    'Sum 1 to 5',
  ])
    expect(shell).toContain(text)
  const html = renderToStaticMarkup(
    <Builder
      active
      libraryOpen={false}
      catalog={catalog}
      saveLibrary={async () => {}}
      goToBuilder={() => {}}
      store={circuits}
    />,
  )
  expect(html.match(/data-wire="" role="button" tabindex="0"/gi)).toHaveLength(6)
  expect(html).toContain('Wire from A to XOR 1.A, 0')
  expect(html).toContain('Wire from AND 1.Y to Carry, 0')
  expect(html).toContain('aria-describedby="canvas-help"')
})

it('runs the introductory example and identifies the deliberately incorrect carry', () => {
  expect(evaluateJob(job)).toMatchObject({ report: { passed: 1, total: 1 } })
  expect(evaluateJob({ ...job, text: '1 1 -> 0 0' })).toMatchObject({
    report: { failures: [{ outputs: ['Carry'] }] },
  })
  expect(evaluateJob({ ...job, text: 'bad' })).toMatchObject({
    error: expect.stringMatching(/Line 1/),
  })
  expect(evaluateJob({ ...job, id: 'unknown' })).toEqual({ error: 'Unknown challenge.' })
})

it('uses the same simulation when worker construction is blocked', () => {
  vi.stubGlobal(
    'Worker',
    class {
      constructor() {
        throw Error('blocked')
      }
    },
  )
  const receive = vi.fn()
  dispatch(job, receive)
  expect(receive).toHaveBeenCalledWith(evaluateJob(job))
})

it('terminates cancelled jobs, ignores stale replies and delivers a result only once', () => {
  const receive = vi.fn()
  const stop = vi.fn()
  const workers: FakeWorker[] = []
  class FakeWorker {
    constructor() {
      workers.push(this)
    }
    onmessage!: (event: { data: Outcome }) => void
    onerror!: (event: { preventDefault: () => void }) => void
    terminate = stop
    postMessage = vi.fn()
  }
  vi.stubGlobal('Worker', FakeWorker)
  const cancel = dispatch(job, receive)
  expect(workers[0]!.postMessage).toHaveBeenCalledWith(job)
  cancel()
  const data = evaluateJob(job)
  workers[0]!.onmessage({ data })
  expect(receive).not.toHaveBeenCalled()
  dispatch(job, receive)
  workers[1]!.onmessage({ data })
  workers[1]!.onmessage({ data })
  expect(receive).toHaveBeenCalledTimes(1)
  dispatch(job, receive)
  workers[2]!.onerror({ preventDefault: vi.fn() })
  expect(receive).toHaveBeenCalledTimes(2)
  expect(receive).toHaveBeenLastCalledWith(data)
  expect(stop).toHaveBeenCalledTimes(3)
})
