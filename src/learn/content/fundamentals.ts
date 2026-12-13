import type { Block, ExerciseSpec, LearningModule, Lesson } from '../domain/course'
import type { Radix } from '../domain/numbers'
function choice(
  question: string,
  choices: string[],
  answer: number,
  hint: string,
  explanation: string,
): ExerciseSpec {
  return { kind: 'choice', question, choices, answer, hint, explanation }
}
const convert = (from: Radix, to: Radix): ExerciseSpec => ({ kind: 'convert', from, to })
const bits = (initial: number): Block => ({ kind: 'word', initial })
function lesson(
  id: string,
  title: string,
  objective: string,
  explanation: string,
  example: string,
  block: Block,
  exercises: ExerciseSpec[],
  prerequisites: string[] = [],
): Lesson {
  return {
    id,
    title,
    objective,
    explanation,
    example,
    blocks: [block],
    exercises,
    prerequisites,
    related: [],
    difficulty: 'Beginner',
  }
}
export const fundamentals: LearningModule[] = [
  {
    id: 'numbers',
    title: 'Bits & number systems',
    lessons: [
      lesson(
        'bit',
        'What is a bit?',
        'Use two states to represent a decision.',
        'A bit has two possible values, 0 and 1. Think of a switch. Each click flips its state. A group of eight bits is a byte.',
        'A processor can use one bit to say whether a result was zero. Toggle the rightmost bit below and watch the decimal value.',
        bits(0),
        [
          choice(
            'How many different patterns can two independent bits hold?',
            ['2', '4', '8'],
            1,
            'Each bit doubles the choices.',
            'The patterns are 00, 01, 10 and 11.',
          ),
        ],
      ),
      lesson(
        'binary',
        'Binary to decimal',
        'Read a bit pattern using its place values.',
        'In decimal, each step left multiplies the weight by ten. In binary, it doubles it. Start at 1 on the right and add the weights of the active bits.',
        'A memory address ending in 1101 selects offset 8 + 4 + 1 = 13 within a 16-byte block.',
        bits(13),
        [convert(2, 10)],
        ['bit'],
      ),
      lesson(
        'decimal',
        'Decimal to binary',
        'Build an unsigned value from powers of two.',
        'Start with the largest power of two that fits. Turn on its bit, subtract that weight and repeat until nothing remains.',
        'To store 11 in a counter, take 8, then 2, then 1. The four low bits read 1011. Try building 14.',
        bits(11),
        [convert(10, 2)],
        ['binary'],
      ),
      lesson(
        'hex',
        'Hexadecimal',
        'Translate between hex, decimal and binary.',
        'Hex uses sixteen digits. A through F mean 10 through 15. Group binary digits in fours from the right and translate each group independently.',
        'A debugger can display the byte 1010 1111 as AF. In decimal this is 10 × 16 + 15 = 175. Set the width to 8 and enter AF.',
        bits(175),
        [convert(16, 10), convert(2, 16), convert(16, 2), convert(10, 16)],
        ['binary'],
      ),
      lesson(
        'unsigned',
        'Unsigned integers',
        'Find the range of a fixed-width word.',
        'With n bits there are 2ⁿ patterns. Counting from zero makes the largest unsigned value 2ⁿ − 1. Narrowing a word drops high bits.',
        'An 8-bit counter goes from 255 to 0 on the next increment. Turn every bit on and compare the ranges at different widths.',
        bits(255),
        [
          choice(
            'What is the largest unsigned 4-bit value?',
            ['8', '15', '16'],
            1,
            'Count from zero.',
            '1111 represents 8 + 4 + 2 + 1 = 15.',
          ),
        ],
        ['decimal'],
      ),
      lesson(
        'signed',
        'Signed integers & two’s complement',
        'Interpret the same bits as positive or negative.',
        'In two’s complement the leftmost bit has negative weight. If it is high, subtract 2ⁿ from the unsigned value. To negate a representable value, flip every bit and add one. The most negative value has no positive counterpart at that width.',
        'An 8-bit temperature offset of −3 is 11111101. Its unsigned interpretation is 253. Type −3 in the signed field and compare.',
        bits(253),
        [{ kind: 'convert', from: 2, to: 10, signed: true }],
        ['unsigned'],
      ),
    ],
  },
  {
    id: 'math',
    title: 'Binary arithmetic',
    lessons: [
      lesson(
        'addition',
        'Binary addition',
        'Follow a carry across bit positions.',
        'Start at the right. Add the two digits and the incoming carry. A total of 2 produces 0 with a carry of 1. A total of 3 produces 1 with a carry of 1.',
        'An address increment from 0111 to 1000 sends a carry through three positions. Step through it below.',
        { kind: 'arithmetic', operation: 'add', a: 7, b: 1 },
        [{ kind: 'arithmetic', operation: 'add' }],
        ['binary'],
      ),
      lesson(
        'subtraction',
        'Binary subtraction',
        'Track a borrow from the next higher position.',
        'Subtract the lower digit and incoming borrow from the upper digit. If the total is negative, add 2 to this digit and send a borrow of 1 to the next position.',
        'Decrementing a stack index from 1000 to 0111 borrows across three zeros. Try 0 − 1 to see unsigned wraparound.',
        { kind: 'arithmetic', operation: 'subtract', a: 8, b: 1 },
        [{ kind: 'arithmetic', operation: 'subtract' }],
        ['addition'],
      ),
      lesson(
        'overflow',
        'Carry & signed overflow',
        'Distinguish a carry out from signed overflow.',
        'Carry out signals that an unsigned sum exceeds the word. Signed overflow means the exact signed result is outside the representable range. Adding two positive values and getting a negative pattern is one example.',
        'At four bits, 7 + 1 produces 1000 with signed overflow and no carry. Compare 15 + 1, which has carry but no signed overflow. CPUs can record these conditions separately.',
        { kind: 'arithmetic', operation: 'add', a: 7, b: 1 },
        [
          choice(
            'In four bits, which flag is set for 0111 + 0001?',
            ['Carry only', 'Signed overflow only', 'Both'],
            1,
            'Compare the signed maximum with the unsigned maximum.',
            '8 fits unsigned, but the signed maximum is 7.',
          ),
        ],
        ['signed', 'addition'],
      ),
    ],
  },
  {
    id: 'logic',
    title: 'Boolean reasoning',
    lessons: [
      lesson(
        'boolean',
        'Boolean algebra',
        'Combine true and false conditions.',
        'Treat 1 as true and 0 as false. A · B means both, A + B means either or both, and ¬A flips A. Here + means OR, so 1 + 1 is 1. De Morgan’s rule gives ¬(A · B) = ¬A + ¬B.',
        'A write should happen only when both select and write-enable are high. Toggle either input and watch the result.',
        { kind: 'circuit', component: { id: 'AND', version: 1 } },
        [
          choice(
            'Which expression is equivalent to ¬(A + B)?',
            ['¬A · ¬B', '¬A + ¬B', 'A · B'],
            0,
            'Invert both terms and exchange OR with AND.',
            'Neither input can be high for the expression to be true.',
          ),
        ],
        ['bit'],
      ),
      lesson(
        'tables',
        'Reading truth tables',
        'Match each input pattern to an output.',
        'A truth table lists all possible inputs. Each additional binary input doubles the number of rows. Read across a row to find the corresponding outputs.',
        'XOR detects a difference between two bits. Select the 01 row, then the 11 row, and compare the output.',
        { kind: 'circuit', component: { id: 'XOR', version: 1 } },
        [{ kind: 'table', component: { id: 'XOR', version: 1 } }],
        ['boolean'],
      ),
    ],
  },
]
