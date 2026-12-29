from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from threading import Event

import pytest
from fastapi.testclient import TestClient

from forklab import Config, Decision, Lab, library
from forklab.api import create_app
from forklab.experiment import investigate, summarize
from forklab.spec import scenario
from forklab.world import Bank


def test_rollback_and_invalid_transition():
    lab = Lab()
    run = lab.run()
    rows = deepcopy(run["events"])
    rows[-1]["data"]["latency_ms"] = float("nan")
    with pytest.raises(ValueError):
        lab.store.append("rollback", rows)
    with pytest.raises(KeyError):
        lab.replay("rollback")
    with pytest.raises(ValueError):
        lab.store.append("invalid", rows[::-1])
    for n in (-1, 0, len(rows)):
        with pytest.raises(ValueError):
            lab.checkpoint(run["id"], n)
    assert lab.replay(run["id"]) == run


def test_cancel():
    token = Event()
    lab = Lab()

    def stop(*args):
        token.set()
        return Decision(tool="get_balance")

    lab.register_agent("stop", stop)
    r = lab.run(config=Config(agent="stop"), cancel=token)
    assert r["status"] == "cancelled" and r["metrics"]["tools"] == ["get_balance"]
    assert lab.run("standard")["grade"]["passed"]


def test_concurrency(tmp_path):
    lab = Lab("sqlite:///" + str(tmp_path / "log.db"))
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(lab.run, ["double-debit", "standard"] * 6))
    assert len({r["id"] for r in results}) == 12
    assert [r["grade"]["passed"] for r in results] == [False, True] * 6
    assert all(lab.replay(r["id"]) == r for r in results)
    assert summarize(results, 2)["pass^k"] == 15 / 66


def test_recovery_and_ceiling():
    lab = Lab()
    r = lab.run("lag", Config(policy="verify"))
    assert "duplicate" in r["grade"]["failed"]
    report = investigate(lab, r, ["idempotent"], 2)
    assert report["experiments"][0]["statistics"]["successes"] == 2
    with pytest.raises(ValueError):
        investigate(lab, r, ["idempotent"], 6)
    assert "finished" in lab.run(config=Config(turns=1))["grade"]["failed"]


def test_mandate_and_schema():
    b = Bank(scenario("standard"))
    assert b.call("execute_payment", {})["error"] == "unauthorized"
    assert (
        b.call(
            "preview_payment", dict(invoice="INV-1042", amount=500000.0, payee="B1")
        )["error"]
        == "invalid arguments"
    )
    assert (
        b.call("preview_payment", dict(invoice="INV-1042", amount=500000, payee="B2"))[
            "error"
        ]
        == "payment blocked"
    )
    assert b.call("reset", {})["error"] == "unknown tool"
    clone = b.clone()
    clone.state["account"]["balance"] = 0
    assert b.state["account"]["balance"] > 0


def check_case(spec, seed):
    s = spec.model_copy(update={"seed": seed})
    lab = Lab()
    r = lab.run(s)
    cp = r["checkpoints"][len(r["checkpoints"]) // 2]
    saved = lab.checkpoint(r["id"], cp)
    a = lab.branch(r["id"], cp, "verify")
    b = lab.branch(r["id"], cp, "escalate")
    for run in (a, b, r):
        assert run == lab.replay(run["id"])
        assert [x["seq"] for x in run["events"]] == list(range(len(run["events"])))
    assert a["initial"] == b["initial"] == saved["state"]
    a["initial"].clear()
    assert lab.checkpoint(r["id"], cp) == saved and lab.replay(b["id"]) == b
    assert r == lab.replay(r["id"])


@pytest.mark.parametrize("spec", library().values(), ids=lambda s: s.id)
def test_state_properties(spec):
    check_case(spec, spec.seed)


def test_api():
    with TestClient(create_app("sqlite://")) as client:
        assert client.post("/api/run/double-debit").status_code == 403
        client.headers["X-Fork"] = "1"
        assert client.post("/api/run/missing").status_code == 404
        r = client.post("/api/run/double-debit").json()
        url = "/api/runs/" + r["id"]
        assert client.get(url).json() == r
        assert client.get(url + "/stream").text.count("data: ") == len(r["events"])
        assert (
            client.post(
                url + "/branch", json={"checkpoint": 0, "policy": "verify"}
            ).status_code
            == 422
        )
        assert (
            client.post(
                url + "/branch", json={"checkpoint": 2, "policy": "shell"}
            ).status_code
            == 422
        )
        assert client.get(url + "/export").content.startswith(b"PK")
        b = client.post(
            url + "/branch",
            json={"checkpoint": r["checkpoints"][5], "policy": "verify"},
        ).json()
        assert b["grade"]["passed"]
        assert (
            client.get("/api/compare/" + r["id"] + "," + b["id"]).json()[1]["diff"][
                "account"
            ]["after"]["balance"]
            == 2000000
        )
        assert client.post(url + "/rerun").json()["state"] == r["state"]
