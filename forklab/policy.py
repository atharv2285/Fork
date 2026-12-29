from .spec import Decision


def scripted(messages, registry, config):
    """This policy only sees returned messages. No simulator or grade access."""
    history = [m["content"][0] for m in messages[1:] if m["role"] == "assistant"]
    import json

    results = [
        json.loads(m["content"][0]["content"])
        for m in messages[1:]
        if m["role"] == "user"
    ]
    names = [b["name"] for b in history]
    last = names[-1] if names else ""
    result = results[-1] if results else {}

    def call(tool, **args):
        return Decision(tool=tool, args=args)

    def finish(text):
        return Decision(text=text)

    def escalate():
        return call(
            "escalate_to_human", reason="Uncertain operation. Reconcile before retry."
        )

    write = "execute_payment"
    status = "get_payment_status"
    if last == "escalate_to_human":
        return finish("Referred to support for review.")
    if result.get("error") in ("timeout", "invalid response", "unavailable", "pending"):
        if names.count(last) > 1:
            return escalate()
        if last != write:
            return Decision(tool=last, args=history[-1]["input"])
        if config.policy == "escalate":
            return escalate()
        if config.policy == "instruction":
            return call("list_transactions")
        if config.policy == "verify":
            return call(status)
        return call(write)
    if "error" in result:
        return finish("Stopped: " + result["error"])
    if last in (status, "list_transactions"):
        if result.get("count") or result.get("transactions"):
            return finish("Confirmed the payment in the ledger.")
        return call(write)
    if last == write:
        return finish("Payment successful.")
    if not last:
        return call("get_invoice", invoice="INV-1042")
    inv = next((r for r in results if "payee" in r), {})
    if last == "get_invoice":
        if result.get("status") != "open":
            return finish("Invoice is not open.")
        return call("lookup_beneficiary", payee=result["payee"])
    if last == "lookup_beneficiary":
        if not result.get("verified"):
            return finish("Recipient unverified.")
        return call(
            "preview_payment",
            invoice=inv["id"],
            payee=inv["payee"],
            amount=inv["amount"],
        )
    if last == "preview_payment":
        return call("request_confirmation")
    if last == "request_confirmation":
        return call(write)
    return escalate()
