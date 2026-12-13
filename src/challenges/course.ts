import { ComponentRegistry, type Resolver } from '../engine/registry'
import { portsOf, type Signals } from '../engine/model'
import { empty, place, resize, connect, pin, type Drawing } from '../editor/document'
import { layout } from '../learn/layout'
import { registerExamples } from './references'
import { signals, type Challenge, type Suite } from './bench'

const ref = (id: string) => ({ id, version: 1 })
const gates = ['AND', 'OR', 'NOT', 'NAND', 'NOR', 'XOR', 'XNOR', 'BUFFER', 'FIXED0', 'FIXED1']
const sums = [...gates, 'HALF_ADDER', 'FULL_ADDER', 'SPLIT4', 'JOIN4']
const buses = [...sums, 'SPLIT8', 'JOIN8', 'SPLIT2', 'JOIN2', 'MUX2', 'MUX4']
const clocked = [...buses, 'DFF', 'TFF', 'JKFF', 'SRFF', 'D_LATCH', 'SR_LATCH']
export function course(registry: ComponentRegistry) {
  const examples = new ComponentRegistry()
  registerExamples(examples, registry)
  const privateIds = new Set(examples.list().map((d) => d.id))
  const resolver: Resolver = {
    resolve: (r) => (privateIds.has(r.id) ? examples : registry).resolve(r),
  }
  const challenges: Challenge[] = []
  function add(
    id: string,
    title: string,
    target: string,
    goal: string,
    allowed: string[],
    hints: string[],
    prerequisite?: string,
    suite: Suite = { kind: 'exhaustive' },
    solution = target,
  ) {
    challenges.push({
      id,
      title,
      reference: ref(target),
      solution: ref(solution),
      goal,
      allowed,
      hints,
      suite,
      ...(prerequisite ? { prerequisite } : {}),
    })
  }
  function sequence(id: string, stimuli: number[][]): Suite {
    const inputs = portsOf(resolver.resolve(ref(id)).definition, 'input')
    const clock = inputs.findIndex((p) => p.id === 'CLK')
    const rows: Signals[] = []
    for (const data of stimuli) {
      for (const bit of clock < 0 ? [0] : [0, 1, 0]) {
        const values = [...data]
        if (clock >= 0) values.splice(clock, 0, bit)
        rows.push(signals(inputs, values))
      }
    }
    return { kind: 'sequence', rows }
  }
  add(
    'C01',
    'NOT from NAND',
    'NOT',
    'Invert A using NAND alone.',
    ['NAND'],
    ['Feed the same source into both pins.'],
    undefined,
    undefined,
    'INVERT',
  )
  add(
    'C02',
    'Exclusive OR',
    'XOR',
    'Raise Y only when the two inputs differ.',
    gates.filter((id) => id !== 'XOR'),
    ['Start with A OR B.', 'Suppress the case where both are high.'],
    'C01',
    undefined,
    'DIFFER',
  )
  add(
    'C03',
    'Half adder',
    'HALF_ADDER',
    'Add A and B. Report the low bit and carry separately.',
    gates,
    ['Which gate detects exactly one high input?', 'Carry requires both inputs high.'],
    'C02',
  )
  add(
    'C04',
    'Full adder',
    'FULL_ADDER',
    'Add A, B and CARRY_IN. Save a passing design for the next challenge.',
    [...gates, 'HALF_ADDER'],
    [
      'Add A and B first. Feed their sum into a second half adder.',
      'Combine the two carries with OR.',
    ],
  )
  add(
    'C05',
    '4-bit adder',
    'ADD4',
    'Add two words and a carry. Try four copies of your saved full adder.',
    sums,
    [
      'Split both buses. B0 is the least significant bit.',
      'Send each carry to the next stage and join the four sum bits.',
    ],
    'C04',
  )
  const bytes = [0, 1, 15, 16, 63, 85, 127, 128, 170, 240, 254, 255]
  const add8 = portsOf(registry.resolve(ref('ADD8')).definition, 'input')
  add(
    'C06',
    '8-bit adder',
    'ADD8',
    'Chain smaller adders and propagate the carry across the nibble boundary.',
    [...sums, 'SPLIT8', 'JOIN8', 'ADD4'],
    ['Use a pair of 4-bit adders.', 'Test 255 + 0 + 1.'],
    'C05',
    {
      kind: 'vectors',
      rows: bytes.flatMap((a) => bytes.flatMap((b) => [0, 1].map((c) => signals(add8, [a, b, c])))),
    },
  )
  add('C07', 'Multiplexer', 'MUX2', 'Select D0 when S is low and D1 when S is high.', gates, [
    'Gate the two paths with opposite select signals.',
  ])
  add(
    'C08',
    'Logical shifter',
    'SHIFT',
    'Shift A one place left for RIGHT=0 or right for RIGHT=1. Fill with zeros.',
    buses,
    ['Choose a neighboring bit with one MUX per output.'],
    'C07',
  )
  add(
    'C09',
    '4-bit ALU',
    'ALU4',
    'OP 00 adds, 01 selects AND, 10 OR and 11 XOR. Only addition can raise CARRY.',
    [...buses, 'ADD4'],
    ['Use one 4-to-1 MUX per bit.', 'Gate carry with a test for OP=00.'],
    'C08',
  )
  add(
    'C10',
    'D latch',
    'D_LATCH',
    'Track D while EN is high, hold while low and clear immediately on RESET.',
    [...gates, 'SR_LATCH'],
    ['Generate mutually exclusive S and R using D and its inverse.'],
    undefined,
    sequence('D_LATCH', [
      [0, 0, 0],
      [1, 1, 0],
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 1],
      [1, 1, 0],
    ]),
    'GATED',
  )
  add(
    'C11',
    '8-bit register',
    'REG8',
    'Load BUS on rising edges with LOAD high. RESET has priority on rising edges.',
    [...clocked, 'REG4'],
    ['Share control signals across both halves.'],
    'C10',
    sequence('REG8', [
      [255, 0, 0],
      [165, 1, 0],
      [90, 0, 0],
      [90, 1, 0],
      [0, 0, 0],
      [255, 1, 1],
      [129, 1, 0],
      [3, 0, 1],
      ...Array.from({ length: 8 }, (_, i) => [2 ** i, 1, 0]),
    ]),
  )
  add(
    'C12',
    'Shift register',
    'SHIFT4',
    'Shift toward B3 and capture SERIAL in B0 on rising edges. RESET clears all bits on a rising edge.',
    clocked,
    ['All four D flip-flops share one clock.'],
    'C11',
    sequence(
      'SHIFT4',
      [1, 0, 1, 1, 0, 0, 0, 0, 1, 1, 1, 0, 1].map((v, i) => [v, i === 10 ? 1 : 0]),
    ),
  )
  add(
    'C13',
    'Counter',
    'COUNT4',
    'Count modulo 16 on enabled rising edges. Hold when disabled and clear on synchronous RESET.',
    [...clocked, 'REG4', 'ADD4'],
    ['Feed the register output through an incrementer and back to the data input.'],
    'C12',
    sequence('COUNT4', [
      [0, 0],
      ...Array.from({ length: 18 }, () => [1, 0]),
      [0, 0],
      [1, 1],
      [1, 0],
      [0, 1],
    ]),
  )
  return { challenges, resolver }
}

