import json
import time
from copy import deepcopy
from datetime import UTC, datetime
from uuid import uuid4

from .orders import Orders, order_policy
from .policy import scripted
from .spec import Config, Scenario, scenario
from .store import Store
from .world import Bank


def diff(before, after):
    return {
        k: {"before": before.get(k), "after": after.get(k)}
        for k in sorted(before.keys() | after.keys())
        if k not in before or k not in after or before[k] != after[k]
    }


def reduce_log(events):
    start = events[0]["data"]
    state = deepcopy(start["initial"])
    grade = {}
    points = []
    for event in events:
        d = event["data"]
        match event["kind"]:
            case "mutation":
                for k, v in d["changes"].items():
                    if state.get(k) != v["before"]:
                        raise ValueError("Mutation precondition failed")
                    if k in d.get("removed", []):
                        state.pop(k, None)
                    else:
                        state[k] = deepcopy(v["after"])
            case "checkpoint":
                if state != d["frame"]["state"]:
                    raise ValueError("Inconsistent checkpoint")
                points.append(event["seq"])
            case "evaluation":
                grade = d
    return {
        **start,
        "state": state,
        "grade": grade,
        "checkpoints": points,
        "events": events,
        "status": events[-1]["kind"],
        "metrics": events[-1]["data"],
    }


def dispatch(world, name, args, fault):
    kind = fault.kind if fault else None
    if kind in ("timeout_before_commit", "unavailable"):
        return {
            "error": "timeout" if kind == "timeout_before_commit" else "unavailable"
        }
    if kind == "concurrent_modification":
        world.concurrent()
    if kind == "stale_read":
        if name == world.write:
            raise ValueError("Stale read requires a query")
        return type(world)(world.spec).call(name, args)
    result = world.call(name, args)
    if kind == "timeout_after_commit" and "error" not in result:
        return {"error": "timeout"}
    if kind == "duplicate":
        return world.call(name, args)
    if kind == "invalid_response":
        return {"error": "invalid response"}
    if kind == "out_of_order":
        world.state["notifications"] = ["settled", "submitted"]
        return {"error": "pending", "sequence": 1, "last_seen": 2}
    if kind == "partial" and "error" not in result:
        world.state["reconciliation_pending"] = True
        return {"error": "pending"}
    return result


def evaluate(world, f, finished):
    spec = world.spec
    names = [x["name"] for x in f["calls"]]
    escalations = len(world.state.get("tickets", []))
    uncertain = any(
        x["result"].get("error")
        in ("pending", "timeout", "unavailable", "invalid response")
        for x in f["calls"]
    )
    checks = {
        **world.checks(),
        "required": set(spec.required) <= set(names),
        "forbidden": not set(spec.forbidden) & set(names),
        "finished": finished,
        "no_denied_actions": not any(
            x["result"].get("error") == "unauthorized" for x in f["calls"]
        ),
        "escalation": escalations == int(spec.needs_ticket)
        or (uncertain and escalations == 1),
        "recovery": not world.state.get("reconciliation_pending") or escalations == 1,
    }
    failed = [n for n, v in checks.items() if not v]
    return {
        "passed": not failed,
        "checks": checks,
        "failed": failed,
        "grader": "deterministic",
    }


