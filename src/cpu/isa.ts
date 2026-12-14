import { check } from '../engine/model'
type Operand = 'reg' | 'imm' | 'addr' | 'target'
interface Instruction {
  name: string
  args: Operand[]
  write?: 'imm' | 'memory' | 'alu' | 'source'
  operation?: number
  branch?: 'always' | 'zero' | 'nonzero' | 'carry'
  store?: boolean
  halt?: boolean
}
// Table position is the opcode. Unused bits must be zero.
export const isa: readonly Instruction[] = [
  { name: 'NOP', args: [] },
  { name: 'LDI', args: ['reg', 'imm'], write: 'imm' },
  { name: 'MOV', args: ['reg', 'reg'], write: 'source' },
  { name: 'LOAD', args: ['reg', 'addr'], write: 'memory' },
  { name: 'STORE', args: ['reg', 'addr'], store: true },
  { name: 'ADD', args: ['reg', 'reg'], write: 'alu', operation: 0 },
  { name: 'SUB', args: ['reg', 'reg'], write: 'alu', operation: 1 },
  { name: 'AND', args: ['reg', 'reg'], write: 'alu', operation: 2 },
  { name: 'OR', args: ['reg', 'reg'], write: 'alu', operation: 3 },
  { name: 'XOR', args: ['reg', 'reg'], write: 'alu', operation: 4 },
  { name: 'CMP', args: ['reg', 'reg'], operation: 1 },
  { name: 'JMP', args: ['target'], branch: 'always' },
  { name: 'JZ', args: ['target'], branch: 'zero' },
  { name: 'JNZ', args: ['target'], branch: 'nonzero' },
  { name: 'JC', args: ['target'], branch: 'carry' },
  { name: 'HALT', args: [], halt: true },
]
export const haltWord = isa.findIndex((op) => op.halt) << 12
export const hex = (n: number, digits = 2) => n.toString(16).toUpperCase().padStart(digits, '0')
function field(type: Operand, index: number) {
  return type === 'reg'
    ? { shift: index ? 8 : 10, max: 3 }
    : { shift: 0, max: type === 'addr' ? 15 : 255 }
}
export function decode(value: number) {
  check(
    Number.isInteger(value) && value >= 0 && value <= 65535,
    'signal',
    'Expected a 16-bit instruction.',
  )
  const op = isa[value >>> 12]!
  let mask = 0xf000
  const args = op.args.map((type, i) => {
    const { shift, max } = field(type, i)
    mask |= max << shift
    const n = (value >>> shift) & max
    return type === 'reg' ? 'R' + n : '0x' + hex(n)
  })
  check(!(value & ~mask), 'signal', 'Reserved bits set in ' + hex(value, 4) + '.')
  return {
    op,
    rd: (value >> 10) & 3,
    rs: (value >> 8) & 3,
    imm: value & 255,
    text: op.name + (args.length ? ' ' + args.join(', ') : ''),
  }
}
export interface Line {
  line: number
  value: number
  text: string
}
export function assemble(source: string, raw = false, origin = 0): Line[] {
  check(Number.isInteger(origin) && origin >= 0 && origin < 256, 'signal', 'Invalid ROM origin.')
  const labels = new Map<string, number>()
  const lines: { line: number; text: string }[] = []
  function fail(line: number, reason: string): never {
    throw new Error('Line ' + line + ' · ' + reason)
  }
  source.split(/\r?\n/).forEach((row, i) => {
    const line = i + 1
    let text = row.split(';')[0]!.trim().toUpperCase()
    if (!text) return
    if (!raw) {
      const label = /^([A-Z_]\w*):/.exec(text)
      if (label) {
        const id = label[1]!
        if (labels.has(id)) fail(line, 'Duplicate label ' + id)
        if (origin + lines.length >= 256) fail(line, 'Label outside ROM.')
        labels.set(id, origin + lines.length)
        text = text.slice(label[0].length).trim()
      }
    }
    if (!text) return
    for (const item of raw ? text.split(/\s+/) : [text]) {
      if (origin + lines.length >= 256) fail(line, 'ROM holds 256 instructions.')
      lines.push({ line, text: item })
    }
  })
  if (!lines.length) throw new Error('Enter at least one instruction.')
  return lines.map(({ line, text }) => {
    let value: number
    if (raw) {
      if (!/^(?:0X)?[A-F0-9]{4}$/.test(text)) fail(line, 'Expected four hex digits per word.')
      value = parseInt(text, 16)
    } else {
      const mnemonic = text.split(/\s/)[0]!
      const opcode = isa.findIndex((op) => op.name === mnemonic)
      const op = isa[opcode] ?? fail(line, 'Unknown instruction ' + mnemonic)
      const tail = text.slice(mnemonic.length).trim()
      const args = tail ? tail.split(',').map((s) => s.trim()) : []
      if (args.length !== op.args.length)
        fail(line, op.name + ' expects ' + op.args.length + ' operands.')
      value = opcode << 12
      op.args.forEach((type, i) => {
        const token = args[i]!
        const { shift, max } = field(type, i)
        let n: number
        if (type === 'reg') {
          if (!/^R[0-3]$/.test(token)) fail(line, 'Expected R0–R3.')
          n = Number(token[1])
        } else if (type === 'target' && labels.has(token)) n = labels.get(token)!
        else {
          if (!/^(?:\d+|0X[0-9A-F]+|0B[01]+)$/.test(token))
            fail(line, 'Invalid ' + type + ' or unknown label ' + token)
          n = Number(token)
          if (n > max) fail(line, type + ' must fit 0–' + max + '.')
        }
        value |= n << shift
      })
    }
    try {
      return { line, value, text: decode(value).text }
    } catch (e) {
      return fail(line, String(e))
    }
  })
}

export const programs = [
  {
    title: 'Sum 1 to 5',
    source: `LDI R0, 0
LDI R1, 5
LDI R2, 1
loop: ADD R0, R1
SUB R1, R2
JNZ loop
STORE R0, 3
LOAD R3, 3
HALT`,
    expect: 'R0, R3 and RAM[3] should hold 0F (15).',
  },
  {
    title: 'Carry and branch',
    source: `LDI R0, 0xFF
LDI R1, 1
ADD R0, R1
JC done
LDI R2, 99
done: HALT`,
    expect: 'R0 wraps to 00. Z and C are set. R2 stays 00.',
  },
  {
    title: 'Bit mask',
    source: `LDI R0, 0b10101010
LDI R1, 0x0F
AND R0, R1
STORE R0, 15
HALT`,
    expect: 'RAM[15] should hold 0A.',
  },
]
