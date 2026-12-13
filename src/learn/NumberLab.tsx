import { useLayoutEffect, useRef, useState } from 'react'
import {
  calculate,
  parseWord,
  range,
  resize,
  widths,
  word,
  type Width,
  type Radix,
  type Operation,
} from './domain/numbers'
interface Preferences {
  width: Width
  onWidth: (width: Width) => void
}
function WidthControl({ width, onWidth }: Preferences) {
  return (
    <label>
      Word size{' '}
      <select value={width} onChange={(e) => onWidth(Number(e.target.value) as Width)}>
        {widths.map((n) => (
          <option key={n} value={n}>
            {n} bits
          </option>
        ))}
      </select>
    </label>
  )
}
function Field({
  label,
  value,
  base,
  width,
  change,
  signed = false,
}: {
  label: string
  value: string
  base: Radix
  width: Width
  change: (n: number) => void
  signed?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const invalid = draft !== null && parseWord(draft, base, width, signed) === null
  return (
    <label>
      {label}
      <input
        spellCheck={false}
        aria-invalid={invalid}
        value={draft ?? value}
        onBlur={() => setDraft(null)}
        onChange={(e) => {
          const text = e.target.value
          setDraft(text)
          const next = parseWord(text, base, width, signed)
          if (next !== null) change(next)
        }}
      />
      {invalid && <span role="alert">Enter a valid {width}-bit value.</span>}
    </label>
  )
}

export function WordLab({ initial, width, onWidth }: Preferences & { initial: number }) {
  const [raw, setRaw] = useState(() => resize(initial, width))
  const current = word(raw, width)
  const bounds = range(width)
  return (
    <section className="lab">
      <div className="heading">
        <h2>Bit explorer</h2>
        <WidthControl
          width={width}
          onWidth={(n) => {
            setRaw(resize(raw, n))
            onWidth(n)
          }}
        />
      </div>
      <div className="bitstrip">
        {current.bits.map((bit) => (
          <button
            key={bit.position}
            aria-label={'Bit ' + bit.position + ', weight ' + bit.weight}
            aria-pressed={bit.digit === '1'}
            onClick={() => setRaw(bit.toggled)}
          >
            <small>{bit.weight}</small>
            <b>{bit.digit}</b>
          </button>
        ))}
      </div>
      <div className="fields">
        <Field label="Binary" base={2} value={current.binary} width={width} change={setRaw} />
        <Field
          label="Unsigned decimal"
          base={10}
          value={String(raw)}
          width={width}
          change={setRaw}
        />
        <Field
          label="Signed decimal"
          signed
          base={10}
          value={String(current.signed)}
          width={width}
          change={setRaw}
        />
        <Field label="Hexadecimal" base={16} value={current.hex} width={width} change={setRaw} />
      </div>
      <p className="readout" aria-live="polite">
        Unsigned 0 … {bounds.max} · Signed {bounds.minSigned} … {bounds.maxSigned}
      </p>
    </section>
  )
}

export function ArithmeticLab({
  a,
  b,
  width,
  onWidth,
  operation,
}: Preferences & { a: number; b: number; operation: Operation }) {
  const [left, setLeft] = useState(() => resize(a, width))
  const [right, setRight] = useState(() => resize(b, width))
  const [step, go] = useState(0)
  const r = calculate(left, right, width, operation)
  const scroll = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = scroll.current
    const cell = box?.querySelector('td[aria-current]')
    if (!box || !cell) return
    box.scrollLeft +=
      cell.getBoundingClientRect().left - box.getBoundingClientRect().left - box.clientWidth / 2
  }, [step, width])
  const flag = operation === 'add' ? 'Carry' : 'Borrow'
  const symbol = operation === 'add' ? '+' : '−'
  const current = r.steps[step]!
  function change(x: number, y: number) {
    go(0)
    setLeft(x)
    setRight(y)
  }
  return (
    <section className="lab">
      <div className="heading">
        <h2>Column by column</h2>
        <WidthControl
          width={width}
          onWidth={(n) => {
            change(resize(left, n), resize(right, n))
            onWidth(n)
          }}
        />
      </div>
      <div className="fields operands">
        <Field
          label="A · unsigned"
          value={String(left)}
          width={width}
          base={10}
          change={(x) => change(x, right)}
        />
        <Field
          label="B · unsigned"
          value={String(right)}
          width={width}
          base={10}
          change={(y) => change(left, y)}
        />
      </div>
      <div ref={scroll} className="math-scroll">
        <table className="columns" aria-label="Binary arithmetic steps">
          <tbody>
            {(['incoming', 'x', 'y', 'digit', 'outgoing'] as const).map((field, index) => (
              <tr key={field}>
                <th scope="row">
                  {[flag + ' in', 'A', symbol + ' B', 'Result', flag + ' out'][index]}
                </th>
                {[...r.steps].reverse().map((s) => (
                  <td key={s.position} aria-current={step === s.position ? 'step' : undefined}>
                    {s.position > step && field !== 'x' && field !== 'y' ? '·' : s[field]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="stepbar">
        <button disabled={step === 0} onClick={() => go(step - 1)}>
          ← Back
        </button>
        <span aria-live="polite">
          Bit {step} · {current.x} {symbol} {current.y} {symbol} {current.incoming} ={' '}
          {current.total} → {current.digit}, {flag.toLowerCase()} {current.outgoing}
        </span>
        <button onClick={() => go(step === width - 1 ? 0 : step + 1)}>
          {step === width - 1 ? 'Restart' : 'Next bit →'}
        </button>
      </div>
      <p className="readout">
        Result {r.result.binary} · {flag} out {r.flag} · Signed overflow {r.overflow ? 'yes' : 'no'}{' '}
        · Exact signed result {r.exact}
      </p>
    </section>
  )
}
