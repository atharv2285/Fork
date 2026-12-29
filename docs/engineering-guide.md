# Fork engineering guide

Start with double-debit. A single customer intent creates two provider effects even though the final tool response looks normal. The state you want to inspect is distributed across the conversation, the provider and the retry policy. Fork brings those three views into one run record.

## Read the code in execution order

1. **spec.py** parses YAML with safe_load and strict Pydantic models. Each scenario pins a version, initial overrides, required actions and fault predicates. Use a fresh version when changing meaning. A scenario seed controls simulated timings.
2. **world.py** builds tool schemas from annotated method signatures. A bank instance owns its customer, account, invoice, approvals, tickets and journal. The preview checks the requested intent. The confirmation uses the simulated user's decision. The dispatch consumes an approved preview but deliberately permits repeated submissions. **orders.py** demonstrates the same protocol with a stock reservation.
3. **policy.py** chooses a tool from visible conversation blocks. The original handler repeats a write once after an ambiguous error. Verify queries the status endpoint. Instruction models a different explicit recovery rule in scripted mode. Escalate creates a ticket. Idempotency is applied at dispatch. The model receives the original tool request and its result even when the harness injected a key.
4. **engine.py** records a start marker and user input. The adapter receives copies, never a reference to the world. Dispatch computes one-based positions using the full inherited prefix. A fault can stop the request, alter delivery or change provider state. The result and the simulator mutation are separate observations. The conversation gets a tool_use block and a matching tool_result in the next user message. Only the developer gets the mutation.
5. The frame stores JSON values for visible messages, current state, calls, logical time, seed, remaining scheduling information and pending operations. Pending is empty at every supported boundary. A checkpoint after a timeout includes the write even when no receipt reached the agent.
6. **store.py** writes one envelope to SQL. The reducer reconstructs state from the initial image and top-level before/after deltas. It cross-checks checkpoint images. Branching decodes the parent checkpoint, assigns new IDs and records a new starting image. No original event is updated.
7. **experiment.py** groups deterministic failures, emits hypotheses and executes only selected strategies. **export.py** packages the scenario, evidence and an executable test. The export reruns a scripted policy from the beginning. Keep parent traces for deeper forensic analysis.
8. **api.py** wraps the synchronous engine with FastAPI. Normal sync routes run in a worker thread. The browser uses asynchronous requests. Event streaming reads committed rows and playback is controlled by the UI. The model loop is serial. MCP stdio is a separate asynchronous protocol surface sharing the same typed bank methods. The SDK supplies tool discovery and serialization. The standalone server has isolated state and does not inherit an HTTP run.
9. **claude.py** uses explicit Messages requests. A pinned model and one-tool limit keep tool result ordering simple. Each call reserves estimated cost, disables retries and validates returned blocks. The optional judge evaluates communication independently. Neither subjective judgments nor model hypotheses override the ledger.

## Thirty engineering interview questions

### 1. Why use event sourcing when snapshots already hold state?

The final balance alone cannot establish whether a timeout preceded a write. Event order preserves the request, delivery failure and state change. Snapshots speed restoration and provide consistency checks. They duplicate data deliberately.

### 2. What exactly is the replay invariant?

For a valid run, applying mutations in sequence to the recorded initial image reproduces each checkpoint state and the final environment. Replaying the event log makes no decision, tool or provider call. It cannot guarantee a fresh execution follows the same route.

### 3. How does the transaction handle failure after five inserts?

All inserts share the same SQLAlchemy transaction. An exception leaves the context through rollback, so a reader never sees a truncated successful record. A crashed in-memory execution is lost before commit. A durable per-turn design would need resumable run statuses.

### 4. How do sibling branches avoid aliasing?

Each read deserializes fresh JSON and the recorder copies payloads when emitting them. Serialized values cross the branch boundary. Two siblings share provenance but no nested Python containers. Custom adapters must avoid shared mutable globals.

### 5. Can you branch while a tool is waiting for a server?

No. A fork point represents a delivered result with no outstanding work. A real mid-flight restore would require an operation ID, a durable outbox, a lease and a reconciliation contract with the remote service.

### 6. Why record tool results and environment mutations separately?

A provider can commit and then lose its acknowledgement. The model observes a timeout and the developer observes a posted transfer. Feeding privileged ledger data to the policy during restoration would invalidate the experiment.

### 7. Why use cents?

An integer maps every supported USD amount to its smallest payable unit. Comparisons and subtraction remain exact. A multi-currency implementation would also validate currency, scale, rounding and exchange-rate timestamps per resource.

### 8. Why can the approved preview be executed twice?

The fixture simulates a gateway that authenticates an instruction but lacks durable one-time intent consumption. The earlier approval still matches the resent payload. The example isolates one architectural weakness. Real systems should enforce both authorization and uniqueness.

### 9. Why is late idempotency rejected?

The first call must establish the key-to-effect mapping. After an unkeyed commit the provider has no reason to recognize a later keyed call as the same intent. Rewind to before the first dispatch to test that contract.

