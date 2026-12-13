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

This is zero-delay binary combinational execution. Future sequential components will need explicit sampling and simultaneous commits. Future waveform capture can observe committed snapshots. Neither requires coupling the engine to rendering.

## ADR 005 — Reuse registered circuits in Learn

HALF_ADDER fans A and B out to XOR and AND. FULL_ADDER connects two independent HALF_ADDER instances, routes the first sum and CARRY_IN into the second, and ORs the carries. Both use the same registry, runner and truth-table generator as primitive gates.

The read-only viewer derives columns, port coordinates and wire routes from the visible circuit in src/learn/layout.ts. Selecting an instance follows its local ID through both the definition and the current snapshot. Root input controls remain active while inspecting descendants. Coordinates and selection paths never enter the netlist. The layout targets small acyclic circuits and scrolls horizontally when necessary. The playground limits exhaustive tables to ten single-bit inputs.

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
