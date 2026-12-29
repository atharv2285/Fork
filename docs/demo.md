# 90-second demonstration

**0–15 seconds.** “One invoice for $5,000. The assistant says payment successful. The simulator shows $10,000 sent.” Select the baseline outcome.

**15–35.** Click the amber dispatch. “The timeout hides the receipt, but look at the balance. The provider has already posted the transfer. Only the developer sees that change.”

**35–55.** Fork here with Verify status. “We kept the exact visible history. One query replaces a blind retry. Now there is one posting.” Compare the account and transaction changes.

**55–75.** Return to the baseline and select Idempotent tool. “Fork moves back to before dispatch. A key added on the second attempt would be too late.” Inspect both keys in the event log.

**75–90.** Select the failed run, export its test. “The reproduction lives in CI. The scripted policy is deliberately flawed. A real model is an optional, separately labelled experiment.”

## Five-minute technical walkthrough

1. **0:00–1:00** Open the double-debit YAML. Explain integer minor units, expected count, the first-dispatch fault and the customer mandate. Contrast the posted state with the error delivered to the agent.
2. **1:00–2:00** Open engine.py. Follow the request, dispatch, before-image comparison, tool result and checkpoint. Show the assistant and tool-result blocks. Explain why a pending tool cannot be forked.
3. **2:00–3:00** Open store.py. Follow the transaction and composite key. Replay checks mutation preconditions. Branch restoration copies JSON and stores parent lineage. Show the rejection of a late key.
4. **3:00–4:00** Run the lag case with verify and idempotent. Explain how an index can invalidate the verification assumption. Open experiment.py and contrast any success with all successes.
5. **4:00–5:00** Open the exported pytest. Show the failing and passing policies. Explain CLI-only metered calls, the official MCP handlers and the remaining gaps before multi-user or production use.
