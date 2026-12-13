import type { Connection, Net, Port } from '../engine/model'
export const pin = (instanceId: string | null, portId: string): Connection => ({
  instanceId,
  portId,
})
export const boundary = (id: string) => pin(null, id)
export const net = (id: string, driver: Connection, ...sinks: Connection[]): Net => ({
  id,
  driver,
  sinks,
})
export const ports = (inputs: string[], outputs: string[]): Port[] => [
  ...inputs.map((id) => ({ id, direction: 'input' as const, width: 1 })),
  ...outputs.map((id) => ({ id, direction: 'output' as const, width: 1 })),
]
