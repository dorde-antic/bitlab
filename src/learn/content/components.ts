import { hasStorage } from '../../engine/registry'
import { isGate } from '../../components/gates'
import { portsOf } from '../../engine/model'
import { definitionKey, type ComponentRegistry } from '../../engine/registry'
import type { Lesson, LearningModule } from '../domain/course'
import { fundamentals } from './fundamentals'
import { organize } from '../domain/course'

interface Guide {
  category?: string
  objective: string
  example: string
  explanation?: string
  expression?: string
  related: string[]
  oneHot?: boolean
}
const guides: Record<string, Guide> = {
  AND: {
    objective: 'Require two conditions at once.',
    example: 'A register accepts new data only when both its select and write signals are high.',
    related: ['NAND', 'OR'],
  },
  OR: {
    objective: 'Combine independent requests.',
    example:
      'Two interrupt sources can share a request line through OR. Raise either input, then both.',
    related: ['NOR', 'AND'],
  },
  NOT: {
    objective: 'Reverse an active signal.',
    example: 'Invert an active-high enable to drive a device that responds to a low level.',
    related: ['BUFFER', 'NAND'],
  },
  NAND: {
    objective: 'Detect when a pair of conditions is incomplete.',
    example:
      'A memory chip with active-low selection can use NAND to respond only to two high address bits.',
    related: ['AND', 'NOT'],
  },
  NOR: {
    objective: 'Detect when all lines are clear.',
    example:
      'A zero detector can combine result bits through OR and invert the result. Try clearing both inputs.',
    related: ['OR', 'NOT'],
  },
  XOR: {
    objective: 'Detect a change between bits.',
    example: 'The low bit of a sum changes when exactly one operand is high. Compare 01 and 11.',
    related: ['XNOR', 'HALF_ADDER'],
  },
  XNOR: {
    objective: 'Test whether two bits agree.',
    example: 'An address comparator uses equality signals to decide whether two addresses match.',
    related: ['XOR', 'EQUAL1'],
  },
  BUFFER: {
    objective: 'Pass a value through unchanged.',
    example:
      'A physical buffer can drive several loads. This ideal model shows the bit value and omits electrical drive strength.',
    related: ['NOT'],
  },
  HALF_ADDER: {
    category: 'arithmetic',
    objective: 'Add two bits without an incoming carry.',
    explanation:
      'XOR gives the low sum bit. AND carries a 1 to the next column when both inputs are high.',
    expression: 'SUM = A ⊕ B, CARRY = A · B',
    example: 'Try 1 + 1. The low bit clears while the carry represents two in the next position.',
    related: ['XOR', 'FULL_ADDER'],
  },
  FULL_ADDER: {
    category: 'arithmetic',
    objective: 'Include a carry from a lower column.',
    explanation:
      'The first half adder combines A and B. The second adds CARRY_IN to the partial sum. OR combines their carries.',
    expression: 'SUM = A ⊕ B ⊕ CARRY_IN, CARRY_OUT = A · B + (A ⊕ B) · CARRY_IN',
    example:
      'An ALU can chain these stages. Set A high and B low, then toggle CARRY_IN to pass a carry onward.',
    related: ['HALF_ADDER', 'FULL_SUB'],
  },
  HALF_SUB: {
    category: 'arithmetic',
    objective: 'Subtract one bit and identify a borrow.',
    explanation:
      'XOR gives the difference. An inverted A and B feed AND, so only 0 − 1 needs a borrow.',
    expression: 'DIFF = A ⊕ B, BORROW = ¬A · B',
    example: 'A counter decrement needs a borrow when its lowest bit is zero.',
    related: ['FULL_SUB', 'HALF_ADDER'],
  },
  FULL_SUB: {
    category: 'arithmetic',
    objective: 'Subtract B and a borrow from A.',
    explanation:
      'Two half subtractors remove B and then BORROW_IN. An OR combines the two borrow signals.',
    expression: 'DIFF = A ⊕ B ⊕ BORROW_IN, BORROW_OUT = ¬A · B + ¬(A ⊕ B) · BORROW_IN',
    example:
      'In a multi-bit subtractor, set A and B equal. An incoming borrow now propagates to the next stage.',
    related: ['HALF_SUB', 'FULL_ADDER'],
  },
  MUX2: {
    category: 'routing',
    objective: 'Use a multiplexer to select one data source.',
    explanation:
      'The inverted select enables D0 when S is 0. S enables D1 when high. OR joins the two paths.',
    expression: 'Y = D0 · ¬S + D1 · S',
    example:
      'An ALU can choose a register or an immediate operand. Set D0 and D1 differently and toggle S.',
    related: ['MUX4', 'DEMUX2'],
  },
  MUX4: {
    category: 'routing',
    objective: 'Select one of four inputs with a multiplexer.',
    explanation:
      'Two selectors use S0 to choose within pairs. A third uses S1 to select a pair. Read S1 S0 as the binary index.',
    expression: 'Y = ¬S1 · (¬S0 · D0 + S0 · D1) + S1 · (¬S0 · D2 + S0 · D3)',
    example:
      'A register file can select among four words one bit at a time. Set only D2 high and select 10.',
    related: ['MUX2', 'DECODER2'],
  },
  DEMUX2: {
    category: 'routing',
    objective: 'Route one input to one of two destinations with a demultiplexer.',
    explanation:
      'A pair of AND gates receives D. Opposite select levels enable one gate at a time. The other output remains low.',
    expression: 'Y0 = D · ¬S, Y1 = D · S',
    example: 'Route a write-enable pulse to one of two banks. Hold D high and toggle S.',
    related: ['MUX2', 'DECODER2'],
  },
  DECODER2: {
    category: 'coding',
    objective: 'Turn a binary address into one active line.',
    explanation:
      'A1 and its inverse enable opposite demultiplexers. A0 chooses a line within the enabled pair. Exactly one output is high.',
    expression: 'Y0 = ¬A1 · ¬A0, Y1 = ¬A1 · A0, Y2 = A1 · ¬A0, Y3 = A1 · A0',
    example: 'A memory decoder selects bank 3 when both address bits are high.',
    related: ['ENCODER4', 'DEMUX2'],
  },
  ENCODER4: {
    category: 'coding',
    objective: 'Encode the index of a single active request.',
    explanation:
      'Exactly one D input must be high (one-hot). D0 represents 00 and needs no wire. OR gates collect the indices with each bit set. Zero or multiple requests have no defined index. The displayed raw bits have no priority meaning.',
    expression: 'Y1 = D2 + D3, Y0 = D1 + D3',
    example:
      'An interrupt controller can encode a request after arbitration. Raise D2 alone to get 10.',
    oneHot: true,
    related: ['DECODER2'],
  },
  EQUAL1: {
    category: 'comparison',
    objective: 'Compare two bits for equality.',
    explanation: 'An XNOR gate goes high for 00 and 11. Changing only one input breaks the match.',
    expression: 'EQ = ¬(A ⊕ B)',
    example: 'A cache tag comparison combines many bit matches with AND.',
    related: ['XNOR', 'COMPARE1'],
  },
  COMPARE1: {
    category: 'comparison',
    objective: 'Tell whether A is smaller, equal or larger.',
    explanation:
      'The equality block covers matching inputs. Two AND gates with opposite inverted inputs distinguish 01 from 10.',
    expression: 'LT = ¬A · B, EQ = ¬(A ⊕ B), GT = A · ¬B',
    example:
      'A processor can use comparison results for a conditional branch. Swap 01 and 10 to reverse the ordering.',
    related: ['EQUAL1'],
  },
}
const topics = [
  ['gates', 'Logic gates', ['tables']],
  ['arithmetic', 'Adders & subtractors', ['addition', 'subtraction']],
  ['routing', 'Data selection & routing', ['tables']],
  ['coding', 'Encoding & decoding', ['binary', 'tables']],
  ['comparison', 'Comparators', ['tables']],
] as const
export function buildCourse(registry: ComponentRegistry) {
  const modules: LearningModule[] = topics.map(([id, title]) => ({ id, title, lessons: [] }))
  for (const d of registry.list()) {
    if (
      hasStorage(registry, d) ||
      portsOf(d, 'input').length === 0 ||
      d.ports.some((p) => p.width !== 1) ||
      portsOf(d, 'input').length > 10
    )
      continue
    const guide: Guide = guides[d.id] ?? {
      objective: 'Trace the signals through ' + d.name + '.',
      example: 'Toggle inputs and compare adjacent rows.',
      related: [],
      explanation: 'Inspect each port to see how its signal changes.',
    }
    const component = { id: d.id, version: d.version }
    const topic = guide.category ?? (d.kind === 'primitive' ? 'gates' : 'other')
    if (!modules.some((m) => m.id === topic))
      modules.push({ id: topic, title: 'Other circuits', lessons: [] })
    const options = { component, oneHot: !!guide.oneHot }
    const lesson: Lesson = {
      component,
      id: definitionKey(d),
      title: d.name,
      objective: guide.objective,
      example: guide.example,
      prerequisites: [...(topics.find(([id]) => id === topic)?.[2] ?? ['tables'])],
      difficulty: d.kind === 'primitive' ? 'Beginner' : 'Intermediate',
      explanation: isGate(d) ? d.explanation : guide.explanation!,
      ...(isGate(d)
        ? { expression: portsOf(d, 'output')[0]!.id + ' = ' + d.expression }
        : guide.expression
          ? { expression: guide.expression }
          : {}),
      blocks: [{ kind: 'circuit', ...options }],
      exercises: [
        { kind: 'predict', ...options },
        { kind: 'table', ...options },
      ],
      related: guide.related.map((id) => definitionKey({ id, version: 1 })),
    }
    modules.find((m) => m.id === topic)!.lessons.push(lesson)
  }
  return organize([...fundamentals, ...modules], registry)
}

export function requiresOneHot(id: string) {
  return !!guides[id]?.oneHot
}
