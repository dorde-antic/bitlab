import { gradeAssembly, type AssemblySuite } from './assembly'
import { withProgram } from '../cpu/machine'
import { validateSignals } from '../engine/validation'
import { binary, word } from '../components/buses'
import {
  check,
  portsOf,
  type ComponentDefinition,
  type DefinitionRef,
  type Signals,
  type Port,
} from '../engine/model'
import { definitionKey, hasStorage, type Resolver } from '../engine/registry'
import { Simulation } from '../engine/simulate'
import { definition } from '../library/definitions'
import type { Drawing } from '../editor/document'

export interface Vector {
  inputs: Signals
  expected: Signals
}
export interface Failure extends Vector {
  row: number
  actual: Signals
  outputs: string[]
}
export interface Report {
  total: number
  passed: number
  failures: Failure[]
}
export interface TimedSuite {
  kind: 'sequence'
  rows: Signals[]
  image?: number[]
}
export type Suite =
  AssemblySuite | TimedSuite | { kind: 'exhaustive' } | { kind: 'vectors'; rows: Signals[] }
export interface Challenge {
  id: string
  title: string
  goal: string
  prerequisite?: string
  allowed: readonly string[]
  hints: readonly string[]
  reference: DefinitionRef
  solution?: DefinitionRef
  suite: Suite
}

export function asComponent(doc: Drawing) {
  return definition({ id: '$submission', version: 1, drawing: doc, category: 'Testbench' })
}
export function localResolver(registry: Resolver, part: ReturnType<typeof asComponent>): Resolver {
  return {
    resolve: (r) =>
      r.id === part.id && r.version === part.version
        ? { kind: 'composite', definition: part }
        : registry.resolve(r),
  }
}
export function signals(ports: readonly Port[], values: readonly number[]): Signals {
  check(values.length === ports.length, 'signal', 'Expected ' + ports.length + ' values.')
  return Object.fromEntries(
    ports.map(({ id, width }, i) => {
      const v = values[i]!
      check(
        Number.isSafeInteger(v) && v >= 0 && v < 2 ** width,
        'signal',
        'Value outside ' + id + ' width.',
      )
      return [id, word(v, width)]
    }),
  )
}
export function exhaustive(ports: readonly Port[]) {
  const bits = ports.reduce((n, p) => n + p.width, 0)
  check(bits <= 12, 'limit', 'Use explicit vectors for more than 12 input bits.')
  return Array.from({ length: 2 ** bits }, (_, i) => {
    let shift = bits
    return signals(
      ports,
      ports.map((p) => {
        shift -= p.width
        return (i >> shift) % 2 ** p.width
      }),
    )
  })
}
function evaluate(registry: Resolver, part: ComponentDefinition) {
  let session: Simulation | undefined
  return (inputs: Signals) => {
    if (!session) session = new Simulation(registry, { id: 'test', definition: part }, inputs)
    else session.update(inputs)
    return session.state.outputs
  }
}
function testResolver(suite: Suite, registry: Resolver) {
  return suite.kind === 'sequence' && suite.image ? withProgram(registry, suite.image) : registry
}
export function vectors(c: Challenge, registry: Resolver): Vector[] {
  const ref = registry.resolve(c.reference).definition
  check(c.suite.kind !== 'assembly', 'signal', 'Assembly requires a program.')
  const rows = c.suite.kind === 'exhaustive' ? exhaustive(portsOf(ref, 'input')) : c.suite.rows
  const result = evaluate(testResolver(c.suite, registry), ref)
  return rows.map((inputs) => ({ inputs, expected: result(inputs) }))
}
export function allowed(
  c: Challenge,
  ref: DefinitionRef,
  registry: Resolver,
  seen = new Set<string>(),
): boolean {
  if (!ref.id.startsWith('custom:')) return c.allowed.includes(ref.id)
  const key = definitionKey(ref)
  if (seen.has(key)) return true
  seen.add(key)
  const part = registry.resolve(ref).definition
  return (
    part.kind === 'composite' &&
    part.circuit.instances.every((i) => allowed(c, i.definition, registry, seen))
  )
}
export function validateSubmission(c: Challenge, doc: Drawing, registry: Resolver) {
  const part = asComponent(doc)
  const ref = registry.resolve(c.reference).definition
  for (const p of ref.ports)
    check(
      part.ports.some((q) => q.id === p.id && q.direction === p.direction && q.width === p.width),
      'port',
      'Expected ' +
        p.direction +
        ' ' +
        p.id +
        ' [' +
        p.width +
        ']. Check the terminal label and width.',
    )
  check(part.ports.length === ref.ports.length, 'port', 'Remove extra switches or probes.')
  for (const i of part.circuit.instances)
    check(
      allowed(c, i.definition, registry),
      'definition',
      registry.resolve(i.definition).definition.name +
        ' contains a part outside this challenge’s allowed set.',
    )
  if (c.suite.kind !== 'sequence' && c.suite.kind !== 'assembly')
    check(!hasStorage(registry, part), 'definition', 'Use combinational components only.')
}
export function runBench(doc: Drawing, registry: Resolver, rows: Vector[]): Report {
  check(rows.length > 0 && rows.length <= 4096, 'limit', 'Provide 1 to 4096 test rows.')
  const part = asComponent(doc)
  const run = evaluate(localResolver(registry, part), part)
  const failures: Failure[] = []
  let passed = 0
  for (const [i, row] of rows.entries()) {
    try {
      validateSignals(part, 'input', row.inputs)
      validateSignals(part, 'output', row.expected)
      const actual = run(row.inputs)
      const outputs = portsOf(part, 'output')
        .filter((p) => binary(actual[p.id]!) !== binary(row.expected[p.id]!))
        .map((p) => p.id)
      if (!outputs.length) passed++
      else if (failures.length < 20) failures.push({ ...row, row: i + 1, actual, outputs })
    } catch (e) {
      throw new Error('Row ' + (i + 1) + ' · ' + (e instanceof Error ? e.message : String(e)), {
        cause: e,
      })
    }
  }
  return { passed, total: rows.length, failures }
}
export function grade(c: Challenge, doc: Drawing, registry: Resolver, source = '') {
  validateSubmission(c, doc, registry)
  if (c.suite.kind === 'assembly') {
    const part = asComponent(doc)
    return gradeAssembly(c.suite, source, localResolver(registry, part), part)
  }
  return runBench(doc, testResolver(c.suite, registry), vectors(c, registry))
}

export function parseBench(text: string, part: ComponentDefinition): Vector[] {
  const rows: Vector[] = []
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue
    const sides = line.split('->')
    const error = 'Line ' + (i + 1) + ' · '
    check(sides.length === 2, 'signal', error + 'Separate inputs and outputs with ->.')
    function parse(side: string, ports: Port[]) {
      const fields = side.trim() ? side.trim().split(/\s+/) : []
      check(
        fields.length === ports.length,
        'signal',
        error +
          'Expected ' +
          ports.length +
          ' values for ' +
          ports.map((p) => p.id).join(', ') +
          '.',
      )
      return signals(
        ports,
        fields.map((field, j) => {
          const p = ports[j]!
          check(
            /^[01]+$/.test(field) && field.length === p.width,
            'signal',
            error + p.id + ' needs ' + p.width + ' binary digits.',
          )
          return parseInt(field, 2)
        }),
      )
    }
    rows.push({
      inputs: parse(sides[0]!, portsOf(part, 'input')),
      expected: parse(sides[1]!, portsOf(part, 'output')),
    })
  }
  return rows
}
