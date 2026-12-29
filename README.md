# Fork · Time-travel debugger for AI agents

[**Explore the interactive replay**](https://fork-agent-debugger.vercel.app/) · [**Watch the 40-second demo**](https://fork-agent-debugger.vercel.app/watch.html) · [Technical design](docs/design.md) · [Benchmark](docs/benchmark.md)

A payment API times out. The agent retries and reports success. **One $5,000 invoice just moved $10,000.**

Fork lets you inspect what the agent saw alongside what changed in the simulator. Restore a checkpoint, change the retry policy, compare the resulting ledgers and export the failure as a pytest regression test.

[![Fork showing the failed retry and a verified payment side by side](docs/demo/debugger.png)](https://fork-agent-debugger.vercel.app/watch.html)

## Follow the failure

1. Open the [replay](https://fork-agent-debugger.vercel.app/) and select the amber payment call. The balance has already fallen from $25,000 to $20,000 when the timeout arrives.
2. Follow the baseline retry. A second transfer leaves $15,000. **Verify status** finds the first transfer and avoids the second.
3. Switch to **Timeout and stale status index**. The lookup now misses the transfer. Choose **Idempotent tool** to see how reusing one key across both calls prevents the duplicate.

The public replay contains ten recorded traces from two synthetic scenarios. Run the debugger locally to create branches, inject faults and export regression tests.

## Run locally

With Docker Compose installed, run

```sh
git clone https://github.com/atharv2285/Fork.git
cd Fork
docker compose up --build
```

Open [localhost:7310](http://127.0.0.1:7310/). Scripted runs need no API key. For native setup with Python 3.12, Node 22 and pnpm 10, see the [development guide](docs/quickstart.md).

## What the simulator measures

Fork checks tool calls and final state across 33 payment and shipping scenarios. The [165-run evaluation](docs/benchmark.md) uses one scripted run per policy and scenario. These results describe the fixtures only.

| Policy | Scenarios passing all checks |
| --- | ---: |
| Original retry | 23 / 33 |
| Verify status | 27 / 33 |
| Idempotent tool | 31 / 33 |

Idempotency still leaves two failures. A key cannot finish interrupted reconciliation or resolve a cancellation that races with dispatch. Reproduce all five policies with `python examples/benchmark.py` in an installed checkout.

## How it works

- **React and TypeScript** render the execution graph, checkpoint inspector and branch comparisons.
- **FastAPI and Python** coordinate scripted agents, fault injection and isolated simulator state.
- **SQLAlchemy and SQLite** persist ordered events. A branch restores a completed turn and executes only the remaining steps.

```python
from forklab import Lab

lab = Lab()
baseline = lab.run("double-debit")
checkpoint = baseline["checkpoints"][5]
repair = lab.branch(baseline["id"], checkpoint, "verify")
assert lab.replay(baseline["id"]) == baseline
assert not baseline["grade"]["passed"] and repair["grade"]["passed"]
```

[Architecture](docs/design.md) · [Evaluation methods](docs/evaluation.md) · [Case study](docs/case-study.md) · [Examples](examples) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE)
