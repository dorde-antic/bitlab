# BitLab

BitLab is an open-source digital logic lab. It opens in **Circuit Builder**. **Learn** includes 30 built-in lessons across eight topics. Choose the learning path, search the catalog, or jump straight into the playground. There are no locked prerequisites.

- Toggle bits or enter binary, decimal and hex values. Compare unsigned and signed readings at 4, 8 or 16 bits.
- Follow carries and borrows one column at a time. Try 7 + 1 and 15 + 1 with a four-bit word.
- Open a circuit block to trace its internal signals. Select a truth-table row to load its inputs. The 4-to-2 encoder requires exactly one high input.
- Check predictions and missing table cells against the simulator. Use hints, retry or generate a new vector. Mark lessons complete independently of practice scores.

Progress is local to this browser. Use **Learning path → Reset progress** and confirm to clear completed lessons, attempts, last location and word size. No account is needed.

## First experiment

Open **Quick start** beside the module navigation. Leave the half adder on the canvas and open **Challenges → Custom testbench**. Paste these rows and select **Run tests**. Each row gives A and B followed by Sum and Carry.

```text
0 0 -> 0 0
0 1 -> 1 0
1 0 -> 1 0
1 1 -> 0 1
```

Expect 4/4. Change the final digit to zero and run again. Row four should flag Carry. Restore the digit, then save the circuit and publish it locally to reuse it below.

## Circuit Builder

Start with the half adder, choose **Open → Full adder**, or select **New**. To try the full adder, turn on A and B. Sum should read 0 and Carry should read 1. Turn on Carry in and both outputs should read 1.

- Tab to the canvas and use arrow keys to pan. Tab to a branch and press Enter or Space to select it. Press Delete to disconnect it and undo to restore it. Activate two compatible port buttons to connect them.
- Drag parts from the palette or click to place them. Drag the grid to pan, scroll to zoom, or use **Fit**. On a phone, scroll the palette horizontally and zoom in to reach individual ports.
- Click an output and an input in either order. Repeat from the same output to branch. Click a wire near its destination and select **Disconnect** to remove that branch. A dot marks a junction. Crossing wires alone do not connect.
- Select a part to rename, move, duplicate or delete it. Press Enter on a focused part to select it. Arrow keys move it, Shift increases the step, and Escape cancels selection or wiring. Use Ctrl or ⌘ with D to duplicate, Z to undo and Shift+Z to redo.
- Connect every input before reading results. A dash means unresolved. **Reset inputs** returns switches to zero and preserves constants.
- Edit the circuit name and click **Save** before reloading. **Open** lists saves in this browser on this origin. Use **Export JSON** and **Import** to move a drawing between browsers. Learning progress is stored separately.

## Component Library

1. Open **Full adder** in Circuit Builder. Select **Save as Component**, give it a distinctive name and category, then choose **Publish locally**. Every switch and probe needs a unique label. Constants stay internal.
2. Select **New**. Add your component from the palette or use **Component Library → Add to builder**. Connect inputs and select the component to **Inspect** live signals. Click a nested block to descend and a parent name to return.
3. For buses, select an unconnected switch or probe and choose 1, 2, 4, 8 or 16 bits. Resizing resets the switch. Toggle individual bits. The rightmost bit is B0. Use matching splitters and joiners for individual lanes. The 4-bit ALU uses OP 00 for addition, 01 for AND, 10 for OR and 11 for XOR. Carry is zero outside addition.
4. **Open copy** edits a drawing. Publish a new version of the same ID to revise it. Rename also creates a revision. Select a placed block to upgrade explicitly. Changed port names, directions or widths require replacement and rewiring. Delete is blocked for revisions referenced by saved drawings, the current drawing or other revisions.
5. Export a component bundle to transfer its custom dependencies. Import bundles in Component Library **before** importing drawings that use them. Ordinary drawing JSON contains version references only. Save drawings explicitly before refreshing.

## Timing and debugging

In Circuit Builder choose **Open → 4-bit Counter**. EN starts high. **Step ↑** advances from 0000 to 0001. **Step ↓** lowers CLK and holds the count. Use **Play** and **Pause** for continuous stepping. The frequency is cycles per second, with two steps per cycle. Choose any one-bit switch as the clock source. Only drive a dedicated clock switch when using automatic playback.

The timing diagram records the last 128 settled samples of boundary inputs, constants and output probes. A tick is one input update, including manual switches. Select a tick to read its values in the row labels. **Live** returns to the latest tick. The canvas stays live. Select a component and use **Inspect** to follow current values into nested instances. To trace an internal wire on the canvas, branch its driver into a matching probe before starting.

- **4-bit Shift Register** shifts toward B3 and samples SERIAL into B0. With SERIAL high the first four rising edges produce 0001, 0011, 0111 and 1111.
- **4-bit Register** captures BUS when LOAD is high. **4-bit Counter** increments modulo 16 when EN is high. **Parity FSM** toggles ODD on each rising edge with DATA high.
- D, T, SR and JK flip-flops sample on rising edges. RESET is active high and synchronous. D latches track D while EN is high. SR latches respond directly to S and R. Latch RESET acts immediately. RESET has priority. Simultaneous S and R are invalid when sampled. JK toggles when J and K are both high.
- **Reset inputs** lowers switches. **Reset simulation** initializes storage and trace, lowers the chosen clock and preserves other switches. Transparent latches can immediately follow active inputs. Rewiring, replacing parts, editing part labels, undoing input changes and reopening drawings start a fresh run. Drawings and bundles store circuit structure and switch values only.

