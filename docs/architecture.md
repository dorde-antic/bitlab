# Architecture decisions

## ADR 001 — Separate data, behavior and execution

Accepted for M0. The registry owns exact (ID, version) lookups. A definition contains JSON-compatible metadata and ports. A primitive evaluator is registered separately and must be pure. A composite contains a circuit of child instances and nets. Each instance has a local ID and a pinned definition reference. A null endpoint instance denotes the enclosing component boundary. Editor geometry belongs outside the netlist.

The application creates a registry and injects it. The runner needs only the resolver contract. Register a primitive with `register(definition, evaluator)` or a composite with `register(definition)`. A missing version fails explicitly. Future imports must validate the schema and resolve trusted implementations locally. No executable code belongs in saved files.

## ADR 002 — Binary signals and connectivity

Accepted for initial M1. A signal is a vector of 0 or 1 bits, least significant bit first. Widths are positive and fixed for a given port contract. Future parameterized definitions must resolve widths before connection validation. No automatic padding, truncation or default low inputs. Each net has one driver and one or more sinks. Fan-out is allowed. Each child input and boundary output needs exactly one source. Unused outputs are allowed. A SimulationError carries the first diagnostic code and message.

Only binary values execute today. Before enabling four-state logic, apply these per-bit rules and add tests. Z means a disconnected driver and contributes no drive. A bus with no active drivers resolves to Z. Conflicting active values or an active unknown resolve to X. Otherwise the agreed bit wins. Logic inputs treat Z as X. A gate yields a known bit only if all binary substitutions for unknown inputs agree. Driver resolution will require explicitly enabled bus support.

## ADR 003 — Compile a hierarchy once per simulation

The initial pull-based runner was superseded in M1. A Simulation accepts a resolver, a root instance, complete initial inputs and optional execution limits. The one-shot simulate function constructs a session and returns its settled state. Truth-table generation uses its own session, independent of the live UI.

Compilation validates each circuit before executing any gate. It resolves dependencies, indexes source ports to sink lists and assigns child ranks by depth-first traversal in instance declaration order, following input ports in declaration order. Dependencies rank before consumers. Recursive definitions and combinational feedback have separate cycle messages. The path identifies the enclosing instance. This conservative model treats each component as a unit and rejects even potentially stable feedback. There is no implicit initial value for an undriven pin.

## ADR 004 — Propagate changed signals to quiescence

1. Initialization and reset seed all children, including components without inputs. Reset drives every root input bit low and recomputes outputs from scratch.
2. An update merges a partial input patch with the last settled snapshot. Unknown inputs, missing required values and invalid vectors fail validation. An unchanged patch returns the same snapshot.
3. Changed ports send values to indexed sinks. Each composite maintains a queue ordered by dependency rank. All pending changes for one child merge into one event. The lowest rank runs first and a nested child settles before publishing its outputs.
4. Only changed output vectors fan out. Equal values stop propagation. Empty queues mean quiescence. The session publishes the new tree only after successful completion. Untouched children retain their previous snapshots.

The default maxIterations is 100,000 primitive evaluations across the hierarchy per operation. Supply a positive safe integer in the fourth argument to Simulation or simulate. Exceeding it raises a non-convergence diagnostic with the failing path. A low budget can stop a valid circuit. This safeguard is distinct from static feedback rejection. The budget counts work, not simulated time.

This is zero-delay binary combinational execution. ADR 012 extends execution for storage elements.

## ADR 005 — Reuse registered circuits in Learn

HALF_ADDER fans A and B out to XOR and AND. FULL_ADDER connects two independent HALF_ADDER instances, routes the first sum and CARRY_IN into the second, and ORs the carries. Both use the same registry, runner and truth-table generator as primitive gates.

The read-only viewer derives columns, port coordinates and wire routes from the visible circuit in src/learn/layout.ts. Selecting an instance follows its local ID through both the definition and the current snapshot. Root input controls remain active while inspecting descendants. Coordinates and selection paths never enter the netlist. The layout targets small circuits and scrolls horizontally when necessary. The playground limits exhaustive tables to ten single-bit inputs.

## ADR 006 — Lesson data and circuit practice

Learn joins structured fundamentals and teaching notes with versioned registry entries. Names, ports, symbols and executable behavior come from the registry. The catalog searches component lessons only. Prerequisites are advisory. A learner can open any topic directly.

Each lesson contains ordered interactive blocks and exercise specifications. Reuse an existing block by adding data. New interaction types require a shared renderer and tests. The practice generator uses a deterministic seed and samples truth-table rows from the headless engine in declared port order. Prediction and table exercises hide expected cells until submission. The non-priority encoder assumes exactly one high input. Its raw gate outputs remain inspectable on other rows, which are excluded from exercises.

The number lab uses unsigned patterns at 4, 8 or 16 bits. Signed values use two’s complement. Narrowing drops high bits and widening zero-extends the pattern. Addition and subtraction record each column’s incoming and outgoing carry or borrow. Signed overflow is checked against the exact signed result.

## ADR 007 — Local learning progress

