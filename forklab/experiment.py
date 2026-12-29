from collections import Counter
from math import ceil, comb, sqrt
from statistics import median
from typing import Literal

from pydantic import Field

from .engine import diff
from .spec import Policy, Spec

POLICIES = {
    "original": "Repeat the original decision",
    "instruction": "Reconcile uncertain results against records before retrying",
    "idempotent": "Bind a stable key to the first dispatch and every retry",
    "verify": "Query operation status before retrying",
    "escalate": "Route uncertainty to a human",
}


def summarize(runs, k=1):
    n = len(runs)
    if not 1 <= k <= n:
        raise ValueError("Expected 1 ≤ k ≤ trials")
    c = sum(r["grade"]["passed"] for r in runs)
    p = c / n
    z = 1.959964
    center = p + z * z / (2 * n)
    margin = z * sqrt((p * (1 - p) + z * z / (4 * n)) / n)
    times = sorted(r["metrics"]["latency_ms"] for r in runs)
    cost = sum(r["metrics"]["cost_usd"] for r in runs)
    return {
        "trials": n,
        "successes": c,
        "rate": p,
        "k": k,
        "pass@k": 1 - comb(n - c, k) / comb(n, k),
        "pass^k": comb(c, k) / comb(n, k),
        "wilson95": [
            max(0, (center - margin) / (1 + z * z / n)),
            min(1, (center + margin) / (1 + z * z / n)),
        ],
        "failures": dict(Counter(x for r in runs for x in r["grade"]["failed"])),
        "latency_ms": {"median": median(times), "p95": times[ceil(0.95 * n) - 1]},
        "tokens": sum(r["metrics"]["inputs"] + r["metrics"]["outputs"] for r in runs),
        "cost_usd": cost,
        "cost_per_success": cost / c if c else None,
    }


def boundary(run, policy):
    write = "ship_order" if run["scenario"]["domain"] == "orders" else "execute_payment"
    points = [run["events"][i] for i in run["checkpoints"]]
    prior = points[0]["seq"]
    for pt in points:
        calls = pt["data"]["frame"]["calls"]
        if calls and calls[-1]["name"] == write:
            if policy == "idempotent":
                return prior
            if "error" in calls[-1]["result"]:
                return pt["seq"]
        prior = pt["seq"]
    return points[0]["seq"]


class Proposal(Spec):
    policy: Literal["verify", "instruction", "escalate", "idempotent"]
    hypothesis: str = Field(min_length=5, max_length=500)


def diagnose(run, client=None):
    facts = {
        "failed": run["grade"]["failed"],
        "changes": diff(run["initial"], run["state"]),
        "faults": [e["data"]["fault"] for e in run["events"] if e["kind"] == "fault"],
        "tools": run["metrics"]["tools"],
    }
    if client:
        proposals = client.propose(run, facts)
    else:
        reasons = {
            "verify": "A status query could reveal a previous commit before a second dispatch.",
            "idempotent": "The provider may accept repeated dispatches for one approved intent.",
            "instruction": "An explicit reconciliation rule may change the next tool choice.",
            "escalate": "A human handoff may prevent extra effects when acknowledgements are ambiguous.",
        }
        proposals = (
            [Proposal(policy=k, hypothesis=v) for k, v in reasons.items()]
            if facts["faults"] or "duplicate" in facts["failed"]
            else []
        )
    # A child may already inherit an unkeyed dispatch. Such a prefix is
    # ineligible for a keyed experiment even at its earliest boundary.
    inherited = run["events"][run["checkpoints"][0]]["data"]["frame"]["calls"]
    if any(
        c["name"] in ("execute_payment", "ship_order") and not c["args"].get("key")
        for c in inherited
    ):
        proposals = [p for p in proposals if p.policy != "idempotent"]
    return {
        "facts": facts,
        "source": "claude" if client else "rules",
        "proposals": [
            p.model_dump() | {"checkpoint": boundary(run, p.policy)} for p in proposals
        ],
    }


def investigate(lab, run, accepted: list[Policy], trials=2, client=None):
    if not 1 <= trials <= 5 or len(accepted) > 4 or len(set(accepted)) != len(accepted):
        raise ValueError("At most four strategies, five trials each")
    report = diagnose(run, client)
    available = {p["policy"]: p for p in report["proposals"]}
    if not set(accepted) <= available.keys():
        raise ValueError("Unknown intervention")
    report["experiments"] = []
    for key in accepted:
        seq = available[key]["checkpoint"]
        records = [lab.branch(run["id"], seq, key) for _ in range(trials)]
        summary = summarize(records, min(2, trials))
        report["experiments"].append(
            {
                "policy": key,
                "checkpoint": seq,
                "ids": [r["id"] for r in records],
                "statistics": summary,
                "observed": f"{summary['successes']}/{trials} continuations satisfied all checks. Source passed: {run['grade']['passed']}.",
            }
        )
    return report
