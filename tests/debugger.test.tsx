import { it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { library } from '../src/library/catalog'
import { DebugSession } from '../src/cpu/debugger'
import { Workspace } from '../src/cpu/Workspace'
import { Inspector } from '../src/cpu/Inspector'
const { registry } = library()
it('breaks before the store, steps fetch then execute and retains breakpoints on reset', () => {
  const s = new DebugSession(registry)
  s.toggle(6)
  s.start()
  for (let n = 0; n < 25 && s.running; n++) s.advance()
  expect(s.status).toMatch(/Breakpoint/)
  expect(s.machine.pc).toBe(6)
  expect(s.machine.memory?.[3]).toBe(0)
  expect(s.instruction).toBe('STORE R0, 0x03')
  s.step(true)
  expect(s.machine.executing).toBe(true)
  expect(s.machine.memory?.[3]).toBe(0)
  s.step()
  expect(s.machine.memory?.[3]).toBe(15)
  s.start()
  s.advance()
  s.advance()
  expect(s.status).toBe('Halted')
  expect(s.machine.registers[3]).toBe(15)
  s.reset()
  expect(s.points.has(6)).toBe(true)
  expect(s.machine.cycles).toBe(0)
  expect(s.machine.memory?.[3]).toBe(0)
})
it('loads the documented machine words and isolates paused sessions', () => {
  const s = new DebugSession(registry)
  expect(s.hexSource.split('\n').join(' ')).toBe('1000 1405 1801 5100 6600 D003 4003 3C03 F000')
  const raw = new DebugSession(registry, s.hexSource, true)
  raw.start()
  raw.advance()
  raw.pause()
  raw.advance()
  expect(raw.machine.pc).toBe(1)
  expect(s.machine.pc).toBe(0)
  expect(raw.machine.run(25)).toBe('halted')
  expect(raw.machine.memory?.[3]).toBe(15)
})
it('renders debugger controls and exposes the selected ROM address without a browser', () => {
  const html = renderToStaticMarkup(<Workspace active registry={registry} open={() => {}} />)
  for (const label of [
    'Program source',
    'Step instruction',
    'Clock cycle',
    'Inspect circuit',
    'RAM 15',
    'Assemble &amp; load',
  ])
    expect(html).toContain(label)
  const session = new DebugSession(registry)
  session.toggle(0)
  const listing = renderToStaticMarkup(<Inspector session={session} toggle={() => {}} />)
  expect(listing).toContain('aria-current="step" aria-pressed="true"')
})