Learn accepts a ProgressStore. The browser adapter stores version 1 JSON under bitlab.learn. Completion is an explicit choice independent of solving an exercise. Attempts, solved status, question seed, last visited lesson and word width are local to the browser. The adapter recovers from malformed or unknown versions using defaults. A failed write keeps state in memory and shows a warning. A confirmed reset replaces only BitLab learning progress. Circuit persistence remains separate.

## ADR 008 — Edit a drawing and simulate a temporary composite

The immutable drawing in `src/editor/document.ts` holds labeled instances, versioned registry references, terminal types and single-driver nets. Positions and switch settings live in separate maps keyed by stable node IDs. The palette uses the registry's one-bit components. The examples use the same placement and connection operations as user edits.

The monitor in `src/editor/runtime.ts` maps switches and constants to boundary inputs and probes to boundary outputs. Its resolver exposes a temporary root only to that simulation. Changes to nodes or nets rebuild the session. Switch edits use incremental propagation and moves reuse the current result. The editor allows incomplete drafts and identifies missing inputs. Until the entire circuit validates, derived values display a dash. The engine diagnoses feedback.

Board renders HTML controls and SVG branches in one transformed coordinate space. Geometry derives orthogonal routes from port positions without obstacle avoidance. Drag previews stay outside the 100-edit undo history until release. Selection, camera and history are transient.

## ADR 009 — Explicit local saves and portable drawings

The injected CircuitStore in `src/storage/circuits.ts` stores version 1 JSON by name in IndexedDB. Saves include switch settings and layout. Each load and file import goes through the same decoder before replacing the current drawing. The decoder bounds files to 2 MB, 500 nodes and 3,000 nets, checks IDs, coordinates, bit values, port directions and driver uniqueness, and resolves exact component versions locally. Files contain no executable definitions or runtime snapshots. JSON export works independently of IndexedDB. Bundling reusable definitions belongs to M4.

## ADR 010 — Publish drawings as versioned composites

Circuit Builder is the initial module. The app injects one active registry into Learn, Builder and Library. The library extends the M1 registry with bus tools, arithmetic examples and validated custom drawings. Learn uses the subset with one to ten single-bit inputs and single-bit outputs.

A revision stores a drawing, stable component ID, integer version and category. Publishing derives the composite netlist from the drawing. Terminal labels become exact port IDs, constants become fixed internal sources and the remaining instances retain exact references. The engine compiles ordinary hierarchical circuits. Each placement owns its own simulation state. The live inspector traverses the selected snapshot. New revisions and renames leave placements pinned. An explicit upgrade checks every port before changing one reference.

## ADR 011 — Portable libraries and buses

The version 2 drawing codec accepts legacy one-bit v1 files. Switches store unsigned integers and the runtime converts to least-significant-bit-first vectors. Displays put the most significant bit first. Only splitters and joiners adapt bus widths. ADD4 chains four full adders, ADD8 chains two ADD4 instances, and the 4-bit ALU routes arithmetic and logic through multiplexers.

Bundle v1 stores transitive custom revisions as data. Built-ins resolve locally. Import builds a separate registry, validates dependencies, ports and topology and rejects conflicts before replacing the active library. Reimport of identical revisions is safe. The IndexedDB adapter compares the previous serialized library within the write transaction to reject stale replacements. The library is limited to 8 MB, 512 revisions and 32 custom levels. The compiler caps expanded instances at 100,000 per run. Deletion checks local references and asks before clearing affected undo history. External files and other tabs' unsaved drafts are outside the dependency scan.

## ADR 012 — Atomic sequential execution

The registry binds transition functions to serializable edge or level metadata. Combinational plans retain incremental event propagation. Sequential plans resolve nested boundary aliases to primitive drivers, preserving hierarchical paths for snapshots. A topological pass treats edge outputs as sources. Combinational cycles and loops through transparent latches are rejected even when a particular enable value would close a latch.

Tick zero initializes edge storage low and establishes clock levels without generating a rising edge. Each successful update advances one tick. Settle combinational logic and level-sensitive latches, sample all edge devices using their prior clock levels and the same settled signals, then commit every output together. Repeat internally for derived edges until stable. No intermediate state is published. Invalid samples or exhaustion of the evaluation budget leave the previous snapshot and tick intact. This is idealized zero-delay logic without physical setup, hold or propagation delays. Sequential plans currently revisit all leaves each pass.

The headless Simulation reset starts at zero inputs. The editor restarts a session with the selected clock low and other switches preserved. Clock controls schedule input toggles only. Playback targets a wall-clock frequency and may run slower under load. A bounded monitor trace records terminal signals after successful updates. History inspection is read-only. Storage and traces are never serialized. Learn excludes stateful graphs from truth-table exercises. See README for reset, enable and invalid-input semantics.

## ADR 013 — Isolated behavioral testbench

The course in `src/challenges/course.ts` declares objectives, prerequisites, allowed parts, hints, exact reference and example versions, and input suites. Starter terminals derive from the reference contract. A private resolver adds teaching circuits assembled from shared registered components. The optional worked examples expand one netlist level into ordinary editable drawings. Neither examples nor test submissions change the shared registry.

