# The receipt disappeared. The payment did not.

A synthetic customer authorizes one transfer. The provider posts 500,000 cents and the acknowledgement times out. The retry client treats silence as evidence that nothing happened. It resubmits the same approved preview. The second request succeeds. The assistant can truthfully report the response to its last call and still leave a $5,000 discrepancy.

Replaying the transcript cannot undo a debit. Fork restores the instant after the error and changes the next action to a status query. That query finds a posting. The simulated account closes at $20,000 instead of $15,000.

The next experiment moves the failure to the read path. In the lag fixture the status index returns its initial state. Verification again permits a duplicate. To test stronger enforcement, rewind to the confirmation boundary and dispatch both attempts with the same intent key. The second call returns the first receipt. That branch has one posting even with the delayed index.

This supports a narrow conclusion about the simulated provider contract. A real deployment would require atomic, durable key binding, payload checks, expiration rules and reconciliation across service boundaries. These trials measure neither customer adoption nor any provider model's error rate.
