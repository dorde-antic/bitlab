# BitLab

An open-source digital logic lab. Explore eight primitive gates in **Learn** by toggling inputs or selecting truth-table rows. Reset sets every input to zero. The other four modules are navigation previews.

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
import { simulate, truthTable } from './src/engine/simulate'

const registry = createRegistry()
const gate = registry.instantiate({ id: 'XOR', version: 1 }, 'xor-1')
const state = simulate(registry, gate, { A: [1], B: [0] })
console.log(state.outputs.Y) // [1]
console.table(truthTable(registry, gate))
```

The runner evaluates acyclic combinational hierarchies. Timing, saved projects, the canvas editor and CPU tools are future work. See the [roadmap](ROADMAP.md), [architecture decisions](docs/architecture.md) and [contribution guide](CONTRIBUTING.md).

[MIT license](LICENSE)
