# BitLab

BitLab is an open-source digital logic lab. **Learn** offers 30 lessons across eight topics. Choose the learning path, search the 19-component catalog, or jump straight into the playground. There are no locked prerequisites.

- Toggle bits or enter binary, decimal and hex values. Compare unsigned and signed readings at 4, 8 or 16 bits.
- Follow carries and borrows one column at a time. Try 7 + 1 and 15 + 1 with a four-bit word.
- Open a circuit block to trace its internal signals. Select a truth-table row to load its inputs. The 4-to-2 encoder requires exactly one high input.
- Check predictions and missing table cells against the simulator. Use hints, retry or generate a new vector. Mark lessons complete independently of practice scores.

Progress is local to this browser. Use **Learning path → Reset progress** and confirm to clear completed lessons, attempts, last location and word size. No account is needed. Component Library, Challenges and CPU Workspace remain previews.

## Circuit Builder

Start with the half adder, choose **Open → Full adder**, or select **New**. To try the full adder, turn on A and B. Sum should read 0 and Carry should read 1. Turn on Carry in and both outputs should read 1.

- Drag parts from the palette or click to place them. Drag the grid to pan, scroll to zoom, or use **Fit**. On a phone, scroll the palette horizontally and zoom in to reach individual ports.
- Click an output and an input in either order. Repeat from the same output to branch. Click a wire near its destination and select **Disconnect** to remove that branch. A dot marks a junction. Crossing wires alone do not connect.
- Select a part to rename, move, duplicate or delete it. Press Enter on a focused part to select it. Arrow keys move it, Shift increases the step, and Escape cancels selection or wiring. Use Ctrl or ⌘ with D to duplicate, Z to undo and Shift+Z to redo.
- Connect every input before reading results. A dash means unresolved. **Reset inputs** returns switches to zero and preserves constants.
- Edit the circuit name and click **Save** before reloading. **Open** lists saves in this browser on this origin. Use **Export JSON** and **Import** to move a drawing between browsers. Learning progress is stored separately.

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

The runner evaluates acyclic combinational hierarchies. Timing, custom component packaging and CPU tools are future work. See the [roadmap](ROADMAP.md), [architecture decisions](docs/architecture.md) and [contribution guide](CONTRIBUTING.md).

[MIT license](LICENSE)
