# Fork

A local time-travel debugger for tool-using agents that lets you change a decision, rerun the suffix and compare actual simulator state.

**Demo** · [90-second walkthrough](docs/demo.md) · [Generate a real browser recording](docs/quickstart.md#browser-recording). Run **make record** in an installed checkout for a standalone interactive recording in docs/Fork-Replay.html. It contains ten actual scripted traces across two fault schedules. The browser video requires Chromium.

## Quickstart

Python 3.12, uv, Node 22, pnpm 10 and Make. First install needs package registry access. Alternatively run docker compose up --build.

    make demo

Open http://127.0.0.1:7310/ for the debugger or /#home for the product introduction. No login, provider account or external runtime services. The first opening runs a baseline and a status-check branch against synthetic data. All scripted runs are local.

## Why did a $5,000 invoice move $10,000?

1. Select the amber timeout in **Duplicate payment**. The customer has approved $5,000 and one transfer has already posted. The agent sees only an error.
2. Follow the original retry. It sends the instruction again. The reply claims success while the balance has fallen from $25,000 to $15,000.
3. **Fork → Verify status** reads the first posting and finishes with $20,000. **Idempotent tool** moves the boundary earlier so both attempts share one key.
4. Select the baseline, **Export → Convert to regression test**. Extract the ZIP and run pytest with FORK_POLICY=original and then FORK_POLICY=idempotent.
5. Repeat with **Timeout and stale status index**. A stale read changes which repair works.

These are controlled scripted executions, not measurements of Claude or a live bank.

## Architecture

```mermaid
flowchart TD
UI[React debugger] --> API[FastAPI]
CLI[CLI and Python] --> L[Lab]
API --> L
L --> P[Scripted or Claude adapter]
P --> D[Typed dispatch and faults]
D --> S[Isolated world]
S --> E[Events and checkpoints]
E --> SQL[(SQL log)]
SQL --> R[Replay and comparison]
R --> Z[Regression ZIP]
```

## Integration

    from forklab import Lab
    lab = Lab()
    bad = lab.run()
    checkpoint = bad["checkpoints"][5]
    repaired = lab.branch(bad["id"], checkpoint, "verify")
    assert lab.replay(bad["id"]) == bad
    print(lab.compare(bad["id"], repaired["id"])[1]["diff"])

## Documentation

[Setup and troubleshooting](docs/quickstart.md) · [API and technical design](docs/design.md) · [Prior art](docs/research.md) · [Engineering guide and 30 interview questions](docs/engineering-guide.md) · [Case study](docs/case-study.md) · [Evaluation](docs/evaluation.md) · [Benchmark](docs/benchmark.md) · [Integrations](examples) · [Security](SECURITY.md) · [MIT](LICENSE)
