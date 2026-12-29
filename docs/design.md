# Interfaces and execution design

## Python

Lab(url="sqlite://") owns a SQL store and local adapter registries. Register a world class with register_environment(name, cls) and a callable with register_agent(name, fn). A callable receives detached messages, tool schemas and Config and returns Decision. Implement custom adapters as functions of the visible prefix. External mutable adapter state is outside the restoration contract.

run accepts a library ID, local YAML path or Scenario and optionally Config and a cooperative threading.Event. The return value contains start metadata, state, events, grade and metrics. checkpoint(id, seq) returns a detached frame. Automatic checkpoints follow the request and each delivered tool result. branch(id, seq, policy) restores one and runs a suffix. rerun(id) starts from the original specification using the selected policy throughout. replay(id) only reads and folds rows. compare(*ids) produces one row per run and state deltas against the first. forklab.export.regression(run) returns ZIP bytes.

## CLI

    forklab run double-debit --trials 3 --k 2
    forklab replay RUN
    forklab branch RUN 28 --policy verify
    forklab rerun RUN
    forklab compare RUN OTHER
    forklab investigate RUN --accept verify idempotent --trials 2
    forklab export RUN --out failure.zip
    python -m forklab.mcp_server

Use the checkpoint IDs reported by the CLI. 28 is an example for the bundled baseline. CLI and server share the default SQLite file when started in the same directory. Set FORK_DB to choose storage.

## Optional model calls

Only when authorized to spend credits, set ANTHROPIC_API_KEY and pass --claude --budget 0.25 to run. Use --instruction for free text in model mode. grade RUN --claude requests subjective communication grading. investigate RUN --claude asks for typed proposals. Without --accept it runs no branches. Review proposals before selecting supported strategies. A subsequent invocation asks again and refuses strategies absent from the new allowlist. A scripted source stays scripted for interventions. An original Claude branch requires explicit metered opt-in.

The adapter pins Haiku 4.5, counts tokens before each generation and reserves input plus 1,024 tokens of padding and 768 maximum output tokens at $1/$5 per million. No retries or prompt caching configured. Estimate applies per CLI invocation across the shared client. Counting is approximate. Check rates and provider limits before use. Network calls use a 20-second timeout. A new request cannot begin after the 180-second experiment deadline. SDK/tool errors abort an unpublished run.

## HTTP

GET /api/library, /api/history, /api/runs/{id}, /api/runs/{id}/stream, /api/runs/{id}/diagnose, /api/runs/{id}/report, /api/runs/{id}/export and /api/compare/{comma-separated IDs}. POST /api/run/{scenario} and /api/runs/{id}/rerun, /branch or /investigate with header X-Fork: 1. Branch body contains integer checkpoint and policy. Investigation accepts accepted (strategy list) and trials. See /openapi.json. SSE streams committed rows, not in-flight model tokens.

## Persistence and limits

Each root or branch writes a start row, user or branch marker, checkpoints, assistant and tool rows, mutations, evaluation and completion in a single SQL transaction. A cancelled run ends with a cancellation marker. The primary key is (run, seq). The service exposes append and read only. Direct database owners can edit records. The reducer checks before-images against the current state and snapshots against the fold. A branch starts at its own initial state and links to its parent. Its start checkpoint contains inherited context. It cannot rewind farther than this point.

Fault schedules match the first rule with matching tool, one-based invocation and global tool position including inherited calls. Omitted selectors are wildcards. Delay advances logical time. Stale reads query a fresh initial replica. Out-of-order notifications emulate an older acknowledgement. Partial completion marks outstanding reconciliation. These are finite test doubles, not asynchronous distributed systems. User-supplied scenarios and adapters are trusted local code.
