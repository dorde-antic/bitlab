export type Radix = 2 | 10 | 16
export type Operation = 'add' | 'subtract'
export const widths = [4, 8, 16] as const
export type Width = (typeof widths)[number]
export const bases = { 2: 'binary', 10: 'decimal', 16: 'hexadecimal' }
export function range(width: Width) {
  const modulus = 2 ** width
  return { modulus, max: modulus - 1, minSigned: -modulus / 2, maxSigned: modulus / 2 - 1 }
}
export function format(value: number, base: Radix, places = 1) {
  return value.toString(base).toUpperCase().padStart(places, '0')
}
export function parseInteger(text: string, base: Radix) {
  const patterns = { 2: /^[01]+$/, 10: /^-?\d+$/, 16: /^[a-f\d]+$/i }
  if (!patterns[base].test(text.trim())) return null
  const n = Number.parseInt(text, base)
  return Number.isSafeInteger(n) ? n : null
}
export function parseWord(text: string, base: Radix, width: Width, signed = false) {
  const n = parseInteger(text, base)
  const { minSigned, maxSigned, max, modulus } = range(width)
  if (n === null || n < (signed ? minSigned : 0) || n > (signed ? maxSigned : max)) return null
  return n < 0 ? n + modulus : n
}
export function word(n: number, width: Width) {
  const { maxSigned, modulus } = range(width)
  if (!Number.isInteger(n) || n < 0 || n >= modulus)
    throw new RangeError('Value does not fit in word')
  const binary = format(n, 2, width)
  const bits = Array.from(binary, (digit, i) => {
    const position = width - i - 1
    const weight = 2 ** position
    return { position, weight, digit, toggled: n ^ weight }
  })
  return {
    binary,
    bits,
    hex: format(n, 16, width / 4),
    unsigned: n,
    signed: n > maxSigned ? n - modulus : n,
  }
}
export function resize(n: number, width: Width) {
  return n % range(width).modulus
}
export function calculate(a: number, b: number, width: Width, operation: Operation) {
  const left = word(a, width),
    right = word(b, width)
  const subtract = operation === 'subtract'
  const { maxSigned, minSigned } = range(width)
  const exact = subtract ? left.signed - right.signed : left.signed + right.signed
  let incoming = 0,
    result = 0
  const steps = Array.from({ length: width }, (_, position) => {
    const x = (a >> position) & 1,
      y = (b >> position) & 1
    const total = subtract ? x - y - incoming : x + y + incoming
    const digit = total & 1
    const outgoing = Number(subtract ? total < 0 : total > 1)
    const step = { position, x, y, incoming, total, digit, outgoing }
    result += digit * 2 ** position
    incoming = outgoing
    return step
  })
  return {
    steps,
    result: word(result, width),
    flag: incoming,
    overflow: exact < minSigned || exact > maxSigned,
    exact,
  }
}
