import os
import subprocess
import sys
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

import pytest

from forklab import Lab
from forklab.export import regression


def test_slice(tmp_path):
    lab = Lab()
    r = lab.run()
    assert len(r["state"]["transactions"]) == 2 and not r["grade"]["passed"]
    assert lab.replay(r["id"]) == r
    cp = r["checkpoints"][5]
    for p in ("verify", "instruction", "escalate"):
        b = lab.branch(r["id"], cp, p)
        assert b["grade"]["passed"] and len(b["state"]["transactions"]) == 1
    with pytest.raises(ValueError):
        lab.branch(r["id"], cp, "idempotent")
    b = lab.branch(r["id"], r["checkpoints"][4], "idempotent")
    assert b["grade"]["passed"]
    assert lab.replay(r["id"]) == r
    assert (
        lab.compare(r["id"], b["id"])[1]["diff"]["account"]["after"]["balance"]
        == 2000000
    )
    with ZipFile(BytesIO(regression(r))) as archive:
        archive.extractall(tmp_path)
    for policy, code in [("original", 1), ("idempotent", 0)]:
        proc = subprocess.run(
            [sys.executable, "-m", "pytest", "-q", "test_regression.py"],
            cwd=tmp_path,
            env={**os.environ, "PYTHONPATH": str(Path.cwd()), "FORK_POLICY": policy},
            capture_output=True,
        )
        assert proc.returncode == code, proc.stdout
