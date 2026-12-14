# BitLab — Development Roadmap

> From a single bit to a working CPU.

**License:** MIT · **Status:** In development · **Target:** Browser-based digital logic laboratory

## 1. Vision

BitLab is an open-source educational digital logic simulator and circuit builder. Users learn how digital components work, construct their own circuits, package them as reusable components, and progressively assemble a programmable CPU.

The central principle is **Learn → Build → Simulate → Save → Reuse**. A full adder built from gates should be usable inside a multi-bit adder, which should itself be usable inside an ALU and ultimately a CPU.

## 2. Product modules

| Module | Purpose |
| --- | --- |
| Learn | Interactive lessons, component diagrams, truth tables, equations and timing diagrams |
| Circuit Builder | Free-form canvas for wiring, editing, simulating and debugging circuits |
| Component Library | Built-in and user-defined hierarchical reusable components |
| Build Your Own CPU | Guided challenges with automated correctness tests and progressive component reuse |
| CPU Workspace | Assembly editor, program execution, memory and register inspection |

## 3. Learning levels and component catalog

### Level 1 — Digital fundamentals
- [x] Binary, decimal and hexadecimal conversion
- [x] Unsigned and signed integers, two's complement
- [x] Boolean algebra and truth tables
- [x] AND, OR, NOT, NAND, NOR, XOR, XNOR, buffer
- [x] Interactive input switches, output indicators and constants

### Level 2 — Combinational logic
- [x] Half adder and full adder
- [x] Ripple-carry adders (4-bit and 8-bit)
- [ ] Half subtractor, full subtractor and adder/subtractor
- [x] Comparators
- [x] Multiplexers and demultiplexers
- [ ] Encoders, priority encoders and decoders
- [ ] Logical, arithmetic and circular shifts; barrel shifter
- [ ] Seven-segment decoder/display
- [x] ALU with arithmetic, bitwise operations and status flags

### Level 3 — Sequential logic
- [x] SR and D latches
- [x] SR, D, JK and T flip-flops (document trigger and invalid-state behavior)
- [x] Clock, reset, enable and edge-triggered updates
- [x] Parallel registers and register files
- [ ] SISO, SIPO, PISO and PIPO shift registers
- [ ] Synchronous/asynchronous counters and up/down counters
- [x] Finite state machines
- [x] Timing diagrams and waveform inspection

### Level 4 — Processor building blocks
- [x] Program counter and instruction register
- [ ] Register file and accumulator
- [x] ALU and flags register
- [x] ROM, RAM and address decoding
- [ ] Instruction decoder and control unit
- [x] Data/address buses and datapath routing
- [x] Fetch/decode/execute sequencing

### Level 5 — Build a CPU
- [x] Define a small documented 8-bit instruction set architecture (ISA)
- [x] Assemble CPU from reusable components
- [ ] Execute machine code and inspect state
- [ ] Assemble text instructions into machine code
- [x] Run example programs: arithmetic, loops, conditional branches

## 4. Implementation milestones

### M0 — Project foundation
- [x] Initialize React + TypeScript + Vite project
- [x] Configure strict TypeScript, linting, formatting and Vitest
- [x] Establish MIT license, README, contribution guidelines and roadmap
- [x] Configure GitHub Actions for lint, typecheck, tests and build
- [ ] Deploy a minimal app to Cloudflare Pages
- [x] Define simulation semantics and architecture decision records

**Exit criteria:** CI passes and the deployed application loads.

### M1 — Headless simulation engine
- [x] Define circuit, component definition, instance, port, net and signal types
- [x] Implement 0/1 logic; design explicit unknown and high-impedance semantics before adding them
- [x] Implement primitive gates and truth-table tests
- [x] Validate port direction, bit width, missing connections and multiple drivers
- [x] Implement deterministic event queue and signal propagation to quiescence
- [x] Detect non-converging combinational feedback and report diagnostics
- [x] Support input changes, output inspection and reset
- [x] Keep engine independent of UI and persistence

**Exit criteria:** all primitive truth tables pass; a headless full adder produces correct outputs for all eight input combinations; invalid circuits produce useful diagnostics.

### M2 — Learn module
- [x] Build component catalog and lesson pages
- [x] Render interactive gate diagrams with input toggles and live outputs
- [x] Display truth tables, Boolean expressions and explanations
- [x] Add binary conversion and arithmetic exercises
- [x] Implement half/full adder, MUX, decoder and comparator lessons
- [x] Add navigation and local progress tracking

**Exit criteria:** users can explore basic gates and combinational circuits using the real simulation engine, not separate hardcoded calculators.

### M3 — Circuit Builder MVP
- [x] Implement canvas, component palette, drag/drop, pan and zoom
- [x] Add ports, wires, junctions and visible signal values
- [x] Connect/disconnect, select, move, delete, duplicate components
- [x] Add input switches, constants and output probes
- [x] Implement undo/redo and keyboard shortcuts
- [x] Validate connections and surface engine errors
- [x] Save/load circuits locally; import/export versioned JSON
- [x] Add sample circuits and reset controls

