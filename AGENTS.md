# Working on Twiggy

@/home/krishna/.codex/RTK.md

Twiggy is a conversational food delivery system. Read [README](README.md), [progress](PROGRESS.md) and [architecture](docs/ARCHITECTURE.md) before changes.

- Commerce owns persistence, user identity, totals, approval and orders. MCP mediates scoped tools. Genie orchestrates Groq and conversation turns. Keep UI state separate from authoritative Commerce state.
- Verify [routes](docs/API_CONTRACTS.md), [events](docs/STREAMING_EVENTS.md) and [tools](docs/MCP_TOOLS.md) against mounted routers, generated schemas, services, actual registration and allowlists. Document discrepancies in [integration gaps](docs/FRONTEND_INTEGRATION_GAPS.md).
- During frontend or documentation work, leave backend services, dependencies, contracts, database models and migrations untouched unless explicitly authorized. Report blockers. Never reset a database or run seed scripts as a verification shortcut.
- Follow existing async Python and Pydantic conventions. Keep route handlers thin, isolate service logic, preserve decimal precision and use stable IDs. Follow [security guidance](docs/SECURITY.md). Keep secrets and bearer tokens out of logs, prompts, browser bundles and fixtures. Require explicit human checkout approval. Never infer write success from model text.
- Run relevant isolated tests, check both positive and negative cases, and compare OpenAPI or event output after contract changes. Use mocks for external calls by default. Record skipped checks and distinguish runtime results from source inspection. Review the diff and update affected documentation. Commit or push only on request.
- Phase 6.0 covers documentation only. Wait for explicit approval before Phase 6.1.
