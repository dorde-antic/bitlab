import type { Gate } from '../components/gates'
import { portsOf, type Signals } from '../engine/model'

const paths = {
  and: 'M16 8H48A32 32 0 0 1 48 72H16Z',
  or: 'M10 8Q62 5 84 40Q62 75 10 72Q34 40 10 8Z',
  xor: 'M10 8Q62 5 84 40Q62 75 10 72Q34 40 10 8Z',
  triangle: 'M18 6L80 40L18 74Z',
}
function geometry({ shape, bubble }: Gate['symbol']) {
  const curved = shape === 'or' || shape === 'xor'
  const tip = curved ? 84 : 80
  return { start: curved ? 19 : shape === 'triangle' ? 18 : 16, tip, end: tip + (bubble ? 12 : 0) }
}
function Body({ symbol }: { symbol: Gate['symbol'] }) {
  const { tip } = geometry(symbol)
  return (
    <g stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" fill="var(--body)">
      {symbol.shape === 'xor' && <path d="M1 8Q25 40 1 72" fill="none" />}
      <path d={paths[symbol.shape]} />
      {symbol.bubble && <circle cx={tip + 6} cy="40" r="6" />}
    </g>
  )
}
const offset = (count: number, index: number) => (count === 1 ? 0 : index === 0 ? -16 : 16)
export function SymbolIcon({ gate }: { gate: Gate }) {
  const { start, end } = geometry(gate.symbol)
  const ports = portsOf(gate, 'input')
  return (
    <svg viewBox="-12 -4 126 88" aria-hidden="true" stroke="currentColor" strokeWidth="4.5">
      {ports.map(({ id }, index) => {
        const y = 40 + offset(ports.length, index)
        return <path key={id} d={`M-12 ${y} H${start}`} />
      })}
      <path d={`M${end} 40H114`} />
      <Body symbol={gate.symbol} />
    </svg>
  )
}

export function Diagram({
  gate,
  inputs,
  outputs,
  toggle,
}: {
  gate: Gate
  inputs: Signals
  outputs: Signals
  toggle: (id: string) => void
}) {
  const ports = portsOf(gate, 'input')
  const output = portsOf(gate, 'output')[0]!.id
  const value = outputs[output]![0]
  const { start, end } = geometry(gate.symbol)
  return (
    <div className="grid">
      <div className="diagram">
        <svg className="wiring" viewBox="0 0 600 260" aria-hidden="true">
          {ports.map(({ id }, i) => {
            const dy = offset(ports.length, i)
            return (
              <path
                className="wire"
                data-bit={inputs[id]![0]}
                key={id}
                d={`M78 ${130 + dy * 3.5}H180V${130 + dy * 2}H${200 + start * 2}`}
              />
            )
          })}
          <path className="wire" data-bit={value} d={`M${200 + end * 2} 130H522`} />
          <g transform="translate(200 50) scale(2)">
            <Body symbol={gate.symbol} />
          </g>
          <text x="298" y="239" textAnchor="middle">
            {gate.name}
          </text>
        </svg>
        {ports.map(({ id }, i) => (
          <button
            className="pin"
            key={id}
            style={{ top: (130 + offset(ports.length, i) * 3.5) / 2.6 + '%' }}
            onClick={() => toggle(id)}
            aria-label={'Input ' + id}
            aria-pressed={inputs[id]![0] === 1}
            data-bit={inputs[id]![0]}
          >
            <span>{id}</span>
            {inputs[id]}
          </button>
        ))}
        <output className="pin" aria-label={'Output ' + output} data-bit={value}>
          <span>{output}</span>
          {value}
        </output>
      </div>
    </div>
  )
}
