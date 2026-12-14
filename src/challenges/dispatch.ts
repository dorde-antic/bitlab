import { evaluateJob, type Job, type Outcome } from './job'

export function dispatch(job: Job, finish: (value: Outcome) => void) {
  let worker: Worker | undefined
  let active = true
  function cancel() {
    active = false
    worker?.terminate()
  }
  function done(value: Outcome) {
    if (!active) return
    cancel()
    finish(value)
  }
  function fallback() {
    if (active) done(evaluateJob(job))
  }
  try {
    worker = new Worker(new URL('./grader.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Outcome>) => done(data)
    worker.onerror = (e) => {
      e.preventDefault()
      fallback()
    }
    worker.onmessageerror = fallback
    worker.postMessage(job)
  } catch {
    fallback()
  }
  return cancel
}
