# Fork delivery plan

- [x] Check prior art, official interfaces and local toolchain.
- [x] Prove a synthetic $5,000 duplicate, replay, isolated repair and runnable export.
- [x] Generalize environment, adapters, fault schedules, evaluation, trials and investigation.
- [x] Connect a local web debugger and CLI, then expand scenarios.
- [x] Verify fresh Python installation, pytest, lint, strict frontend build, scripted replay, MCP and in-process React/API tests.
- [ ] Verify Docker startup, Chromium screenshots and video, PostgreSQL and optional model calls.
- [x] Document decisions, evidence, limits, teaching guide and handoff.

## Decisions at kickoff

The event log is authoritative. Each boundary is a completed agent turn with all tool results delivered, no in-flight effects. Rebuild a new branch from serialized values. Apply idempotency before dispatch. Separate simulation, policy and grading. Default to local scripted execution. Keep metered calls out of the public surface. Use a single local service and a bundled frontend to minimize setup.