## Challenges and testbench

Choose **Challenges** to use the current canvas. Choose a challenge, then **Load starter** for its named inputs and probes. Save other work first. Selecting a different challenge leaves the drawing alone. A starter or worked example replaces it and can be undone. **Run tests** checks the current design in a fresh session. The first 20 failures show the row, inputs, expected and actual outputs, and differing pins.

- Start with C01 (NAND), C04 (addition), C07 (selection) C10 (storage) or C14 (processors). Passing unlocks the next challenge in that track. Attempts, completions and saved vectors stay in this browser. Worked solutions are optional and editable. Running a worked solution can earn completion.
- For C04, connect two Half Adders and an OR, or build equivalent logic. Keep the starter port names. After 8/8, select **Save passing component** and publish locally. Open C05, load its starter and place four copies from the palette. Split both operands, pass carry from bit 0 to bit 3, then join the sums. Passing requires 512/512.
- C01–C05 and C07–C09 check every input combination. C06 uses 288 boundary and carry cases. C10–C13 use ordered latch or clock samples. Sampled passes only establish the tested behavior.
- **Custom testbench** works on any valid drawing with unique switch and probe labels. Enter one space-separated binary word per port in the displayed order, with `->` separating inputs and expected outputs. Use exact widths, most significant bit first. For a half adder with outputs SUM then CARRY, try `0 1 -> 1 0` and `1 1 -> 0 1` on separate lines. The first row initializes the session. Include low and high clock rows to generate rising edges. Save vectors to reuse them with the same ordered port signature.

### Processor challenges

Start at **C14** and use **Next** after each pass. Save passing blocks before loading another starter. Select **Test ROM** in C16 or C18 to inspect the program used during grading.

| Task                   | Experiment                                                                                                                                                                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C14 Register file      | Write four bytes and read two independent addresses. Expose R0–R3 for the debugger.                                                                                                                                                                                |
| C15 Program counter    | Load 254, then increment twice. Expect 255 followed by zero.                                                                                                                                                                                                       |
| C16 Instruction memory | Connect ROM to the instruction register. Fetch address 0 with EN high for 0x1000. Change the address with EN low and check that IR holds.                                                                                                                          |
| C17 Control unit       | Gate the six control strobes with EXEC. A disabled fetch must never write RAM or advance PC.                                                                                                                                                                       |
| C18 Assemble your CPU  | Reuse C14 in place of the bank and both readers. Feed RD to ADDR and LEFT, RS to RIGHT. Connect A to the ALU and RAM write data, B to the ALU and writeback source. C16 replaces ROM and IR, C15 and C17 replace PC and control. Keep the CPU probe labels intact. |
| C19 First program      | Add R0 and R1, store the byte at address 3, read it back into R3 and halt.                                                                                                                                                                                         |
| C20 Loop               | Accumulate 1 through R1, decrement R1 to zero, store the sum at address 3 and halt. For R1 = 10 the answer is 55.                                                                                                                                                  |

For C19 and C20, keep the C18 CPU on the canvas or choose **Load example CPU**. Edit assembly above the canvas. **Save program** stores it locally for that challenge, separately from the CPU drawing. Each test loads two initial register values at ROM addresses 0 and 1 before your code. Use labels for branches. **HALT = 0** means the program did not reach an explicit HALT within the instruction limit. **LOOP = 0** means no backward branch was taken inside the submitted code. See the [instruction set](docs/cpu.md).

## CPU Workspace

Select **CPU Workspace** and run the preloaded sum program. At HALT, R0, R3 and RAM[3] should read `0F` (15). Use **Clock cycle** for a single phase, **Step instruction** for one instruction and **Inspect circuit** to follow the live datapath. Click a ROM row to toggle a breakpoint. Load assembly or hexadecimal words, or open the reference processor in Builder and publish a modified version.

See the [CPU reference](docs/cpu.md) for the instruction set, sample machine code and custom processor interface. Programs stay in memory until reload.

## Troubleshooting

- **Missing signals** — Connect every input, including unused gate inputs. Match widths before wiring. A probe reads a signal and cannot drive another input.
- **Missing saved parts** — Check the browser profile and origin, including the port. Import the original component bundle before opening the drawing. Export files before clearing browser data.
- **Tests taking too long** — Cancel the run and try fewer custom vectors. Editing the wiring cancels a running check. If the browser blocks workers, grading runs synchronously.
- **CPU will not run** — Assemble and load edited source first. Check the indicated line for a bad label or operand. Clear breakpoints and reset before rerunning a halted program.

See the [unreleased changes](CHANGELOG.md). User acceptance and publication are pending.

## Local development

Use Node.js 22.13+ on the 22.x line and npm. Run `npm ci`, then `npm run dev` and open the URL Vite prints.

| Command                | Purpose                                                               |
| ---------------------- | --------------------------------------------------------------------- |
| `npm run lint`         | Check ESLint rules                                                    |
| `npm run format`       | Format project files                                                  |
| `npm run format:check` | Check formatting                                                      |
| `npm run typecheck`    | Check the headless core without browser types, then the whole project |
| `npm test`             | Run Vitest once                                                       |
| `npm run benchmark`    | Profile a 500-part circuit, CPU execution and batch grading           |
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

The runner supports combinational and sequential circuits. See the [roadmap](ROADMAP.md), [architecture decisions](docs/architecture.md) and [contribution guide](CONTRIBUTING.md).

[MIT license](LICENSE)
