import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { binary } from '../components/buses'
import type { Drawing } from '../editor/document'
import { portsOf, type Signals } from '../engine/model'
import type { ComponentRegistry } from '../engine/registry'
import type { Report } from './bench'
import type { Library } from '../library/catalog'
import { dispatch } from './dispatch'
import { course, example, starter } from './course'
import { record, unlocked, type ChallengeStore, type Progress } from './progress'
import './challenges.css'

function values(signals: Signals) {
  return (
    Object.entries(signals)
      .map(([id, bits]) => id + '=' + binary(bits))
      .join('  ') || '—'
  )
}
export function Results({ report }: { report: Report }) {
  return (
    <div role="status" className="checks">
      <strong data-pass={!report.failures.length}>
        {report.failures.length ? 'Failed' : 'Passed'} · {report.passed}/{report.total}
      </strong>
      {report.failures.length > 0 && (
        <>
          <span>
            {' '}
            Check {report.failures[0]!.outputs.join(', ')} on row {report.failures[0]!.row}. Showing
            the first {report.failures.length} failures.
          </span>
          <div className="failures">
            <table>
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Inputs</th>
                  <th>Expected</th>
                  <th>Actual</th>
                  <th>Mismatch</th>
                </tr>
              </thead>
              <tbody>
                {report.failures.map((f) => (
                  <tr key={f.row}>
                    <td>{f.row}</td>
                    <td>{values(f.inputs)}</td>
                    <td>{values(f.expected)}</td>
                    <td>{values(f.actual)}</td>
                    <td>{f.outputs.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
interface Props {
  doc: Drawing
  entries: Library['entries']
  registry: ComponentRegistry
  store: ChallengeStore
  replace: (d: Drawing) => void
  publish: () => void
}
type Result = { doc: Drawing; report?: Report; error?: string }
export function Panel({ doc, entries, registry, store, replace, publish }: Props) {
  const { challenges, resolver } = useMemo(() => course(registry), [registry])
  const [progress, setProgress] = useState(() => store.load())
  const [warning, warn] = useState(false)
  const [id, choose] = useState(challenges[0]!.id)
  const [result, setResult] = useState<Result>()
  const [drafts, edit] = useState<Record<string, string>>({})
  const [saved, note] = useState('')
  const c = challenges.find((item) => item.id === id)
  // Only the netlist affects grading. Moving parts or changing live switches is harmless.
  const current =
    result?.doc.nodes === doc.nodes && result.doc.nets === doc.nets ? result : undefined
  const report = current?.report
  const error = current?.error
  const pass = report && report.passed === report.total
  const next = challenges.find((item) => item.prerequisite === id)
  const terminals = doc.nodes.filter((n) => n.part === 'probe' || n.part === 'switch')
  const signature = JSON.stringify(terminals.map((n) => [n.part, n.label, n.width ?? 1]))
  const text = drafts[signature] ?? progress.benches[signature] ?? ''
  function persist(p: Progress) {
    setProgress(p)
    const ok = store.save(p)
    warn(!ok)
    return ok
  }
  function select(value: string) {
    choose(value)
    setResult(undefined)
    note('')
  }
  const [busy, setBusy] = useState(false)
  const cancel = useRef<() => void>(() => {})
  useLayoutEffect(() => {
    setBusy(false)
    return () => cancel.current()
  }, [doc.nodes, doc.nets, id, text, entries])
  function run() {
    cancel.current()
    setResult(undefined)
    setBusy(true)
    cancel.current = dispatch({ doc, entries, id, text }, (outcome) => {
      setBusy(false)
      setResult({ doc, ...outcome })
      if (c)
        persist(
          record(
            progress,
            c,
            'report' in outcome && outcome.report.passed === outcome.report.total,
          ),
        )
    })
  }
  const completed = challenges.filter((item) => progress.completed.includes(item.id)).length
  const target = c && resolver.resolve(c.reference).definition
  const count =
    c && target
      ? c.suite.kind === 'exhaustive'
        ? 2 ** portsOf(target, 'input').reduce((n, p) => n + p.width, 0)
        : c.suite.rows.length
      : 0
  return (
    <section className="challenges" aria-label="Challenges and testbench">
      <div className="challenge-actions">
        <strong>
          Challenges · {completed}/{challenges.length}
        </strong>
        <select aria-label="Challenge" value={id} onChange={(e) => select(e.target.value)}>
          {challenges.map((item) => (
            <option key={item.id} value={item.id} disabled={!unlocked(item, progress)}>
              {item.id} · {item.title}
              {progress.completed.includes(item.id)
                ? ' ✓'
                : !unlocked(item, progress)
                  ? ' · needs ' + item.prerequisite
                  : ''}
            </option>
          ))}
          <option value="custom">Custom testbench</option>
        </select>
        <button aria-pressed={!c} onClick={() => select(c ? 'custom' : challenges[0]!.id)}>
          {c ? 'Custom testbench' : 'Guided challenges'}
        </button>
        {c && (
          <button
            onClick={() => {
              setResult(undefined)
              replace(starter(c, resolver))
            }}
          >
            Load starter
          </button>
        )}
        {busy ? (
          <>
            <span role="status">Running tests…</span>
            <button
              onClick={() => {
                cancel.current()
                setBusy(false)
              }}
            >
              Cancel tests
            </button>
          </>
        ) : (
          <button className="run-tests" onClick={run}>
            Run tests{count ? ' · ' + count : ''}
          </button>
        )}
        {pass && <button onClick={publish}>Save passing component</button>}
        {pass && next && <button onClick={() => select(next.id)}>Next · {next.title}</button>}
      </div>
      {c && target ? (
        <div key={id}>
          <p>
            {c.goal}{' '}
            <small>
              {progress.attempts[id] ?? 0} attempts ·{' '}
              {c.suite.kind === 'exhaustive'
                ? 'All input combinations'
                : c.suite.kind === 'sequence'
                  ? 'Ordered timing samples'
                  : 'Selected boundary cases'}
            </small>
          </p>
          <p className="contract">
            {target.ports.map((p) => (
              <span key={p.id}>
                {p.direction === 'input' ? 'IN' : 'OUT'} {p.id}[{p.width}]
              </span>
            ))}
          </p>
          <div className="guidance">
            <details>
              <summary>Allowed parts</summary>
              {c.allowed
                .map((id) => registry.resolve({ id, version: 1 }).definition.name)
                .join(' · ')}
              . Custom blocks may use these parts internally.
            </details>
            {c.hints.map((hint, i) => (
              <details key={hint}>
                <summary>Hint {i + 1}</summary>
                {hint}
              </details>
            ))}
            {c.solution && (
              <details>
                <summary>Worked solution</summary>Replaces the canvas with an editable example. Save
                your work first or use Undo.{' '}
                <button
                  onClick={() => {
                    setResult(undefined)
                    replace(example(c, resolver))
                  }}
                >
                  Load example
                </button>
              </details>
            )}
          </div>
        </div>
      ) : (
        <>
          <p>
            One row per sample. Enter binary words, most significant bit first. Row one initializes
            the simulation. Include both clock levels for each pulse.
          </p>
          <p className="contract">
            {['switch', 'probe'].map((part, i) => (
              <span key={part}>
                {i ? '→ ' : ''}
                {terminals
                  .filter((n) => n.part === part)
                  .map((n) => n.label + '[' + (n.width ?? 1) + ']')
                  .join(' ') || '—'}
              </span>
            ))}
          </p>
          <textarea
            aria-label="Test vectors"
            rows={4}
            maxLength={100000}
            placeholder={'0 0 -> 0 0\n1 1 -> 0 1'}
            value={text}
            onChange={(e) => {
              edit({ ...drafts, [signature]: e.target.value })
              setResult(undefined)
              note('')
            }}
          />
          <button
            onClick={() => {
              if (persist({ ...progress, benches: { ...progress.benches, [signature]: text } }))
                note(signature)
            }}
          >
            Save vectors for these ports
          </button>
          {signature === saved && ' Saved'}
        </>
      )}
      {warning && <p role="alert">Storage unavailable. Progress is in memory only.</p>}
      {error && <p role="alert">{error}</p>}
      {report && <Results report={report} />}
    </section>
  )
}
