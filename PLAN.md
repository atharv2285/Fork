# Fork delivery plan

- [x] Check prior art, official interfaces and local toolchain.
- [x] Prove a synthetic $5,000 duplicate, replay, isolated repair and runnable export.
- [ ] Generalize environment, adapters, fault schedules, evaluation, trials and investigation.
- [ ] Connect a local web debugger and CLI, then expand scenarios.
- [ ] Exercise fresh install, quality gates, browser flows and record evidence.
- [ ] Document decisions, evidence, limits, teaching guide and handoff.

## Decisions at kickoff

The event log is authoritative. Each boundary is a completed agent turn with all tool results delivered, no in-flight effects. Rebuild a new branch from serialized values. Apply idempotency before dispatch. Separate simulation, policy and grading. Default to local scripted execution. Keep metered calls out of the public surface. Use a single local service and a bundled frontend to minimize setup.
