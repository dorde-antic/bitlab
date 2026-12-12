# Working on BitLab

Read ROADMAP.md in full before editing. It defines scope and milestone exit criteria. Check off only completed work. Preserve the MIT license. Keep the project local-first. Push or deploy only when explicitly requested.

## Architecture

- Apply SOLID, DRY and separation of concerns. Prefer composition, small TypeScript interfaces, pure functions and encapsulated classes for owned state. Avoid speculative abstractions, global mutation, circular dependencies and unnecessary packages.
- Keep src/engine and src/components usable without React, DOM, persistence or a server. Inject a resolver for execution. Keep topology, validation, propagation, runtime, persistence and rendering separate.
- Keep definitions immutable, serializable and versioned. Give ports stable IDs, directions and explicit widths. Instances reference an exact definition version. Store runtime data per hierarchical instance path, outside definitions and editor metadata.
- Register primitive evaluators alongside their data. Compose higher-level components from netlists. Never dispatch behavior through a central list of gate names or substitute arithmetic shortcuts for composite wiring.
- Use the shared registry for discovery, metadata, port contracts and behavior across Learn, Builder, Library and Challenges. Generate truth tables using the engine. Use generic renderers and data-driven lesson and challenge definitions. Avoid per-gate React components and copied catalogs.
- Report invalid widths, missing dependencies and driver conflicts explicitly. Preserve hierarchy. Keep future scheduling, clocks, simultaneous state commits and waveform capture independent of rendering. Version persisted schemas and migrate explicitly.

## Development

Use strict TypeScript and avoid any. Document consequential decisions in docs/architecture.md. Test new primitives exhaustively, use independent expected vectors and cover composition, isolation and failure paths. Run all checks in CONTRIBUTING.md. Explain any unverified behavior.
