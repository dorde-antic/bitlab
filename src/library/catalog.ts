import { registerProcessor } from '../cpu/processor'
import { registerSequential } from '../components/sequential'
import { sequentialRunner } from '../engine/sequential'
import { createRegistry } from '../components/gates'
import { registerBuses } from '../components/buses'
import { check, type DefinitionRef } from '../engine/model'
import { definitionKey as key } from '../engine/registry'
import { compile } from '../engine/compile'
import { decodeDrawing, encodeDrawing } from '../editor/codec'
import type { Drawing } from '../editor/document'
import { definition, dependencies, type Revision } from './definitions'

export interface Library {
  entries: Revision[]
  registry: ReturnType<typeof createRegistry>
}
const validName = (x: unknown): x is string => typeof x === 'string' && x.length <= 48 && !!x.trim()
const format = 'bitlab.library'
export function serialize(entries: Revision[]) {
  return JSON.stringify({
    format,
    version: 1,
    entries: entries.map(({ id, version, category, drawing }) => ({
      id,
      version,
      category,
      drawing: JSON.parse(encodeDrawing(drawing)) as unknown,
    })),
  })
}

// Files are data only. Reconstruct the entire candidate in isolation before publishing it.
export function readLibrary(text: string, existing: Revision[] = []): Library {
  check(new TextEncoder().encode(text).length <= 8000000, 'limit', 'Bundle exceeds 8 MB.')
  const data: unknown = JSON.parse(text)
  check(
    data &&
      typeof data === 'object' &&
      'format' in data &&
      data.format === format &&
      'version' in data &&
      data.version === 1 &&
      'entries' in data &&
      Array.isArray(data.entries),
    'definition',
    'Expected a version 1 BitLab component bundle.',
  )
  const registry = createRegistry()
  registerBuses(registry)
  registerSequential(registry)
  registerProcessor(registry)
  const entries: Revision[] = []
  const sizes = new Map<string, number>()
  const depths = new Map<string, number>()
  const visiting = new Set<string>()
  const pending = new Map<string, Revision>()
  for (const item of data.entries as Revision[]) {
    check(
      item &&
        typeof item.id === 'string' &&
        /^custom:[a-zA-Z0-9_-]{1,60}$/.test(item.id) &&
        Number.isSafeInteger(item.version) &&
        item.version > 0 &&
        validName(item.category) &&
        Array.isArray(item.drawing?.nodes) &&
        item.drawing.nodes.length <= 500,
      'definition',
      'Invalid component record.',
    )
    check(!pending.has(key(item)), 'definition', 'Duplicate ' + key(item))
    pending.set(key(item), item)
  }
  const installed = new Map(existing.map((e) => [key(e), e]))
  check(
    new Set([...pending.keys(), ...installed.keys()]).size <= 512,
    'limit',
    'Too many component revisions.',
  )
  function visit(ref: DefinitionRef): number {
    const k = key(ref)
    const size = sizes.get(k)
    if (size) return size
    const old = installed.get(k)
    const raw = old ?? pending.get(k)
    if (!raw) {
      registry.resolve(ref)
      return 1
    }
    check(!visiting.has(k), 'cycle', 'Recursive component ' + k)
    check(visiting.size < 32, 'limit', 'Nesting exceeds 32 levels.')
    visiting.add(k)
    let count = 1,
      depth = 1
    for (const dep of dependencies(raw.drawing)) {
      check(
        dep && typeof dep.id === 'string' && Number.isSafeInteger(dep.version),
        'definition',
        'Invalid child reference.',
      )
      count += visit(dep)
      depth = Math.max(depth, 1 + (depths.get(key(dep)) ?? 0))
      check(count <= 10000, 'limit', 'Expanded circuit is too large.')
    }
    check(depth <= 32, 'limit', 'Nesting exceeds 32 levels.')
    depths.set(k, depth)
    const drawing = decodeDrawing(
      old ? encodeDrawing(old.drawing) : JSON.stringify(raw.drawing),
      registry,
    )
    const revision = { id: raw.id, version: raw.version, category: raw.category, drawing }
    const incoming = pending.get(k)
    if (old && incoming) {
      const other = decodeDrawing(JSON.stringify(incoming.drawing), registry)
      check(
        serialize([revision]) === serialize([{ ...incoming, drawing: other }]),
        'definition',
        'Conflicting revision ' + k,
      )
    }
    const def = definition(revision)
    registry.register(def)
    const plan = compile(registry, registry.instantiate(def, 'library'))
    if (plan.sequential) sequentialRunner(plan, 100000)
    entries.push(revision)
    sizes.set(k, count)
    visiting.delete(k)
    return count
  }
  for (const item of [...existing, ...pending.values()]) visit(item)
  check(
    new TextEncoder().encode(serialize(entries)).length <= 8000000,
    'limit',
    'Library exceeds 8 MB.',
  )
  return { entries, registry }
}
export const library = (entries: Revision[] = []) => readLibrary(serialize(entries))
export function bundle(entries: Revision[], root: DefinitionRef) {
  const required = new Set<string>()
  function add(ref: DefinitionRef) {
    const rev = entries.find((e) => key(e) === key(ref))
    if (!rev || required.has(key(ref))) return
    required.add(key(ref))
    dependencies(rev.drawing).forEach(add)
  }
  add(root)
  check(required.size, 'definition', 'Choose a custom component.')
  return serialize(entries.filter((e) => required.has(key(e))))
}
export function removeRevision(entries: Revision[], target: DefinitionRef, drawings: Drawing[]) {
  for (const doc of [...entries.map((e) => e.drawing), ...drawings]) {
    check(
      !dependencies(doc).some((d) => key(d) === key(target)),
      'definition',
      'Used by ' + doc.name + '. Remove the reference first.',
    )
  }
  return entries.filter((e) => key(e) !== key(target))
}