The headless runner converts the submission through the library's existing port and netlist adapter. It checks exact names, directions and widths and traverses custom wrappers for disallowed dependencies. Approved built-in parts are atomic for this policy. No gate count, placement or required wiring topology is graded. A temporary resolver exposes the candidate to a fresh Simulation. The reference runs separately. Test inputs never change the interactive monitor, waveform trace or drawing.

Combinational suites reject storage and enumerate up to 12 input bits. The 17-bit input space of ADD8 uses a deterministic 12 × 12 × 2 boundary suite. Stateful suites retain one session per run, starting with initialization and sampling both clock levels including hold and reset. Custom benches accept 1–4096 complete rows. Parsing validates digit counts, widths and order. The runner validates both sides, counts every mismatch row once and retains the first 20 for display. Tests are synchronous, so large nested designs may take time.

The UI associates a report with its drawing's nodes and nets. Edits invalidate stale results while live toggles and moves do not. Local storage under bitlab.challenges v1 holds attempts, completed IDs and custom vector text by ordered terminal signature. A denied write keeps current progress in memory. Saved components continue to use IndexedDB independently.

## ADR 014 — Execute the CPU netlist

The two-pass assembler, hex loader, disassembler and instruction decoder share one opcode table in `src/cpu/isa.ts`. Programs are validated before replacing the current session. Each Machine owns an immutable copy of the loaded words and a resolver that binds the program ROM evaluator locally. Other simulations retain their own ROM contents.

CPU8 connects registered components for fetch, decode, execution, memory and writeback. A T flip-flop selects the phase. The ALU uses the existing ADD8 hierarchy, including carry-in for subtraction. Register and RAM banks expose stored words to separate combinational read ports. The M5 engine performs simultaneous edge updates. Machine drives clock and reset and reads the resulting snapshots. Both published and built-in processors run through the same port contract.

DebugSession handles breakpoints, the bounded run loop and stepping. React schedules execution and renders controls. The inspector uses the existing hierarchy viewer and the live machine resolver. See [CPU reference](cpu.md) for instruction encoding, timing and session limitations.

## ADR 015 — Keep individual steps synchronous and isolate batch grading

The editor reuses scene geometry when only switches, selection or camera change. A node index replaces a linear scan for each pin and wire. A focused wire reveals its destination so branches can be distinguished at high zoom.

Run `npm run benchmark` for headless profiling. On Node 22.23.3 (macOS arm64), a 500-part chain (switch, 498 inverters, probe) gave the following baseline in milliseconds after five warmups and 40 measured runs per operation.

| Operation                      | Median |  p95 |
| ------------------------------ | -----: | ---: |
| Scene geometry                 |   0.70 | 0.87 |
| Simulation initialization      |   1.36 | 2.09 |
| End-to-end input propagation   |   0.41 | 0.56 |
| Reference CPU jump instruction |   0.77 | 1.04 |

One synchronous C09 grade (1,024 vectors) took 153 ms. These measurements exclude browser rendering, worker startup and message transfer. They guide scheduling decisions. Tests assert correctness without timing thresholds.

Each testbench run sends a structured clone of the drawing, local revisions and challenge ID or vector text to a dedicated module worker. The worker reconstructs a private registry and uses the same grading functions. A change to topology, challenge, revisions or vectors cancels the job. Cancellation and unmount terminate the worker and discard late messages. Only completed guided runs update attempts. If workers cannot start, the same job runs synchronously and may briefly block interaction. Canvas updates and CPU stepping retain local state and synchronous APIs.

The nonvisual journey test builds a half adder from gates, round-trips the drawing, grades a full adder, substitutes saved revisions through ADD4, ADD8, ALU8 and CPU8, reloads the dependency bundle and runs the sum program. Browser storage, keyboard interaction, mobile layouts and real worker loading require separate manual acceptance.

## ADR 016 — Grade processor circuits and assembly on the submitted netlist

The processor track starts independently at C14. Worked circuits use the same netlist composition helper as the reference CPU. The 8-bit register previously used by the C11 solution is now also available in the palette. The ungated decoder uses the existing instruction evaluator with EXEC high. The exercise assembles the execute gating from ordinary gates.

Timed suites can bind an immutable program image to ROM256 for both reference and submitted circuits via the same scoped resolver as Machine. The interactive canvas keeps its original ROM. C18 compares all ten boundary outputs at both clock levels through reset, execution and restart. This is a sampled integration test.

Assembly suites define starter text, example source, budgets and cases. Each case constructs a fresh Machine around the submitted CPU. A short LDI prefix supplies the input registers. Assembly at the prefix offset relocates labels while preserving source line numbers and absolute numeric addresses. Execution stays inside the submitted code and must reach a real HALT. A required loop must execute a branch to a lower address inside the program. The grader checks final registers and RAM through the debugger interface, which reads the first RAM16 in the hierarchy. It accepts different instruction sequences with equivalent observed behavior. These tests do not prove correctness for all inputs.

Programs share the existing local v1 text store using assembly keys distinct from JSON terminal signatures. The worker receives source text with the drawing. Editing source cancels outstanding grading. Program saves are explicit and independent of drawing saves.
