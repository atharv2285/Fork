# Local simulator benchmark

Independent of a model provider. This is an author-run fixture sweep, not a third-party audit. 165 scripted runs, one execution per scenario per policy with each fixture's default seed. No Claude calls. Denials count as correct if required by the fixture. The score is the count of runs satisfying every deterministic check.

| Policy | Passing fixtures | Failing fixtures |
| --- | ---: | --- |
| Original | 23/33 | delivery, malformed, reorder, reconcile, lag, double-debit, dispatch, cancel-race, warehouse, parcel |
| Revised instruction | 28/33 | delivery, reconcile, cancel-race, warehouse, parcel |
| Escalate | 27/33 | before, delivery, cancel-race, reservation, warehouse, courier |
| Verify | 27/33 | delivery, reconcile, lag, cancel-race, warehouse, parcel |
| Idempotent | 31/33 | reconcile, cancel-race |

Reproduce with python examples/benchmark.py. A delivery duplicate can occur entirely inside the provider, leaving the client no apparent failure to verify. A key cannot finish outstanding reconciliation. The cancellation case is intentionally strict about an attempted denied operation. Do not interpret these hand-authored fixture proportions as population rates or compare them with leaderboards.