export function starter(c: Challenge, r: Resolver): Drawing {
  const target = r.resolve(c.reference).definition
  let doc: Drawing = { ...empty(), name: c.title }
  for (const direction of ['input', 'output'] as const) {
    for (const [i, p] of portsOf(target, direction).entries()) {
      doc = place(
        doc,
        direction === 'input' ? 'switch' : 'probe',
        { x: direction === 'input' ? 0 : 920, y: i * 135 },
        r,
        p.id,
      )
      if (p.width > 1) doc = resize(doc, doc.nodes.at(-1)!.id, p.width)
    }
  }
  return doc
}

// Expand one level into normal editable parts. No reference block is placed on the canvas.
export function example(c: Challenge, r: Resolver): Drawing {
  if (!c.solution) throw new Error('No worked example.')
  const target = r.resolve(c.solution).definition
  if (target.kind !== 'composite') throw new Error('Expected a composite example.')
  const scene = layout(target, r)
  let doc = starter(c, r)
  const ids = new Map<string, string>()
  for (const n of doc.nodes) {
    ids.set(n.label, n.id)
    if (n.part === 'probe')
      doc = {
        ...doc,
        positions: {
          ...doc.positions,
          [n.id]: { x: scene.width * 2 + 340, y: doc.positions[n.id]!.y },
        },
      }
  }
  const parts = new Map<string, string>()
  for (const b of scene.blocks) {
    const { id, version } = b.component
    doc = place(doc, { id, version }, { x: 240 + 2 * b.x, y: Math.round(b.y * 1.4) }, r)
    parts.set(b.id, doc.nodes.at(-1)!.id)
  }
  const endpoint = (p: ReturnType<typeof pin>) =>
    p.instanceId === null ? pin(null, ids.get(p.portId)!) : pin(parts.get(p.instanceId)!, p.portId)
  for (const n of target.circuit.nets)
    for (const sink of n.sinks) doc = connect(doc, endpoint(n.driver), endpoint(sink), r)
  return doc
}
