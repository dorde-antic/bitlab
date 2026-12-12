# Architecture decisions

## ADR 001 — Separate data, behavior and execution

Accepted for M0. The registry owns exact (ID, version) lookups. A definition contains JSON-compatible metadata and ports. A primitive evaluator is registered separately and must be pure. A composite contains a circuit of child instances and nets. Each instance has a local ID and a pinned definition reference. A null endpoint instance denotes the enclosing component boundary. Editor geometry belongs outside the netlist.

The application creates a registry and injects it. The runner needs only the resolver contract. Register a primitive with `register(definition, evaluator)` or a composite with `register(definition)`. A missing version fails explicitly. Future imports must validate the schema and resolve trusted implementations locally. No executable code belongs in saved files.

## ADR 002 — Binary signals and connectivity

Accepted for initial M1. A signal is a vector of 0 or 1 bits, least significant bit first. Widths are positive and fixed for a given port contract. Future parameterized definitions must resolve widths before connection validation. No automatic padding, truncation or default low inputs. Each net has one driver and one or more sinks. Fan-out is allowed. Each child input and boundary output needs exactly one source. Unused outputs are allowed. A SimulationError carries the first diagnostic code and message.

Only binary values execute today. Before enabling four-state logic, apply these per-bit rules and add tests. Z means a disconnected driver and contributes no drive. A bus with no active drivers resolves to Z. Conflicting active values or an active unknown resolve to X. Otherwise the agreed bit wins. Logic inputs treat Z as X. A gate yields a known bit only if all binary substitutions for unknown inputs agree. Driver resolution will require explicitly enabled bus support.

## ADR 003 — One acyclic evaluation per input snapshot

Accepted as an interim M1 runner. Resolve dependencies on demand, cache each child once per parent evaluation and reject feedback or recursive definitions. The state tree mirrors the instance hierarchy, so sibling composites can reuse local IDs. Each run starts fresh. Simulation time and UI frames have no relationship.

This keeps small truth tables deterministic without a scheduler. Cost grows with each full reevaluation. The next execution layer should reuse validated connectivity, queue changed nets in stable order, bound non-convergence and preserve per-path state. Future sequential components should sample the same pre-edge snapshot and commit together. Waveforms can observe committed changes independently of React.
