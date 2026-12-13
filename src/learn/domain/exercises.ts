import { portsOf, type Signals } from '../../engine/model'
import type { ComponentRegistry } from '../../engine/registry'
import { truthTable } from '../../engine/simulate'
import type { ExerciseSpec } from './course'
import { bases, format, word, parseInteger, calculate, type Radix } from './numbers'

export interface Question {
  prompt: string
  hint: string
  explanation: string
  choices?: string[]
  columns: string[]
  rows: { given: string[]; expected: string[] }[]
  outputCount: number
  base: Radix
}
export interface Feedback {
  correct: boolean
  message: string
}
export function oneHot(inputs: Signals) {
  return Object.values(inputs).filter((v) => v[0] === 1).length === 1
}

export function generate(spec: ExerciseSpec, seed: number, registry: ComponentRegistry): Question {
  let state = Math.imul(seed, 2654435761) >>> 0
  const pick = (count: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return Math.floor((state / 2 ** 32) * count)
  }
  function single(
    prompt: string,
    answer: string,
    hint: string,
    explanation: string,
    base: Radix = 10,
  ): Question {
    return {
      prompt,
      hint,
      explanation,
      base,
      columns: ['Answer'],
      outputCount: 1,
      rows: [{ given: [], expected: [answer] }],
    }
  }
  if (spec.kind === 'choice')
    return {
      ...single(spec.question, String(spec.answer), spec.hint, spec.explanation),
      choices: spec.choices,
    }
  if (spec.kind === 'convert') {
    const n = spec.signed ? 128 + pick(128) : pick(256)
    const value = word(n, 8)
    const answer = spec.signed ? String(value.signed) : format(n, spec.to)
    const label = spec.signed ? 'signed decimal (8-bit two’s complement)' : bases[spec.to]
    return single(
      'Convert ' + format(n, spec.from) + ' from ' + bases[spec.from] + ' to ' + label + '.',
      answer,
      spec.signed
        ? 'Subtract 256 from the unsigned value when bit 7 is high.'
        : 'Write down the powers of the base. One hex digit covers four bits.',
      value.binary +
        '₂ = ' +
        (spec.signed ? value.signed : value.unsigned) +
        ' in ' +
        (spec.signed ? 'signed' : 'unsigned') +
        ' decimal. The same bits are ' +
        value.hex +
        ' in hex.',
      spec.to,
    )
  }
  if (spec.kind === 'arithmetic') {
    const a = pick(16),
      b = pick(16),
      subtract = spec.operation === 'subtract'
    const r = calculate(a, b, 4, spec.operation)
    return single(
      'Give the low four bits of ' +
        format(a, 2, 4) +
        (subtract ? ' − ' : ' + ') +
        format(b, 2, 4) +
        ' in binary.',
      r.result.binary,
      'Work right to left. Keep only the four result bits.',
      r.result.binary + ' with ' + (subtract ? 'borrow' : 'carry') + ' out ' + r.flag + '.',
      2,
    )
  }
  const component = registry.resolve(spec.component).definition
  const inputs = portsOf(component, 'input'),
    outputs = portsOf(component, 'output')
  const pool = truthTable(registry, registry.instantiate(spec.component, 'exercise')).filter(
    (r) => !spec.oneHot || oneHot(r.inputs),
  )
  const rows = Array.from(
    { length: spec.kind === 'predict' ? 1 : Math.min(4, pool.length) },
    () => {
      const row = pool.splice(pick(pool.length), 1)[0]!
      return {
        given: inputs.map((p) => String(row.inputs[p.id]![0])),
        expected: outputs.map((p) => String(row.outputs[p.id]![0])),
      }
    },
  )
  return {
    prompt:
      spec.kind === 'table'
        ? 'Complete the missing output cells.'
        : 'Predict the output bits before checking the circuit.',
    hint: spec.oneHot
      ? 'Read the index of the only high input.'
      : 'Trace the active inputs through ' + component.name + ' one stage at a time.',
    explanation: 'The table now shows the outputs calculated by the simulator.',
    base: 2,
    rows,
    outputCount: outputs.length,
    columns: [...inputs, ...outputs].map((p) => p.id),
  }
}
export function validateAnswer(q: Question, answers: string[]): Feedback {
  const expected = q.rows.flatMap((row) => row.expected)
  const correct =
    answers.length === expected.length &&
    expected.every((value, i) => {
      const text = answers[i]!.trim()
      return q.columns.length > 1
        ? text === value
        : parseInteger(text, q.base) === parseInteger(value, q.base)
    })
  return {
    correct,
    message: correct
      ? 'Correct. ' + q.explanation
      : 'Try again. Check the requested base and each input, or open the hint.',
  }
}
