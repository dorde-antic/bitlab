import {
  check,
  type ComponentDefinition,
  type DefinitionRef,
  type PrimitiveDefinition,
  type CompositeDefinition,
  type Evaluator,
  type Transition,
  type ComponentInstance,
} from './model'

type Entry = Readonly<
  | {
      kind: 'primitive'
      definition: PrimitiveDefinition
      evaluate: Evaluator
      transition?: Transition
    }
  | { kind: 'composite'; definition: CompositeDefinition }
>
export const definitionKey = ({ id, version }: DefinitionRef) => id + '@' + version

export interface Resolver {
  resolve(ref: DefinitionRef): Entry
}
export class ComponentRegistry implements Resolver {
  private readonly entries = new Map<string, Entry>()
  register(definition: PrimitiveDefinition, evaluate: Evaluator, transition?: Transition): void
  register(definition: CompositeDefinition): void
  register(definition: ComponentDefinition, evaluate?: Evaluator, transition?: Transition) {
    const id = definitionKey(definition)
    check(
      definition.id &&
        Number.isSafeInteger(definition.version) &&
        definition.version > 0 &&
        !this.entries.has(id),
      'definition',
      'Invalid or duplicate definition ' + id,
    )
    const names = new Set<string>()
    for (const port of definition.ports) {
      check(
        port.id &&
          (port.direction === 'input' || port.direction === 'output') &&
          !names.has(port.id) &&
          Number.isSafeInteger(port.width) &&
          port.width > 0,
        'port',
        'Invalid port ' + id + '.' + port.id,
      )
      names.add(port.id)
    }
    if (definition.kind === 'primitive') {
      check(evaluate, 'definition', 'Missing evaluator for ' + id)
      check(
        !!transition === !!definition.timing,
        'definition',
        'Missing or unexpected transition for ' + id,
      )
      this.entries.set(id, {
        kind: 'primitive',
        definition,
        evaluate,
        ...(transition ? { transition } : {}),
      })
    } else this.entries.set(id, { kind: 'composite', definition })
  }
  resolve(ref: DefinitionRef) {
    const entry = this.entries.get(definitionKey(ref))
    check(entry, 'definition', 'Unregistered definition ' + definitionKey(ref))
    return entry
  }
  list() {
    return Array.from(this.entries.values(), (entry) => entry.definition)
  }
  instantiate(ref: DefinitionRef, id: string): ComponentInstance {
    this.resolve(ref)
    return { id, definition: { id: ref.id, version: ref.version } }
  }
}

export function hasStorage(
  registry: Resolver,
  definition: ComponentDefinition,
  seen = new Set<string>(),
): boolean {
  if (definition.kind === 'primitive') return !!definition.timing
  const key = definitionKey(definition)
  if (seen.has(key)) return false
  seen.add(key)
  return definition.circuit.instances.some((i) =>
    hasStorage(registry, registry.resolve(i.definition).definition, seen),
  )
}
