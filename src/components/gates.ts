import { registerCombinational } from './combinational'
import { registerAdders } from './adders'
import type {
  Bit,
  Port,
  PrimitiveDefinition,
  ComponentDefinition,
  Evaluator,
} from '../engine/model'
import { ComponentRegistry } from '../engine/registry'

type Gate = PrimitiveDefinition & {
  readonly symbol: { readonly shape: 'and' | 'or' | 'xor' | 'triangle'; readonly bubble: boolean }
  readonly expression: string
  readonly explanation: string
}

const input = (id: string): Port => ({ id, direction: 'input', width: 1 })
const output: Port = { id: 'Y', direction: 'output', width: 1 }
const unary = (fn: (a: Bit) => Bit): [Port[], Evaluator] => [
  [input('A'), output],
  ({ A }) => ({ Y: [fn(A![0]!)] }),
]
const binary = (fn: (a: Bit, b: Bit) => Bit): [Port[], Evaluator] => [
  [input('A'), input('B'), output],
  ({ A, B }) => ({ Y: [fn(A![0]!, B![0]!)] }),
]
const invert = (bit: Bit): Bit => (bit === 1 ? 0 : 1)
const and = (a: Bit, b: Bit): Bit => a && b
const or = (a: Bit, b: Bit): Bit => a || b
const xor = (a: Bit, b: Bit): Bit => (a === b ? 0 : 1)

export function createRegistry() {
  const registry = new ComponentRegistry()
  function add(
    name: string,
    shape: Gate['symbol']['shape'],
    bubble: boolean,
    expression: string,
    explanation: string,
    [ports, evaluate]: [Port[], Evaluator],
  ) {
    const definition: Gate = {
      id: name,
      kind: 'primitive',
      version: 1,
      name,
      ports,
      symbol: { shape, bubble },
      expression,
      explanation,
    }
    registry.register(definition, evaluate)
  }
  add('AND', 'and', false, 'A · B', 'The output is 1 only when both inputs are 1.', binary(and))
  add('OR', 'or', false, 'A + B', 'The output is 1 when at least one input is 1.', binary(or))
  add('NOT', 'triangle', true, '¬A', 'The output is the opposite of the input.', unary(invert))
  add(
    'NAND',
    'and',
    true,
    '¬(A · B)',
    'The output is 0 only when both inputs are 1.',
    binary((a, b) => invert(and(a, b))),
  )
  add(
    'NOR',
    'or',
    true,
    '¬(A + B)',
    'The output is 1 only when both inputs are 0.',
    binary((a, b) => invert(or(a, b))),
  )
  add('XOR', 'xor', false, 'A ⊕ B', 'The output is 1 when the inputs differ.', binary(xor))
  add(
    'XNOR',
    'xor',
    true,
    '¬(A ⊕ B)',
    'The output is 1 when the inputs match.',
    binary((a, b) => invert(xor(a, b))),
  )
  add(
    'BUFFER',
    'triangle',
    false,
    'A',
    'The output always matches the input.',
    unary((a) => a),
  )
  registerAdders(registry)
  registerCombinational(registry)
  return registry
}
export function isGate(definition: ComponentDefinition): definition is Gate {
  return 'symbol' in definition
}
export type { Gate }
