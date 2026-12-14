import { assemble, isa, programs } from '../cpu/isa'
import { cpuRef } from '../cpu/processor'
import { portsOf } from '../engine/model'
import type { Resolver } from '../engine/registry'
import { signals, type Challenge, type Suite, type TimedSuite } from './bench'

const ref = (id: string) => ({ id, version: 1 })
const image = (source: string) => assemble(source).map((l) => l.value)
export function processorCourse(
  resolver: Resolver,
  logic: string[],
  clocked: string[],
  sequence: (id: string, stimuli: number[][]) => TimedSuite,
): Challenge[] {
  const tasks: Challenge[] = []
  function task(
    id: string,
    title: string,
    target: string,
    goal: string,
    allowed: string[],
    hints: string[],
    suite: Suite,
    solution = target,
  ) {
    const previous = tasks.at(-1)
    tasks.push({
      id,
      title,
      reference: ref(target),
      goal,
      allowed,
      hints,
      suite,
      solution: ref(solution),
      ...(previous ? { prerequisite: previous.id } : {}),
    })
  }
  const storage = [...clocked, 'REG4', 'REG8', 'ADD4', 'ADD8', 'WRITEBACK']
  task(
    'C14',
    'Register file',
    'DUAL_READ',
    'Write DATA to ADDR on a rising edge with WE high. Read LEFT and RIGHT independently as A and B. RESET clears all four registers on a rising edge.',
    [...storage, 'RF4', 'RF4_READ'],
    [
      'Use a register file and two read ports. Fan out R0–R3 to both readers and the four register probes.',
    ],
    sequence('DUAL_READ', [
      ...[17, 66, 165, 255].map((v, i) => [1, i, v, i, 3 - i, 0]),
      ...Array.from({ length: 16 }, (_, i) => [0, i % 4, 0, i >> 2, i % 4, 0]),
      [1, 2, 9, 2, 2, 0],
      [1, 1, 77, 0, 1, 1],
      [0, 0, 0, 2, 3, 0],
    ]),
  )
  task(
    'C15',
    'Program counter',
    'PC8',
    'Hold when EN is low. On enabled rising edges increment modulo 256 or load TARGET when JUMP is high. Synchronous RESET wins.',
    storage,
    [
      'Feed Q back through an 8-bit adder with B = 0 and carry in = 1.',
      'Use the writeback MUX with SEL = 00 for increment and 01 for TARGET.',
    ],
    sequence('PC8', [
      [0, 0, 9, 0],
      [1, 0, 128, 0],
      [0, 1, 37, 0],
      [1, 1, 254, 0],
      [1, 0, 0, 0],
      [1, 0, 5, 0],
      [1, 1, 85, 0],
      [0, 0, 0, 0],
      [1, 1, 99, 1],
      [1, 0, 0, 0],
      [0, 0, 0, 1],
    ]),
    'NEXT_PC',
  )
  task(
    'C16',
    'Instruction memory',
    'FETCH16',
    'Read the Sum 1 to 5 ROM at ADDR. Capture the word in IR on enabled rising edges. Hold otherwise. RESET clears IR synchronously.',
    [...storage, 'ROM256', 'IR16'],
    [
      'Connect Program ROM to an instruction register. Only the test run loads the image. Unused addresses contain HALT.',
    ],
    {
      ...sequence('FETCH16', [
        [0, 1, 0],
        [1, 0, 0],
        [3, 1, 0],
        [255, 1, 0],
        [5, 1, 0],
        [2, 1, 1],
        ...Array.from({ length: 9 }, (_, i) => [i, 1, 0]),
      ]),
      image: image(programs[0]!.source),
    },
  )
  const decoder = portsOf(resolver.resolve(ref('CONTROL')).definition, 'input')
  const words = isa.flatMap((op) =>
    [0, 1, 2, 3].map(
      (i) =>
        image(
          op.name +
            ' ' +
            op.args
              .map((arg, j) =>
                arg === 'reg'
                  ? 'R' + ((i + j) % 4)
                  : String([0, 5, 10, arg === 'addr' ? 15 : 255][i]),
              )
              .join(', '),
        )[0]!,
    ),
  )
  task(
    'C17',
    'Control unit',
    'CONTROL',
    'Decode IR using Z and C. Only assert WE, STORE, FLAGS, JUMP, ADV and HALT during EXEC. Leave data fields available during fetch.',
    [...logic, 'DECODE16', 'SPLIT16', 'JOIN16'],
    [
      'Use the ungated decoder for instruction fields and branch conditions. AND each control strobe with EXEC.',
    ],
    {
      kind: 'vectors',
      rows: [...new Set(words)].flatMap((w) =>
        Array.from({ length: 8 }, (_, i) => signals(decoder, [w, i >> 2, (i >> 1) & 1, i & 1])),
      ),
    },
    'STROBES',
  )
  const cpuParts = [
    ...storage,
    'RF4',
    'RF4_READ',
    'PC8',
    'ROM256',
    'IR16',
    'CONTROL',
    'DECODE16',
    'FLAGS',
    'RAM16',
    'RAM16_READ',
    'ALU8',
    'NEGATE_B',
    'RESULT8',
    'SPLIT16',
    'JOIN16',
  ]
  const source = `LDI R0, 255
LDI R1, 1
ADD R0, R1
JC start
HALT
start: LDI R2, 3
loop: ADD R0, R2
SUB R2, R1
JNZ loop
STORE R0, 3
LOAD R3, 3
CMP R3, R0
JZ done
HALT
done: XOR R2, R3
HALT`
  task(
    'C18',
    'Assemble your CPU',
    cpuRef.id,
    'Wire a two-phase CPU. Tests compare every exposed signal through reset, fetch, execution, branches, RAM transfers and halt.',
    cpuParts,
    [
      'Use the C14 block with RD driving ADDR and LEFT, RS driving RIGHT and A/B feeding the ALU. C16 replaces ROM and IR together.',
      'Start with a T flip-flop for EXEC. Use its inverse for instruction load. Share CLK and RESET.',
      'Connect PC to ROM, IR to control, and route the ALU and RAM through writeback. Reuse your saved counter and control unit.',
    ],
    {
      ...sequence(
        cpuRef.id,
        [1, ...Array<number>(48).fill(0), 1, 0, 0].map((reset) => [reset]),
      ),
      image: image(source),
    },
  )
  task(
    'C19',
    'Run your first program',
    cpuRef.id,
    'Add the two supplied bytes R0 and R1 modulo 256. Leave the sum in R0, store it at RAM[3], load it into R3 and halt.',
    cpuParts,
    ['ADD R0, R1 writes the result to R0. Use STORE R0, 3 and LOAD R3, 3.'],
    {
      kind: 'assembly',
      budget: 16,
      starter: '; R0 and R1 are ready\nADD R0, R1\n; Store and reload the sum\nHALT',
      solution: 'ADD R0, R1\nSTORE R0, 3\nLOAD R3, 3\nHALT',
      rows: [
        [3, 5, 8],
        [255, 1, 0],
        [128, 129, 1],
        [0, 43, 43],
      ].map(([a, b, y]) => ({
        initial: { R0: a!, R1: b! },
        expected: { R0: y!, RAM3: y!, R3: y! },
      })),
    },
  )
  task(
    'C20',
    'Write a loop',
    cpuRef.id,
    'Sum 1 through R1 in R0. Count R1 down to zero, store the sum at RAM[3] and halt. Take a backward branch for inputs above one.',
    cpuParts,
    ['Use R2 as a constant 1. SUB updates Z. JNZ loop repeats while the counter is nonzero.'],
    {
      kind: 'assembly',
      budget: 64,
      starter:
        '; R0 = 0, R1 = count\nLDI R2, 1\nloop: ADD R0, R1\n; Decrement and branch\nSTORE R0, 3\nHALT',
      solution: 'LDI R2, 1\nloop: ADD R0, R1\nSUB R1, R2\nJNZ loop\nSTORE R0, 3\nHALT',
      rows: [
        [1, 1],
        [2, 3],
        [5, 15],
        [10, 55],
      ].map(([n, sum]) => ({
        initial: { R0: 0, R1: n! },
        expected: { R0: sum!, R1: 0, RAM3: sum! },
        loop: n! > 1,
      })),
    },
  )
  return tasks
}
