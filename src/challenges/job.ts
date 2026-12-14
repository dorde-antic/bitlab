import type { Drawing } from '../editor/document'
import { library, type Library } from '../library/catalog'
import { asComponent, grade, parseBench, runBench, type Report } from './bench'
import { course } from './course'

export interface Job {
  doc: Drawing
  entries: Library['entries']
  id: string
  text: string
}
export type Outcome = { report: Report } | { error: string }

export function evaluateJob({ doc, entries, id, text }: Job): Outcome {
  try {
    const { registry } = library(entries)
    if (id === 'custom')
      return { report: runBench(doc, registry, parseBench(text, asComponent(doc))) }
    const { challenges, resolver } = course(registry)
    const challenge = challenges.find((c) => c.id === id)
    if (!challenge) throw Error('Unknown challenge.')
    return { report: grade(challenge, doc, resolver, text) }
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) }
  }
}