**Exit criteria:** a user can build, simulate, save and reload a full adder from primitive gates.

### M4 — Reusable Component Library
- [x] Define named input/output ports and widths for custom circuits
- [x] Implement Save as Component and a generated block symbol
- [x] Instantiate a custom component multiple times with independent runtime state
- [x] Support nested component definitions and drill-down into internal circuits
- [x] Validate dependency graphs; reject recursive definitions
- [x] Support multi-bit signals, splitters and joiners
- [x] Implement component IDs, versions and explicit upgrade behavior
- [x] Export/import component bundles with transitive dependencies
- [x] Add library search, categories, rename and dependency-aware deletion
- [x] Add built-in reusable examples: full adder, 4-bit adder, 8-bit adder, MUX and ALU

**Status:** Implementation complete, pending user manual acceptance.

**Exit criteria:** build a full adder once, instantiate it four times inside a 4-bit adder, then reuse that adder inside another circuit. Save/reload preserves hierarchy and behavior.

### M5 — Sequential simulation and debugging
- [x] Define simulation ticks, clock edges and simultaneous state updates
- [x] Implement latches and flip-flops with documented reset semantics
- [x] Add manual clock step, play/pause and adjustable clock speed
- [x] Add registers, shift registers, counters and finite state machines
- [x] Implement signal probes, waveform viewer and timing diagrams
- [x] Add step-by-step simulation, state inspector and reset
- [x] Test independent state across reusable sequential component instances

**Status:** Implementation complete, pending user manual acceptance.

**Exit criteria:** a reusable counter and shift register behave correctly across clock cycles; waveform history matches expected transitions.

### M6 — Challenges and automated testbench
- [x] Define challenge format: objective, allowed components, starter circuit, hints and test cases
- [x] Implement combinational exhaustive tests and sequential clock-driven test sequences
- [x] Display pass/fail results, expected vs actual values and failing vectors
- [x] Save progress locally and unlock subsequent challenges
- [x] Allow users to save successful circuits to their component library
- [x] Support reference implementations and optional solutions
- [x] Add custom testbench editor for free-form circuits

**Status:** Implementation complete for C01–C20, pending user manual acceptance. The processor track covers circuit construction (C14–C18) and assembly programs on the submitted CPU (C19–C20).

**Exit criteria:** users complete a full-adder challenge, save their solution and reuse it in a multi-bit adder challenge. Tests evaluate behavior rather than requiring a specific topology.

### M7 — Processor components and CPU workspace
- [x] Define an educational 8-bit ISA, instruction encoding, registers, address width and memory model
- [x] Implement ROM/RAM with explicit read/write timing
- [x] Build register file, ALU, flags, PC, instruction register and control unit
- [x] Assemble a reference CPU from hierarchical components
- [x] Add machine-code loader and execution controls
- [x] Implement assembler with labels, diagnostics and example programs
- [x] Add CPU debugger: registers, memory, PC, current instruction, breakpoints and single-step
- [x] Test arithmetic, load/store, branches, loops and halt

**Status:** Implementation complete, pending user manual acceptance. See [CPU reference](docs/cpu.md).

**Exit criteria:** a user-built CPU executes a documented sample program correctly; its internal components can be inspected and reused.

### M8 — Public release and polish
- [ ] Responsive UI, keyboard accessibility and accessible signal labels
- [x] Performance profiling and large-circuit benchmarks
- [x] Move simulation into a Web Worker if needed
- [x] Add onboarding, documentation, examples and troubleshooting
- [x] Add end-to-end tests for build/save/reuse and CPU execution
- [ ] Publish tagged release and changelog

**Status:** Onboarding, keyboard and signal-label improvements, profiling, background batch simulation and nonvisual workflow tests implemented. Responsive layout, keyboard access and independent completion of the learning path await user acceptance. Changelog drafted. No release published.

**Exit criteria:** a new user can complete the basic learning path without developer assistance.

## 5. Guided challenges

| ID | Challenge | Reuse / correctness target |
| --- | --- | --- |
| C01 | Build NOT from NAND | Inversion truth table |
| C02 | Build XOR | All four input combinations |
| C03 | Build Half Adder | Sum and carry |
| C04 | Build Full Adder | Reuse half adders or equivalent logic; all eight vectors |
| C05 | Build 4-bit Adder | Reuse full adders; carry propagation |
| C06 | Build 8-bit Adder | Reuse smaller adders; overflow cases |
| C07 | Build a Multiplexer | Select correct input |
| C08 | Build a Shifter | Shift direction and fill behavior |
| C09 | Build an ALU | Arithmetic, logic and flags |
| C10 | Build a D Latch / Flip-Flop | State retention and clock behavior |
| C11 | Build an 8-bit Register | Load, hold and reset |
| C12 | Build a Shift Register | Correct serial/parallel behavior |
| C13 | Build a Counter | Increment, reset and wraparound |
| C14 | Build a Register File | Addressed reads/writes |
| C15 | Build a Program Counter | Increment, load and reset |
| C16 | Build Instruction Memory | Addressed instruction reads |
| C17 | Build a Control Unit | Correct control signals per instruction |
| C18 | Assemble Your CPU | Integration and instruction execution |
| C19 | Run Your First Program | Arithmetic and memory results |
| C20 | Write a Loop | Branches, state changes and termination |