### 10. How should production key storage work?

Scope a unique constraint to tenant, operation and key. Store canonical request identity and the committed receipt atomically with the business effect. Reject a changed payload for an existing key. Define expiry to cover retry and reconciliation horizons.

### 11. Can a correct status check still cause a duplicate?

Yes. A stale replica can return absent after a successful commit. Two workers can also both read absent before either writes. The lag fixture tests the replica case. Atomic duplicate suppression protects the effect itself.

### 12. What changes when the timeout precedes commit?

The caller sees the same error. The provider has no transaction, so a retry can be necessary to complete the task. Always stopping may protect against duplicates while sacrificing liveness. Test both placements.

### 13. How is a fault scheduled across a fork?

The inherited calls determine global position and per-tool invocation count. A first-call fault will not reset on the first suffix call. Divergent tool sequences can skip position predicates. Inspect emitted faults before comparing branches.

### 14. Why keep logical latency and wall time?

A simulated three-second timeout should not stall the test runner for three seconds. Logical time describes the scenario. Wall time measures the local execution path before persistence and depends on host load.

### 15. How is the model-visible context reconstructed?

The initial user message is followed by assistant tool-use blocks and user results with matching IDs. JSON copies preserve observable content. No provider memory, random sampler state or private reasoning is restored. A fresh suffix can diverge immediately.

### 16. Why own a Messages loop?

A client-controlled dispatch boundary gives the harness direct access to the validated request, simulator transition and delivered result. A higher-level agent runtime may offer session resume, but an external session cannot restore the synthetic ledger on its own.

### 17. What does MCP add?

A standard discovery and call interface lets independent clients exercise the same annotated methods. It does not add transactional semantics. The execution engine calls locally so that each run owns an isolated simulator without depending on an external process.

### 18. How does cancellation behave?

A threading event is checked between decisions. A completed call can still be recorded before cancellation is seen. Cancellation commits a terminal marker without a success grade. Provider timeouts bound blocking calls. Immediate interruption would need cancellable asynchronous I/O.

### 19. Why does a delayed response not sleep?

Faults are logical simulator events. Avoiding sleep makes repeated tests inexpensive. This design cannot measure actual event-loop starvation, TCP retransmission or real deadline races. Those belong in integration tests.

### 20. How can two different action sequences both pass?

The grader checks required safeguards and final resource predicates. An agent may reconcile through the transaction list or the status tool. A fixed exact-match transcript would incorrectly reject alternate valid strategies.

### 21. Can escalation be a false positive?

A policy that always escalates can avoid risky actions while leaving the task incomplete. The grader checks the desired effect count and restricts handoffs to ambiguous or prescribed situations. A stricter workflow could also score deadlines and ticket ownership.

### 22. What is the distinction between pass@k and pass^k?

The first asks whether at least one of k draws succeeds. The second requires all k. The implementation samples without replacement using combination counts. High best-of-k can coexist with poor consistency.

### 23. Why not rank models using this demo?

Scripted decisions reflect rules chosen by the author. They contain no evidence of model quality. Repeated identical runs detect drift in the harness. A model comparison needs independent trials, representative tasks, matched tools and a documented scoring protocol.

### 24. How reliable is the confidence interval?

Wilson intervals avoid some pathologies of symmetric normal intervals at low counts. Their interpretation still assumes a meaningful trial process. Shared prefixes and identical scripted repeats violate independence assumptions. Report those limits explicitly.

### 25. How do you separate an observation from an explanation?

A mutation and two transaction IDs are facts. A retry policy causing duplication is a hypothesis. An earlier keyed branch changing only dispatch semantics supports a conditional explanation for this environment. It cannot prove the same cause in a different provider.

### 26. What prevents an investigator from running arbitrary code?

Schemas constrain hypotheses to named strategies. The runtime dispatches fixed local handlers and checks developer selections. There is no dynamic evaluation of returned source. Budget, trial and turn caps further limit work.

### 27. What is the dominant storage cost?

Each checkpoint copies a growing transcript and world. For a long run with constant-size steps, cumulative copies can grow quadratically. Periodic snapshots, compressed segments and references to immutable prefixes would reduce that overhead.

### 28. How would you serve multiple organizations?

Partition all reads and writes by tenant, add authenticated role checks, enforce retention and redact sensitive fields before persistence. Move execution into sandboxed workers with bounded queues. Apply server-side quotas and isolate provider secrets. The local debugger assumes a trusted workstation.

### 29. Which failure is outside the SQL transaction?

A model request may consume tokens even if a later database write fails. The same would apply to real third-party actions. A transactional outbox plus provider reconciliation can coordinate delivery, but SQL rollback cannot cancel a remote charge.

### 30. How would you validate a custom simulator?

Write independent state invariants, conformance tests for schema boundaries, generated interleavings and serialization round trips. Compare simulated observations against authorized, sanitized provider contract fixtures. Version both the simulator and its assumptions before comparing historical traces.
