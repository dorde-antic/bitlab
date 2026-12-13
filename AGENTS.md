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

## Browser verification and token efficiency

- The user performs manual browser and visual testing. Never open or use the in-app browser, automate manual UI verification, click through the app manually, capture or analyze screenshots, or visually inspect desktop or mobile layouts. Do not introduce browser automation infrastructure as a replacement.
- Run relevant unit, integration, regression and existing non-visual automated tests, strict type checking, lint, formatting checks and the production build. Distinguish automated results from user-performed manual checks.
- End each milestone with a concise manual checklist including exact launch commands, features, actions, expected results, edge cases and relevant desktop and mobile checks. Never claim manual verification passed without user confirmation. Where required for acceptance, report implementation complete pending manual acceptance.

## Efficient development workflow

Avoid repeated file reads and redundant reviews. Use targeted tests during development and the full suite at milestone completion. Use specialized agents only for meaningful independent work or technical review. Keep updates concise. Preserve architectural correctness, engineering quality and comprehensive automated coverage.
