import { useMemo, useState } from 'react'
import type { ExerciseSpec } from './domain/course'
import { generate, validateAnswer, type Feedback } from './domain/exercises'
import type { ComponentRegistry } from '../engine/registry'
import type { Score } from './domain/progress'

interface Props {
  spec: ExerciseSpec
  registry: ComponentRegistry
  score: Score | undefined
  submit: (correct: boolean, seed: number) => void
  index: number
}
export function Practice({ spec, registry, score, submit, index }: Props) {
  const [seed, setSeed] = useState(score?.seed ?? index + 7)
  const q = useMemo(() => generate(spec, seed, registry), [spec, seed, registry])
  const [answers, setAnswers] = useState<string[]>([])
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [hint, showHint] = useState(false)
  const [reveal, setReveal] = useState(false)
  const circuit = q.columns.length > 1
  const locked = reveal || !!feedback?.correct
  const ready = q.rows.every((_, i) =>
    Array.from({ length: q.outputCount }, (_, j) => answers[i * q.outputCount + j]?.trim()).every(
      Boolean,
    ),
  )
  function answer(i: number, text: string) {
    const next = [...answers]
    next[i] = text
    setAnswers(next)
    setFeedback(null)
  }
  function reset(advance: boolean) {
    if (advance) setSeed(seed + 1)
    setAnswers([])
    setFeedback(null)
    showHint(false)
    setReveal(false)
  }
  return (
    <form
      className="practice"
      onSubmit={(e) => {
        e.preventDefault()
        if (!ready || locked) return
        const result = validateAnswer(q, answers)
        setFeedback(result)
        submit(result.correct, seed)
      }}
    >
      <div className="kicker">
        Practice {index + 1} {score?.solved ? ' · ✓ Solved' : ''}{' '}
        {score ? ' · Attempts ' + score.attempts : ''}
      </div>
      <h3>{q.prompt}</h3>
      {q.choices ? (
        <div className="choices">
          {q.choices.map((choice, i) => (
            <label key={i}>
              <input
                type="radio"
                name="choice"
                value={i}
                disabled={locked}
                checked={answers[0] === String(i)}
                onChange={() => answer(0, String(i))}
              />
              {choice}
            </label>
          ))}
        </div>
      ) : circuit ? (
        <div className="math-scroll">
          <table className="question">
            <thead>
              <tr>
                {q.columns.map((id) => (
                  <th key={id}>{id}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {q.rows.map((row, i) => (
                <tr key={i}>
                  {row.given.map((v, j) => (
                    <td key={j}>{v}</td>
                  ))}
                  {row.expected.map((v, j) => {
                    const pos = i * q.outputCount + j
                    return (
                      <td key={'out' + j}>
                        {locked ? (
                          v
                        ) : (
                          <input
                            aria-label={q.columns[row.given.length + j] + ' row ' + (i + 1)}
                            inputMode="numeric"
                            maxLength={1}
                            placeholder="?"
                            value={answers[pos] ?? ''}
                            onChange={(e) => answer(pos, e.target.value)}
                          />
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <input
          aria-label="Your answer"
          placeholder="Your answer"
          value={answers[0] ?? ''}
          onChange={(e) => answer(0, e.target.value)}
          disabled={locked}
        />
      )}
      <div className="actions">
        {!locked && (
          <button className="primary" disabled={!ready}>
            Check answer
          </button>
        )}
        {!locked && (
          <button type="button" onClick={() => showHint(!hint)}>
            {hint ? 'Hide hint' : 'Hint'}
          </button>
        )}
        {feedback && !feedback.correct && !reveal && (
          <button type="button" onClick={() => setReveal(true)}>
            Show answer
          </button>
        )}
        {(feedback || reveal) && (
          <button type="button" onClick={() => reset(false)}>
            Retry
          </button>
        )}
        {!q.choices && (
          <button type="button" onClick={() => reset(true)}>
            New question
          </button>
        )}
      </div>
      {hint && !locked && <p>{q.hint}</p>}
      <div role="status">
        {reveal ? (
          <p>
            {!circuit &&
              'Answer · ' +
                (q.choices?.[Number(q.rows[0]!.expected[0])] ?? q.rows[0]!.expected[0]) +
                ' — '}
            {q.explanation}
          </p>
        ) : (
          feedback && <p>{feedback.message}</p>
        )}
      </div>
    </form>
  )
}
