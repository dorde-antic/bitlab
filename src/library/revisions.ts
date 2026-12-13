import { check } from '../engine/model'
import type { Drawing } from '../editor/document'
import type { Revision } from './definitions'
import { library } from './catalog'

export function publish(entries: Revision[], drawing: Drawing, category: string, id: string) {
  const version = 1 + Math.max(0, ...entries.filter((e) => e.id === id).map((e) => e.version))
  check(drawing.name.trim(), 'definition', 'Enter a component name.')
  return library([
    ...entries,
    { id, version, category: category.trim() || 'My components', drawing },
  ])
}