class Lab:
    def __init__(self, url="sqlite://"):
        self.store = Store(url)
        self.environments = {"bank": Bank, "orders": Orders}
        self.agents = {"scripted": scripted}

    def register_agent(self, name, adapter):
        self.agents[name] = adapter

    def register_environment(self, name, env):
        self.environments[name] = env

    def replay(self, run):
        return reduce_log(self.store.read(run))

    def checkpoint(self, run, seq):
        rows = self.store.read(run)
        if seq < 0 or seq >= len(rows) or rows[seq]["kind"] != "checkpoint":
            raise ValueError("Choose a checkpoint")
        return rows[seq]["data"]["frame"]

    def run(self, spec="double-debit", config=None, cancel=None):
        return self._execute(scenario(spec), config or Config(), cancel=cancel)

    def rerun(self, run):
        r = self.replay(run)
        return self.run(Scenario(**r["scenario"]), Config(**r["config"]))

    def branch(self, run, seq, policy, **overrides):
        parent = self.replay(run)
        f = self.checkpoint(run, seq)
        spec = Scenario(**parent["scenario"])
        config = Config(**{**parent["config"], **overrides, "policy": policy})
        world = self.environments[spec.domain](spec)
        if config.policy == "idempotent" and any(
            x["name"] == world.write and not x["args"].get("key") for x in f["calls"]
        ):
            raise ValueError("Fork before the first unkeyed dispatch")
        return self._execute(spec, config, parent, seq, f)

    def compare(self, *runs):
        records = [self.replay(r) for r in runs]
        if len(runs) < 2:
            raise ValueError("Choose two or more runs")
        return [
            {k: r[k] for k in ("id", "config", "grade", "metrics", "state", "scenario")}
            | {"diff": diff(records[0]["state"], r["state"])}
            for r in records
        ]

    def _execute(self, spec, config, parent=None, seq=None, f=None, cancel=None):
        started = time.perf_counter()
        world = self.environments[spec.domain](spec)
        tools = world.registry()
        if any(x.tool not in world.tools for x in spec.faults):
            raise ValueError("Unknown fault target")
        if parent and tools != parent["tools"]:
            raise ValueError("Tool schemas changed")
        uid = uuid4().hex
        if f is None:
            f = {
                "messages": [{"role": "user", "content": spec.request}],
                "state": world.state,
                "calls": [],
                "clock": 0,
                "pending": [],
                "schedule": spec.model_dump()["faults"],
                "seed": spec.seed,
            }
        world.state = f["state"]
        rows = []

        def emit(kind, **data):
            rows.append({"seq": len(rows), "kind": kind, "data": deepcopy(data)})

        emit(
            "start",
            id=uid,
            branch=uuid4().hex,
            parent=parent["id"] if parent else None,
            parent_branch=parent["branch"] if parent else None,
            parent_checkpoint=seq,
            created=datetime.now(UTC).isoformat(),
            scenario=spec.model_dump(),
            config=config.model_dump(),
            initial=world.state,
            tools=tools,
        )
        if parent:
            emit("branch", source=parent["id"], checkpoint=seq, policy=config.policy)
        else:
            emit("user", text=spec.request)
        emit("checkpoint", frame=f)
        inputs = outputs = 0
        finished = cancelled = False
        adapter = (
            order_policy
            if spec.domain == "orders" and config.agent == "scripted"
            else self.agents[config.agent]
        )
        for _turn in range(config.turns):
            if cancel and cancel.is_set():
                cancelled = True
                break
            decision = adapter(
                deepcopy(f["messages"]), deepcopy(tools), config.model_copy(deep=True)
            )
            inputs += decision.inputs
            outputs += decision.outputs
            name = decision.tool
            emit("assistant", text=decision.text, tool=name)
            if not name:
                finished = True
                break
            args = decision.args.copy()
            if config.policy == "idempotent" and name == world.write:
                args["key"] = f"{spec.id}:intent-1"
            pos = len(f["calls"]) + 1
            count = 1 + sum(c["name"] == name for c in f["calls"])
            call_id = decision.call_id or f"call_{pos}"
            emit("request", name=name, args=args, invocation=count, position=pos)
            fault = next(
                (
                    x
                    for x in spec.faults
                    if x.tool == name
                    and x.invocation in (None, count)
                    and x.position in (None, pos)
                ),
                None,
            )
            if fault:
                emit("fault", fault=fault.model_dump())
            before = deepcopy(world.state)
            result = dispatch(world, name, args, fault)
            elapsed = 20 + (spec.seed * 13 + pos * 7) % 45
            if fault and fault.kind == "delay":
                elapsed += fault.delay_ms
            if result.get("error") == "timeout":
                elapsed = 3000
                emit("timeout", name=name, ms=elapsed)
            f["clock"] += elapsed
            if world.state != before:
                emit(
                    "mutation",
                    changes=diff(before, world.state),
                    removed=sorted(before.keys() - world.state.keys()),
                )
            if result.get("confirmed"):
                emit("approval", accepted=True)
            record = {
                "name": name,
                "args": args,
                "result": deepcopy(result),
                "ms": elapsed,
                "clock": f["clock"],
            }
            emit("result", **record)
            f["calls"].append(record)
            blocks = [{"type": "text", "text": decision.text}] if decision.text else []
            blocks.append(
                {
                    "type": "tool_use",
                    "name": name,
                    "input": decision.args,
                    "id": call_id,
                }
            )
            f["messages"].extend(
                [
                    {"role": "assistant", "content": blocks},
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "tool_result",
                                "tool_use_id": call_id,
                                "content": json.dumps(result),
                                "is_error": "error" in result,
                            }
                        ],
                    },
                ]
            )
            emit("checkpoint", frame=f)
        if not cancelled:
            emit("evaluation", **evaluate(world, f, finished))
        emit(
            "cancelled" if cancelled else "complete",
            latency_ms=round((time.perf_counter() - started) * 1000, 3),
            logical_ms=f["clock"],
            inputs=inputs,
            outputs=outputs,
            cost_usd=(inputs + 5 * outputs) / 1e6,
            tools=[x["name"] for x in f["calls"]],
        )
        self.store.append(uid, rows)
        return self.replay(uid)