Challenge ordering may evolve as the ISA and simulation model are finalized. Primitive flip-flops and memory may be provided where building them from gates is outside a challenge's scope.

## 6. Proposed technical architecture

| Layer | Initial choice |
| --- | --- |
| Frontend | React, TypeScript, Vite |
| Circuit editor | React Flow or custom SVG; evaluate with a wiring prototype |
| Engine | Pure TypeScript, deterministic event-driven digital simulation |
| Circuit representation | Hierarchical netlist with stable IDs and typed ports |
| Persistence | IndexedDB; versioned JSON import/export |
| Tests | Vitest; Playwright for end-to-end flows |
| Hosting | Cloudflare Pages |
| CI | GitHub Actions |

Suggested repository structure (start small; split packages only when useful):

```text
bitlab/
  src/
    engine/          # simulation, signals, scheduling, validation
    components/      # primitive and reusable definitions
    editor/          # canvas, wiring, interactions
    learn/           # lessons and interactive examples
    challenges/      # challenge definitions and test runner
    cpu/             # ISA, assembler and CPU debugger
    storage/         # persistence and schema migrations
    ui/              # shared UI components
  tests/
  docs/
  examples/
  .github/workflows/
  README.md
  ROADMAP.md
  LICENSE
```

### Engine design rules

- Separate immutable component definitions from instance-specific runtime state.
- Treat the netlist as the source of truth; editor positions are presentation metadata.
- Define clock edges and state commits independently of UI frame rate.
- Preserve component hierarchy for editing and debugging; flatten internally only if useful for execution.
- Never silently accept incompatible widths, unresolved dependencies or unsupported drivers.
- Use deterministic tests for both combinational and sequential circuits.
- Keep persisted schema versioned and migrations explicit.

## 7. Additional features / future backlog

### P1 — High-value extensions
- [x] Component sharing through portable JSON bundles
- [x] User-defined testbenches and reusable test vectors
- [ ] Waveform export (e.g. VCD)
- [ ] Circuit templates and example gallery
- [ ] Circuit annotations and documentation
- [ ] Component parameterization (e.g. configurable bit width)
- [ ] Improved diagnostics and hierarchical signal tracing

### P2 — Advanced engineering
- [ ] Verilog export for a documented synthesizable subset
- [ ] Verilog import for a limited, validated subset
- [ ] Configurable propagation delays and hazard visualization
- [ ] Four-state logic and tri-state buses with defined resolution rules
- [ ] Advanced CPU designs: stack, interrupts, pipelining and cache demonstrations
- [ ] WebAssembly engine (C++ or Rust) only if profiling justifies it
- [ ] Headless CLI for circuit tests and automation

### P3 — Community and education
- [ ] Public component gallery and community CPU designs
- [ ] Optional accounts, cloud sync and project sharing
- [ ] Real-time collaboration
- [ ] Classroom assignments and teacher dashboards
- [ ] Community challenge authoring
- [ ] Optional hosted services; no commitment to monetization

## 8. Scope and release strategy

Initial scope: idealized digital logic, local-first browser application, no mandatory backend or account. Analog electronics, SPICE, transistor-level modeling, physical synthesis and full HDL compatibility are out of scope for the initial releases.

| Release | Milestones | Deliverable |
| --- | --- | --- |
| v0.1 | M0–M2 | Engine and interactive learning modules |
| v0.2 | M3 | Circuit Builder MVP |
| v0.3 | M4 | Hierarchical reusable components |
| v0.4 | M5 | Sequential simulation and waveforms |
| v0.5 | M6 | Guided challenges and testbench |
| v0.6 | M7 | First programmable CPU |
| v1.0 | M8 | Polished public release |

## 9. GitHub workflow

Create one milestone per implementation stage. Turn individual checklist items into issues as work begins, with labels such as `engine`, `editor`, `learn`, `components`, `challenges`, `cpu`, `testing`, `docs`, `bug`, `enhancement` and `good first issue`.

Use a project board: Backlog → Ready → In Progress → Review → Done. Each issue should describe the goal, dependencies, acceptance criteria and relevant tests. Keep this roadmap as the high-level source of truth rather than duplicating every issue's details.

## 10. First implementation sprint

- [x] Bootstrap repository and CI (M0)
- [x] Define `Signal`, `Port`, `ComponentDefinition`, `ComponentInstance`, `Net`, `Circuit` types
- [x] Implement AND, OR, NOT, XOR, NAND, NOR and XNOR
- [x] Write exhaustive truth-table tests
- [x] Implement net connections and deterministic propagation
- [x] Build a headless full-adder example and test all eight input combinations
- [x] Add one interactive gate page using the engine

**Do not start the full canvas editor or CPU before the headless engine works.** The first technical proof is a correct, testable full adder; the first product proof is a circuit that a user builds and reuses.
