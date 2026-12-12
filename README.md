# BitLab

An open-source digital logic lab. Explore eight primitive gates and two adders in **Learn** by toggling inputs or selecting truth-table rows. Select a block inside an adder to inspect its live signals. Use the instance path to return to a parent. Reset sets every input to zero. The other four modules are navigation previews.

## Local development

Use Node.js 22.13+ on the 22.x line and npm. Run `npm ci`, then `npm run dev` and open the URL Vite prints.

| Command                | Purpose                                                               |
| ---------------------- | --------------------------------------------------------------------- |
| `npm run lint`         | Check ESLint rules                                                    |
| `npm run format`       | Format project files                                                  |
| `npm run format:check` | Check formatting                                                      |
| `npm run typecheck`    | Check the headless core without browser types, then the whole project |
| `npm test`             | Run Vitest once                                                       |
| `npm run build`        | Produce the static application in `dist/`                             |
| `npm run preview`      | Serve the production build locally                                    |

## Headless example

From a TypeScript file at the project root, evaluate a registered component without loading React.

```ts
import { createRegistry } from './src/components/gates'
import { Simulation, simulate, truthTable } from './src/engine/simulate'

const registry = createRegistry()
const gate = registry.instantiate({ id: 'XOR', version: 1 }, 'xor-1')
const state = simulate(registry, gate, { A: [1], B: [0] })
console.log(state.outputs.Y) // [1]
console.table(truthTable(registry, gate))

const adder = registry.instantiate({ id: 'FULL_ADDER', version: 1 }, 'adder')
const session = new Simulation(registry, adder, { A: [1], B: [0], CARRY_IN: [0] })
session.update({ CARRY_IN: [1] })
console.log(session.state.outputs) // SUM [0], CARRY_OUT [1]
console.log(session.state.children.get('second')?.outputs) // SUM [0], CARRY [1]
session.reset()
```

The runner evaluates acyclic combinational hierarchies. Timing, saved projects, the canvas editor and CPU tools are future work. See the [roadmap](ROADMAP.md), [architecture decisions](docs/architecture.md) and [contribution guide](CONTRIBUTING.md).

[MIT license](LICENSE)
